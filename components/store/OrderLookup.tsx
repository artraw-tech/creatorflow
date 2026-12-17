"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  PackageSearch,
  RotateCcw,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label } from "@/components/ui/field";
import { formatInr } from "@/lib/utils";
import { UPI_UTR_REGEX } from "@/lib/upi";

type LookupOrder = {
  orderCode: string;
  productTitle: string;
  productSlug: string;
  amountInr: number;
  paymentStatus: "pending" | "awaiting_verification" | "paid" | "rejected";
  downloadExpiresAt: string | null;
};

const STATUS_META: Record<
  LookupOrder["paymentStatus"],
  { label: string; variant: "default" | "success" | "warning" | "destructive" | "secondary"; blurb: string }
> = {
  pending: {
    label: "Payment pending",
    variant: "secondary",
    blurb: "Your order is created but we haven't received a UTR yet. Pay via the UPI link from checkout, then submit your 12-digit UTR below.",
  },
  awaiting_verification: {
    label: "Awaiting verification",
    variant: "warning",
    blurb: "We have your UTR. Once the creator confirms the payment in their UPI app, this order unlocks automatically and your download link is emailed to you.",
  },
  paid: {
    label: "Paid",
    variant: "success",
    blurb: "Payment confirmed. Your download is unlocked.",
  },
  rejected: {
    label: "Verification failed",
    variant: "destructive",
    blurb: "We couldn't match that UTR to a payment. Double-check the 12-digit reference number in your UPI app and submit it again, or contact the creator.",
  },
};

async function postJson<T>(url: string, body: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let data: unknown = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    return { ok: response.ok, data: data as T & { error?: string } };
  } catch {
    return { ok: false, data: { error: "Network error. Please try again." } as T & { error: string } };
  }
}

export function OrderLookup({ initialCode = "" }: { initialCode?: string }) {
  const [code, setCode] = React.useState(initialCode.toUpperCase());
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{ order: LookupOrder; downloadUrl: string | null } | null>(null);

  const [utr, setUtr] = React.useState("");
  const [utrBusy, setUtrBusy] = React.useState(false);
  const [utrError, setUtrError] = React.useState<string | null>(null);

  const lookup = async (opts?: { silent?: boolean }): Promise<boolean> => {
    setError(null);
    if (code.trim().length < 4) {
      setError("Enter the order code from your confirmation (e.g. CF-XXXXXXXX).");
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter the email address you used at checkout.");
      return false;
    }
    setBusy(true);
    try {
      const { ok, data } = await postJson<{ order: LookupOrder; downloadUrl: string | null }>("/api/orders/lookup", {
        orderCode: code.trim().toUpperCase(),
        email: email.trim(),
      });
      if (!ok || !data.order) {
        setError(data.error ?? "We couldn't find that order.");
        setResult(null);
        return false;
      }
      setResult({ order: data.order, downloadUrl: data.downloadUrl });
      if (!opts?.silent) toast.success("Order found!");
      return true;
    } finally {
      setBusy(false);
    }
  };

  const submitUtr = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!result || utrBusy) return;
    setUtrError(null);
    const clean = utr.replace(/\D/g, "");
    if (!UPI_UTR_REGEX.test(clean)) {
      setUtrError("Enter the 12-digit UTR / UPI reference number.");
      return;
    }
    setUtrBusy(true);
    try {
      const { ok, data } = await postJson<{ orderCode: string; paymentStatus: string }>("/api/checkout/utr", {
        orderCode: result.order.orderCode,
        email: email.trim(),
        utr: clean,
      });
      if (!ok) {
        setUtrError(data.error ?? "Could not submit the UTR. Please try again.");
        return;
      }
      toast.success("UTR submitted — awaiting verification.");
      setUtr("");
      await lookup({ silent: true });
    } finally {
      setUtrBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        className="rounded-2xl border border-border bg-card p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void lookup();
        }}
        noValidate
      >
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-primary">
            <PackageSearch className="size-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Find your order</h2>
            <p className="text-xs text-muted-foreground">Use the order code from checkout and your email.</p>
          </div>
        </div>

        {error ? (
          <div role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
            {error}
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field>
            <Label htmlFor="lookup-code">Order code</Label>
            <Input
              id="lookup-code"
              name="orderCode"
              placeholder="CF-XXXXXXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={32}
              className="font-mono tracking-wide"
            />
          </Field>
          <Field>
            <Label htmlFor="lookup-email">Email used at checkout</Label>
            <Input
              id="lookup-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
            />
          </Field>
        </div>

        <Button type="submit" className="mt-4 w-full sm:w-auto" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <PackageSearch className="size-4" />}
          {busy ? "Searching…" : "Look up order"}
        </Button>
      </form>

      {result ? (
        <div className="cf-pop rounded-2xl border border-border bg-card p-5 sm:p-6" role="status" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Order</p>
              <p className="font-mono text-lg font-semibold tracking-wide">{result.order.orderCode}</p>
            </div>
            <Badge variant={STATUS_META[result.order.paymentStatus].variant} className="px-3 py-1 text-xs">
              {result.order.paymentStatus === "paid" ? (
                <CheckCircle2 className="size-3.5" />
              ) : result.order.paymentStatus === "awaiting_verification" || result.order.paymentStatus === "pending" ? (
                <Clock className="size-3.5" />
              ) : (
                <AlertTriangle className="size-3.5" />
              )}
              {STATUS_META[result.order.paymentStatus].label}
            </Badge>
          </div>

          <div className="mt-4 grid gap-3 rounded-xl border border-border bg-black/20 p-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Product</p>
              <Link href={`/store/${result.order.productSlug}`} className="mt-0.5 block text-sm font-semibold hover:text-primary">
                {result.order.productTitle}
              </Link>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Amount</p>
              <p className="mt-0.5 text-sm font-semibold">
                {result.order.amountInr === 0 ? "Free" : formatInr(result.order.amountInr)}
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            {STATUS_META[result.order.paymentStatus].blurb}
          </p>

          {result.order.paymentStatus === "paid" ? (
            <div className="mt-4 space-y-3">
              {result.downloadUrl ? (
                <Button asChild size="lg" className="w-full sm:w-auto">
                  <a href={result.downloadUrl}>
                    <Download className="size-4" /> Open download page
                  </a>
                </Button>
              ) : null}
              {result.order.downloadExpiresAt ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="size-3.5" /> Download link valid until{" "}
                  {new Date(result.order.downloadExpiresAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  IST
                </p>
              ) : null}
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void lookup({ silent: true });
                  }}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                  Refresh status
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={submitUtr} className="mt-5 rounded-xl border border-border bg-black/20 p-4" noValidate>
              <p className="text-sm font-semibold">
                {result.order.paymentStatus === "pending" ? "Already paid? Submit your UTR" : "Submit or correct your UTR"}
              </p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                <Field className="flex-1">
                  <Label htmlFor="lookup-utr">12-digit UTR / UPI reference</Label>
                  <Input
                    id="lookup-utr"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="e.g. 402812345678"
                    value={utr}
                    onChange={(e) => {
                      setUtr(e.target.value.replace(/\D/g, "").slice(0, 12));
                      setUtrError(null);
                    }}
                    className="font-mono tracking-wider"
                    aria-invalid={Boolean(utrError)}
                  />
                  {utrError ? (
                    <p role="alert" className="text-xs font-medium text-red-300">
                      {utrError}
                    </p>
                  ) : (
                    <FieldHint>Find it in your UPI app under the payment details.</FieldHint>
                  )}
                </Field>
                <Button type="submit" variant="secondary" disabled={utrBusy || utr.length !== 12} className="sm:w-auto">
                  {utrBusy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                  Submit UTR
                </Button>
              </div>
            </form>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" /> Verification is usually quick during the day.
            </span>
            <Link href="/store" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Back to store <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
