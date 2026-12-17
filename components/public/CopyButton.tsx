"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied!",
  className,
  variant = "ghost",
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  variant?: "ghost" | "outline" | "solid";
}) {
  const [copied, setCopied] = React.useState(false);

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy. Please copy it manually.");
    }
  };

  const styles =
    variant === "solid"
      ? "bg-white/10 text-foreground hover:bg-white/15 border border-white/10"
      : variant === "outline"
        ? "border border-border bg-transparent text-foreground/85 hover:bg-white/[0.06]"
        : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground";

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        styles,
        className,
      )}
      aria-label={copied ? copiedLabel : label}
    >
      {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}
