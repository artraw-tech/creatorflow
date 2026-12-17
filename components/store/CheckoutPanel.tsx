"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldHint, Input, Label } from "@/components/ui/field";
import { TurnstileWidget } from "@/components/public/Turnstile";
import { CopyButton } from "@/components/public/CopyButton";
import { trackClick } from "@/lib/track-client";
import { formatInr } from "@/lib/utils";
import { UPI_UTR_REGEX } from "@/lib/upi";

type CheckoutResult =
  | { mode: "free"; orderCode: string; downloadUrl: string; emailSent?: boolean }
  | { mode: "whatsapp"; orderCode: string; amountInr: number; whatsappUrl: string }
  | {
      mode: "upi";
      orderCode: string;
      amountInr: number;
      upiUri: string;
      qrDataUrl: string;
      upiId: string;
      payeeName: string;
    };

type Props = {
  productSlug: string;
  productTitle: string;
  priceInr: number;
  isFree: boolean;
  profileUsername: string;
  upiConfigured: boolean;
  whatsappConfigured: boolean;
  deliveryType: "r2_file" | "external_url" | "text_secret";
};

async function postJson<T>(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  return { ok: response.ok, status: response.status, data: data as T & { error?: string } };
}

export function CheckoutPanel({
  productSlug,
  productTitle,
  priceInr,
  isFree,
  profileUsername,
  upiConfigured,
  whatsappConfigured,
  deliveryType,
}: Props) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = React.useState<"main" | "whatsapp" | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<CheckoutResult | null>(null);

  const [utr, setUtr] = React.useState("");
  const [utrBusy, setUtrBusy] = React.useState(false);
  const [utrError, setUtrError] = React.useState<string | null>(null);
  const [utrSubmitted, setUtrSubmitted] = React.useState(false);

  const onToken = React.useCallback((token: string | undefined) => setTurnstileToken(token), []);

  React.useEffect(() => {
    trackClick({ profileUsername, eventType: "product_view", refId: productSlug });
  }, [profileUsername, productSlug]);

  const submit = async (method: "auto" | "whatsapp") => {
    if (submitting) return;
    setFormError(null);
    if (!name.trim()) {
      setFormError("Please enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setFormError("Please enter a valid email address.");
      return;
    }
    setSubmitting(method === "whatsapp" ? "whatsapp" : "main");
    try {
      const { ok, data } = await postJson<CheckoutResult>(
        "/api/checkout",
        {
          productSlug,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          method,
          turnstileToken,
        },
      );
      if (!ok || !data.mode) {
        setFormError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      setResult(data);
      if (data.mode === "free") {
        toast.success("Order complete — your download is ready!");
      } else if (data.mode === "upi") {
        toast.success("Order created! Complete the UPI transfer to unlock your download.");
      } else {
        toast.success("Order created — continue on WhatsApp to finish.");
      }
    } catch {
      setFormError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(null);
    }
  };

  const submitUtr = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!result || result.mode !== "upi" || utrBusy) return;
    setUtrError(null);
    const clean = utr.replace(/\D/g, "");
    if (!UPI_UTR_REGEX.test(clean)) {
      setUtrError("Enter the 12-digit UTR / UPI reference number from your payment app.");
      return;
    }
    setUtrBusy(true);
    try {
      const { ok, data } = await postJson<{ ok: boolean }>("/api/checkout/utr", {
        orderCode: result.orderCode,
        email: email.trim(),
        utr: clean,
      });
      if (!ok) {
        setUtrError(data.error ?? "Could not submit the UTR. Please try again.");
        return;
      }
      setUtrSubmitted(true);
      toast.success("UTR submitted! We'll email you as soon as it's verified.");
    } catch {
      setUtrError("Network error. Please try again.");
    } finally {
      setUtrBusy(false);
    }
  };

  /* ----------------------------- Free result ----------------------------- */
  if (result?.mode === "free") {
    return (
      <div className="cf-pop space-y-4" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
            <CheckCircle2 className="size-5" />
          </span>
          <div>
            <p className="text-base font-semibold">You&apos;re all set!</p>
            <p className="text-sm text-muted-foreground">Your free download is ready.</p>
          </div>
        </div>
        <Button asChild size="lg" className="w-full">
          <a href={result.downloadUrl}>
            <Download className="size-4" /> Download now
          </a>
        </Button>
        <div className="rounded-xl border border-border bg-black/20 p-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Order code: <span className="font-mono font-semibold text-foreground">{result.orderCode}</span>
            </span>
            <CopyButton value={result.orderCode} label="Copy code" />
          </div>
          <p className="mt-2 leading-relaxed">
            {result.emailSent
              ? "We've also emailed the download link to " + email.trim() + "."
              : "Save your order code — you can retrieve this link anytime from the order lookup page using your email."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href={`/order/${result.orderCode}`} className="font-medium text-primary underline-offset-4 hover:underline">
            Order status &amp; link
          </Link>
          <span className="text-muted-foreground">·</span>
          <Link href="/store" className="text-muted-foreground hover:text-foreground">
            Browse more resources
          </Link>
        </div>
      </div>
    );
  }

  /* --------------------------- WhatsApp result --------------------------- */
  if (result?.mode === "whatsapp") {
    return (
      <div className="cf-pop space-y-4" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-[#25D366]/15 text-[#4ade80]">
            <MessageCircle className="size-5" />
          </span>
          <div>
            <p className="text-base font-semibold">Finish on WhatsApp</p>
            <p className="text-sm text-muted-foreground">Your order is on hold for you.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-black/20 p-3 text-xs text-muted-foreground">
          <span>
            Order code: <span className="font-mono font-semibold text-foreground">{result.orderCode}</span> ·{" "}
            {formatInr(result.amountInr)}
          </span>
          <CopyButton value={result.orderCode} label="Copy code" />
        </div>
        <Button asChild size="lg" className="w-full bg-[#25D366] text-[#06210f] shadow-none hover:bg-[#25D366]/90">
          <a href={result.whatsappUrl} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-4" /> Continue on WhatsApp <ExternalLink className="size-3.5" />
          </a>
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Send the pre-filled message to confirm your order and arrange payment/delivery directly with the creator. Mention
          your order code <span className="font-mono text-foreground/80">{result.orderCode}</span>.
        </p>
        <Link
          href={`/order/${result.orderCode}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Track this order <ArrowRight className="size-3.5" />
        </Link>
      </div>
    );
  }

  /* ------------------------------ UPI result ----------------------------- */
  if (result?.mode === "upi") {
    return (
      <div className="cf-pop space-y-5" role="status" aria-live="polite">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-black/20 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Order code</p>
            <p className="truncate font-mono text-sm font-semibold">{result.orderCode}</p>
          </div>
          <CopyButton value={result.orderCode} label="Copy" />
        </div>

        {utrSubmitted ? (
          <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
              <Clock className="size-4" /> UTR submitted — awaiting verification
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              We&apos;ve received your UTR for order{" "}
              <span className="font-mono text-foreground/85">{result.orderCode}</span>. Once the creator verifies the
              payment, your download link will unlock automatically and be emailed to{" "}
              <span className="text-foreground/85">{email.trim()}</span>.
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link href={`/order/${result.orderCode}`}>
                View order status <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-border bg-black/20 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">1. Pay {formatInr(result.amountInr)} via UPI</p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                  <ShieldCheck className="size-3.5" /> Zero fees
                </span>
              </div>
              <div className="mt-3 flex flex-col items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={result.qrDataUrl}
                  alt={`UPI QR code to pay ${formatInr(result.amountInr)} to ${result.payeeName}`}
                  className="size-48 rounded-xl border border-white/10 bg-white p-1.5 sm:size-52"
                />
                <div className="w-full rounded-lg border border-border bg-white/[0.03] px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">UPI ID</p>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p className="truncate font-mono text-sm font-semibold">{result.upiId}</p>
                    <CopyButton value={result.upiId} label="Copy" />
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Payee: <span className="text-foreground/80">{result.payeeName}</span>
                  </p>
                </div>
                <div className="flex w-full flex-col gap-2 sm:flex-row">
                  <Button asChild size="lg" className="w-full">
                    <a href={result.upiUri}>
                      <Smartphone className="size-4" /> Pay in UPI app
                    </a>
                  </Button>
                </div>
                <p className="flex items-center gap-1 text-center text-[11px] text-muted-foreground">
                  <QrCode className="size-3.5" /> Scan the QR with any UPI app (GPay, PhonePe, Paytm, BHIM…) or tap the
                  button on your phone.
                </p>
              </div>
            </div>

            <form onSubmit={submitUtr} className="rounded-xl border border-border bg-black/20 p-4" noValidate>
              <p className="text-sm font-semibold">2. Enter the 12-digit UTR / reference number</p>
              <Field className="mt-3">
                <Label htmlFor="checkout-utr">UPI reference (UTR)</Label>
                <Input
                  id="checkout-utr"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="e.g. 402812345678"
                  value={utr}
                  onChange={(e) => {
                    setUtr(e.target.value.replace(/\D/g, "").slice(0, 12));
                    setUtrError(null);
                  }}
                  aria-invalid={Boolean(utrError)}
                  aria-describedby={utrError ? "checkout-utr-error" : "checkout-utr-hint"}
                  className="font-mono tracking-wider"
                />
                {utrError ? (
                  <p id="checkout-utr-error" role="alert" className="text-xs font-medium text-red-300">
                    {utrError}
                  </p>
                ) : (
                  <FieldHint id="checkout-utr-hint">
                    You&apos;ll find it in your UPI app under the payment details. It&apos;s 12 digits, no spaces.
                  </FieldHint>
                )}
              </Field>
              <Button type="submit" variant="secondary" className="mt-3 w-full" disabled={utrBusy || utr.length !== 12}>
                {utrBusy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                {utrBusy ? "Submitting…" : "I've paid — submit UTR"}
              </Button>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                Step 3: once verified, your download unlocks here and in your inbox.
              </p>
            </form>
          </>
        )}
      </div>
    );
  }

  /* ------------------------------ Order form ----------------------------- */
  const canPay = isFree || upiConfigured || whatsappConfigured;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const nameValid = name.trim().length > 0;
  const deliveryLabel =
    deliveryType === "r2_file" ? "file download" : deliveryType === "text_secret" ? "private access details" : "download link";

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit("auto");
      }}
      noValidate
    >
      {formError ? (
        <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
          {formError}
        </div>
      ) : null}

      <Field>
        <Label htmlFor="checkout-name">Full name</Label>
        <Input
          id="checkout-name"
          name="name"
          autoComplete="name"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          required
        />
      </Field>
      <Field>
        <Label htmlFor="checkout-email">Email address</Label>
        <Input
          id="checkout-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          maxLength={254}
          required
        />
        <FieldHint>Your receipt and {deliveryLabel} will be sent here.</FieldHint>
      </Field>
      <Field>
        <Label htmlFor="checkout-phone">
          WhatsApp number <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
        </Label>
        <Input
          id="checkout-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+91 98765 43210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          maxLength={24}
        />
      </Field>

      <TurnstileWidget onToken={onToken} />

      {!canPay ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-200">
          <Lock className="mr-1 inline size-3.5" />
          Online checkout is being set up. Please check back shortly.
        </div>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={!canPay || submitting !== null || !nameValid || !emailValid}>
        {submitting === "main" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : isFree ? (
          <Download className="size-4" />
        ) : (
          <QrCode className="size-4" />
        )}
        {submitting === "main"
          ? "Creating order…"
          : isFree
            ? "Get free download"
            : upiConfigured
              ? `Pay ${formatInr(priceInr)} via UPI`
              : "Continue on WhatsApp"}
      </Button>

      {!isFree && whatsappConfigured && upiConfigured ? (
        <Button
          type="button"
          variant="ghost"
          className="w-full text-muted-foreground"
          disabled={submitting !== null || !nameValid || !emailValid}
          onClick={() => void submit("whatsapp")}
        >
          {submitting === "whatsapp" ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />}
          Prefer WhatsApp? Order via chat
        </Button>
      ) : null}

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
        <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/80" />
        <span>
          By ordering you agree to the{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
            privacy policy
          </Link>
          . We only use your details to deliver <span className="text-foreground/75">{productTitle}</span> and send
          order updates.
        </span>
      </p>
    </form>
  );
}
