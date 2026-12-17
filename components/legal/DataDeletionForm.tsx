"use client";

import * as React from "react";
import { CheckCircle2, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldHint, Input, Label, Textarea } from "@/components/ui/field";
import { CopyButton } from "@/components/public/CopyButton";

export function DataDeletionForm() {
  const [email, setEmail] = React.useState("");
  const [igUsername, setIgUsername] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [code, setCode] = React.useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter the email address you used with this site so we can locate your data.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/data-deletion/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          igUsername: igUsername.trim() || undefined,
          reason: reason.trim() || undefined,
        }),
      });
      let data: { ok?: boolean; confirmationCode?: string; error?: string } = {};
      try {
        data = await response.json();
      } catch {
        data = {};
      }
      if (!response.ok || !data.ok || !data.confirmationCode) {
        setError(data.error ?? "Could not submit your request. Please try again.");
        return;
      }
      setCode(data.confirmationCode);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (code) {
    return (
      <div className="cf-pop rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5 sm:p-6" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
            <CheckCircle2 className="size-5" />
          </span>
          <div>
            <p className="text-base font-semibold">Deletion request received</p>
            <p className="text-sm text-muted-foreground">
              We&apos;ll process it and confirm by email at <span className="text-foreground/85">{email.trim()}</span>.
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-border bg-black/25 p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Confirmation code</p>
          <p className="mt-1 break-all font-mono text-sm font-semibold sm:text-base">{code}</p>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Keep this code for your records. Requests are usually completed within 30 days — data tied to your email,
          order history (as permitted for tax records), lead profile and any Instagram automation logs linked to the
          username you shared will be deleted or anonymised.
        </p>
        <div className="mt-4">
          <CopyButton value={code} label="Copy confirmation code" copiedLabel="Copied!" variant="outline" />
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-5 sm:p-6" noValidate>
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-red-300">
          <Trash2 className="size-4" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Request data deletion</h2>
          <p className="text-xs text-muted-foreground">We&apos;ll confirm by email once it&apos;s done.</p>
        </div>
      </div>

      {error ? (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="mt-4 space-y-3.5">
        <Field>
          <Label htmlFor="dd-email">Email used with this site</Label>
          <Input
            id="dd-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
            required
          />
        </Field>
        <Field>
          <Label htmlFor="dd-ig">
            Instagram username <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
          </Label>
          <Input
            id="dd-ig"
            placeholder="@yourhandle"
            autoComplete="off"
            value={igUsername}
            onChange={(e) => setIgUsername(e.target.value)}
            maxLength={60}
          />
          <FieldHint>Add it if you messaged or commented on our Instagram account.</FieldHint>
        </Field>
        <Field>
          <Label htmlFor="dd-reason">
            Anything else we should know?{" "}
            <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
          </Label>
          <Textarea
            id="dd-reason"
            placeholder="e.g. Please delete my leads and DM history."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            className="min-h-[72px]"
          />
        </Field>
        <Button type="submit" variant="destructive" className="w-full sm:w-auto" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
          {busy ? "Submitting…" : "Submit deletion request"}
        </Button>
      </div>
    </form>
  );
}
