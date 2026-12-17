"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, LogIn, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Label } from "@/components/ui/field";
import { CreatorFlowLogo } from "@/components/icons";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your admin email and password.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, next }),
      });
      let data: { ok?: boolean; redirect?: string; error?: string } = {};
      try {
        data = await response.json();
      } catch {
        data = {};
      }
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not sign in. Please try again.");
        return;
      }
      router.replace(data.redirect || "/admin");
      router.refresh();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#08080b] px-4 py-10 text-foreground">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(680px_360px_at_50%_-10%,rgba(240,68,68,0.16),transparent_65%),radial-gradient(520px_300px_at_95%_100%,rgba(139,92,246,0.1),transparent_65%)]"
      />
      <main className="relative w-full max-w-md">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to site
        </Link>
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_24px_70px_-30px_rgba(0,0,0,0.9)] sm:p-8">
          <div className="flex items-center gap-3">
            <CreatorFlowLogo className="size-10" />
            <div>
              <p className="text-base font-semibold tracking-tight">CreatorFlow Studio</p>
              <p className="text-xs text-muted-foreground">Sign in to manage your creator page</p>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-2 rounded-xl border border-border bg-black/20 px-3.5 py-2.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-emerald-400" />
            Admin area — sessions are signed, HTTP-only and expire after 7 days.
          </div>

          {error ? (
            <div role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
              {error}
            </div>
          ) : null}

          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <Field>
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                autoFocus
                required
              />
            </Field>
            <Field>
              <Label htmlFor="login-password">Password</Label>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Your admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  maxLength={200}
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
              {busy ? "Signing in…" : "Sign in to Studio"}
            </Button>
          </form>

          <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            Forgot your password? Run <code className="rounded bg-black/40 px-1 py-0.5 font-mono">npm run admin:create</code>{" "}
            on the server to create or replace an admin account.
          </p>
        </div>
      </main>
    </div>
  );
}
