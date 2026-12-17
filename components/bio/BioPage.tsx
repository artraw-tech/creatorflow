"use client";

import * as React from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Globe,
  Link as LinkIcon,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { defaultConfigFor, type BioBlockType, type SocialLink } from "@/lib/domain";
import { resolveTheme, themeStyle, type CustomTheme } from "@/lib/theme";
import { safeEmbedUrl, safeHttpUrl, safeImageUrl } from "@/lib/safe";
import { cn, formatInr, initials } from "@/lib/utils";
import { trackBioView, trackClick } from "@/lib/track-client";
import {
  InstagramIcon,
  LinkedinIcon,
  TelegramIcon,
  WhatsappIcon,
  XIcon,
  YoutubeIcon,
} from "@/components/icons";
import { TurnstileWidget } from "@/components/public/Turnstile";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export type BioPageProfileData = {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  verifiedBadge: boolean;
  themePreset: string;
  customThemeJson: CustomTheme | null;
  socialLinksJson: SocialLink[] | null;
};

export type BioBlockData = {
  id: string;
  type: BioBlockType;
  title: string | null;
  subtitle: string | null;
  url: string | null;
  thumbnailUrl: string | null;
  badgeText: string | null;
  configJson: Record<string, unknown>;
};

export type BioProductData = {
  slug: string;
  title: string;
  shortDesc: string;
  priceInr: number;
  comparePriceInr: number | null;
  isFree: boolean;
  coverImageUrl: string | null;
};

type BlockProps = {
  block: BioBlockData;
  profile: BioPageProfileData;
  products: Record<string, BioProductData>;
  socials: SocialLink[];
  preview: boolean;
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function isExternal(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function useConfig<T extends BioBlockType>(type: T, raw: Record<string, unknown>): ReturnType<typeof defaultConfigFor<T>> {
  return React.useMemo(() => {
    const defaults = defaultConfigFor(type) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...defaults };
    for (const [k, v] of Object.entries(raw ?? {})) {
      if (v !== undefined && v !== null) merged[k] = v;
    }
    return merged as ReturnType<typeof defaultConfigFor<T>>;
  }, [type, raw]);
}

function SmartLink({
  href,
  className,
  children,
  onClick,
  ariaLabel,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const external = isExternal(href);
  return (
    <a
      href={href}
      className={className}
      onClick={onClick}
      aria-label={ariaLabel}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

/* -------------------------------------------------------------------------- */
/*  Social icons                                                              */
/* -------------------------------------------------------------------------- */

export function SocialGlyph({ platform, className }: { platform: string; className?: string }) {
  const p = platform.toLowerCase();
  const cls = className ?? "size-[18px]";
  if (p.includes("insta")) return <InstagramIcon className={cls} />;
  if (p.includes("you")) return <YoutubeIcon className={cls} />;
  if (p === "x" || p.includes("twitter")) return <XIcon className={cls} />;
  if (p.includes("linkedin")) return <LinkedinIcon className={cls} />;
  if (p.includes("whatsapp")) return <WhatsappIcon className={cls} />;
  if (p.includes("telegram")) return <TelegramIcon className={cls} />;
  if (p.includes("mail") || p.includes("email")) return <Mail className={cls} />;
  if (p.includes("phone") || p.includes("call")) return <Phone className={cls} />;
  if (p.includes("message") || p.includes("chat")) return <MessageCircle className={cls} />;
  return <Globe className={cls} />;
}

/* -------------------------------------------------------------------------- */
/*  Blocks                                                                    */
/* -------------------------------------------------------------------------- */

function HeaderBlock({ block, profile, socials, preview }: BlockProps) {
  const cfg = useConfig("header", block.configJson);
  const avatar = safeImageUrl(cfg.avatarOverride || profile.avatarUrl);
  const links = cfg.showSocials ? socials : [];
  const showBadge = cfg.showVerified && profile.verifiedBadge;
  return (
    <header className="flex flex-col items-center px-1 pb-1 pt-2 text-center">
      <div className="relative">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatar}
            alt={profile.displayName}
            className="size-[96px] rounded-full border-2 object-cover shadow-lg"
            style={{ borderColor: "var(--cf-border)", background: "var(--cf-surface)" }}
            referrerPolicy="no-referrer"
          />
        ) : (
          <div
            className="cf-ring flex size-[96px] items-center justify-center rounded-full text-2xl font-bold"
            style={{
              background: "linear-gradient(140deg, var(--cf-accent), color-mix(in srgb, var(--cf-accent) 55%, #000))",
              color: "var(--cf-accent-text)",
            }}
          >
            {initials(profile.displayName || profile.username) || "CF"}
          </div>
        )}
        {showBadge ? (
          <span
            className="absolute -bottom-0.5 right-0.5 flex size-7 items-center justify-center rounded-full border-2 shadow-md"
            style={{ background: "var(--cf-accent)", color: "var(--cf-accent-text)", borderColor: "var(--cf-bg)" }}
            aria-label="Verified creator"
            title="Verified creator"
          >
            <Check className="size-3.5" strokeWidth={3.2} />
          </span>
        ) : null}
      </div>

      <h1
        className="mt-4 text-[26px] font-bold leading-tight tracking-tight sm:text-[28px]"
        style={{ fontFamily: "var(--cf-display)" }}
      >
        {profile.displayName}
      </h1>
      <p className="mt-1 text-[13px] font-medium" style={{ color: "var(--cf-muted)" }}>
        @{profile.username}
      </p>
      {profile.bio ? (
        <p className="mt-3 max-w-[38ch] whitespace-pre-line text-[14.5px] leading-relaxed" style={{ color: "color-mix(in srgb, var(--cf-text) 86%, var(--cf-muted))" }}>
          {profile.bio}
        </p>
      ) : null}

      {links.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {links.map((link, idx) => {
            const href = safeHttpUrl(link.url);
            if (!href) return null;
            return (
              <SmartLink
                key={`${link.platform}-${idx}`}
                href={href}
                ariaLabel={link.label || link.platform}
                className="cf-bio-card-hover flex size-10 items-center justify-center rounded-full border"
                onClick={
                  preview
                    ? undefined
                    : () => trackClick({ profileUsername: profile.username, eventType: "block_click", refId: `social:${link.platform}` })
                }
              >
                <span
                  className="flex size-10 items-center justify-center rounded-full border"
                  style={{ background: "var(--cf-surface)", borderColor: "var(--cf-border)", color: "var(--cf-text)" }}
                >
                  <SocialGlyph platform={link.platform} />
                </span>
              </SmartLink>
            );
          })}
        </div>
      ) : null}
    </header>
  );
}

function LinkCardBlock({ block, profile, preview }: BlockProps) {
  const cfg = useConfig("link", block.configJson);
  const href = safeHttpUrl(block.url) || "#";
  const thumb = safeImageUrl(block.thumbnailUrl);
  const highlight = Boolean(cfg.highlight);
  const description = block.subtitle || cfg.description || "";
  const badge = block.badgeText || cfg.badge || "";
  return (
    <SmartLink
      href={href}
      onClick={preview ? undefined : () => trackClick({ profileUsername: profile.username, eventType: "block_click", refId: block.id })}
      className={cn(
        "cf-bio-card-hover group flex w-full items-center gap-3.5 border p-3.5 text-left shadow-sm",
        "hover:shadow-[0_16px_36px_-18px_rgba(0,0,0,0.55)]",
      )}
    >
      <span
        className="flex size-[52px] shrink-0 items-center justify-center overflow-hidden rounded-xl border"
        style={{
          background: highlight ? "var(--cf-accent)" : "var(--cf-surface-alt)",
          borderColor: "var(--cf-border)",
          color: highlight ? "var(--cf-accent-text)" : "var(--cf-text)",
        }}
      >
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="size-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <LinkIcon className="size-5" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] font-semibold leading-snug">{block.title || "Untitled link"}</span>
          {badge ? (
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
              style={{ background: "var(--cf-accent)", color: "var(--cf-accent-text)" }}
            >
              {badge}
            </span>
          ) : null}
        </span>
        {description ? (
          <span className="mt-0.5 block text-[13px] leading-snug" style={{ color: "var(--cf-muted)" }}>
            {description}
          </span>
        ) : null}
      </span>
      <ArrowUpRight
        className="size-[18px] shrink-0 opacity-50 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
        aria-hidden="true"
      />
    </SmartLink>
  );
}

function FeaturedBlock({ block, profile, preview }: BlockProps) {
  const cfg = useConfig("featured", block.configJson);
  const href = safeHttpUrl(block.url) || "#";
  const image = safeImageUrl(cfg.imageUrl || block.thumbnailUrl);
  const description = cfg.description || block.subtitle || "";
  return (
    <SmartLink
      href={href}
      onClick={preview ? undefined : () => trackClick({ profileUsername: profile.username, eventType: "block_click", refId: block.id })}
      className="cf-bio-card-hover group relative block overflow-hidden border text-left shadow-lg"
    >
      {image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="absolute inset-0 size-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
          <span
            className="absolute inset-0"
            style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.55) 55%, rgba(0,0,0,0.88) 100%)" }}
          />
        </>
      ) : (
        <span
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 120% at 0% 0%, color-mix(in srgb, var(--cf-accent) 42%, transparent), transparent 55%), var(--cf-surface-alt)",
          }}
        />
      )}
      <span className={cn("relative flex flex-col gap-2 p-5", image ? "min-h-[200px] justify-end text-white" : "min-h-[150px]")}>
        <span className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest"
            style={{ background: "var(--cf-accent)", color: "var(--cf-accent-text)" }}
          >
            <Sparkles className="size-3" />
            {cfg.eyebrow || "Featured"}
          </span>
          {block.badgeText ? (
            <span className="rounded-full border border-white/25 bg-black/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              {block.badgeText}
            </span>
          ) : null}
        </span>
        <span
          className="text-[22px] font-bold leading-tight"
          style={{ fontFamily: "var(--cf-display)", color: image ? "#fff" : "var(--cf-text)" }}
        >
          {block.title || "Featured"}
        </span>
        {description ? (
          <span className="text-[13.5px] leading-relaxed" style={{ color: image ? "rgba(255,255,255,0.82)" : "var(--cf-muted)" }}>
            {description}
          </span>
        ) : null}
        <span
          className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition-transform group-hover:translate-x-0.5"
          style={{ background: "var(--cf-accent)", color: "var(--cf-accent-text)" }}
        >
          {cfg.ctaLabel || "Open now"}
          <ArrowUpRight className="size-4" />
        </span>
      </span>
    </SmartLink>
  );
}

function ProductCardBlock({ block, profile, products, preview }: BlockProps) {
  const cfg = useConfig("product", block.configJson);
  const product = products[cfg.productSlug];
  if (!product) {
    if (preview) {
      return (
        <div
          className="rounded-[var(--cf-radius)] border border-dashed p-4 text-center text-xs"
          style={{ borderColor: "var(--cf-border)", color: "var(--cf-muted)" }}
        >
          Pick a product for “{block.title || "Product card"}”.
        </div>
      );
    }
    return null;
  }
  const href = `/store/${product.slug}`;
  const cover = safeImageUrl(product.coverImageUrl);
  const compact = Boolean(cfg.compact);
  return (
    <SmartLink
      href={href}
      onClick={preview ? undefined : () => trackClick({ profileUsername: profile.username, eventType: "block_click", refId: block.id })}
      className={cn(
        "cf-bio-card-hover group block overflow-hidden border text-left shadow-sm hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.6)]",
        compact ? "flex items-center gap-3 p-3" : "",
      )}
    >
      {compact ? (
        <>
          <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border" style={{ background: "var(--cf-surface-alt)", borderColor: "var(--cf-border)" }}>
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt="" className="size-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <ShoppingBag className="size-5" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14.5px] font-semibold">{product.title}</span>
            <span className="mt-0.5 block truncate text-[12.5px]" style={{ color: "var(--cf-muted)" }}>
              {product.shortDesc}
            </span>
          </span>
          <PriceTag product={product} />
        </>
      ) : (
        <>
          <span className="relative block h-36 w-full overflow-hidden" style={{ background: "var(--cf-surface-alt)" }}>
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <span
                className="flex size-full items-center justify-center"
                style={{
                  background:
                    "radial-gradient(100% 120% at 10% 0%, color-mix(in srgb, var(--cf-accent) 36%, transparent), transparent 60%), var(--cf-surface-alt)",
                }}
              >
                <ShoppingBag className="size-8 opacity-70" />
              </span>
            )}
            <span className="absolute left-3 top-3">
              <PriceTag product={product} solid />
            </span>
          </span>
          <span className="block p-4">
            <span className="flex items-center justify-between gap-2">
              <span className="text-[16px] font-semibold leading-snug" style={{ fontFamily: "var(--cf-display)" }}>
                {product.title}
              </span>
              <ArrowUpRight className="size-4 shrink-0 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </span>
            {product.shortDesc ? (
              <span className="mt-1 block text-[13px] leading-relaxed" style={{ color: "var(--cf-muted)" }}>
                {product.shortDesc}
              </span>
            ) : null}
            <span
              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold"
              style={{ background: "var(--cf-accent)", color: "var(--cf-accent-text)" }}
            >
              {product.isFree || product.priceInr === 0 ? "Get it free" : "View & buy"}
              <ArrowUpRight className="size-3.5" />
            </span>
          </span>
        </>
      )}
    </SmartLink>
  );
}

function PriceTag({ product, solid = false }: { product: BioProductData; solid?: boolean }) {
  const free = product.isFree || product.priceInr === 0;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold"
      style={
        solid
          ? { background: "var(--cf-accent)", color: "var(--cf-accent-text)" }
          : { background: "var(--cf-surface-alt)", color: "var(--cf-text)" }
      }
    >
      {free ? "FREE" : formatInr(product.priceInr)}
    </span>
  );
}

function LeadBlock({ block, profile, preview }: BlockProps) {
  const cfg = useConfig("lead", block.configJson);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [token, setToken] = React.useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const wantEmail = cfg.collect === "email" || cfg.collect === "both";
  const wantPhone = cfg.collect === "phone" || cfg.collect === "both";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (preview) {
      toast.info("Preview mode — submit is disabled.");
      return;
    }
    setError(null);
    if (!name.trim()) return setError("Please tell me your name.");
    if (wantEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError("Enter a valid email address.");
    if (wantPhone && phone.replace(/\D/g, "").length < 8) return setError("Enter a valid phone number.");
    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileUsername: profile.username,
          name: name.trim(),
          email: wantEmail ? email.trim() : "",
          phone: wantPhone ? phone.trim() : "",
          collect: cfg.collect,
          tags: cfg.tags,
          source: "bio",
          sourceRefId: block.id,
          turnstileToken: token,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not submit right now. Please try again.");
      setDone(true);
      toast.success("You're in!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "h-11 w-full rounded-xl border px-3.5 text-[15px] outline-none transition-colors placeholder:opacity-60 focus:border-[var(--cf-accent)]";

  return (
    <section
      className="border p-4 shadow-sm sm:p-5"
      style={{ background: "var(--cf-surface)", borderColor: "var(--cf-border)" }}
      aria-label={cfg.headline || "Lead form"}
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest"
          style={{ background: "color-mix(in srgb, var(--cf-accent) 18%, transparent)", color: "var(--cf-accent)" }}
        >
          <Mail className="size-3" /> Free
        </span>
      </div>
      <h2 className="mt-2.5 text-[19px] font-bold leading-snug" style={{ fontFamily: "var(--cf-display)" }}>
        {cfg.headline || "Get the free resource"}
      </h2>
      {cfg.subtext ? (
        <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: "var(--cf-muted)" }}>
          {cfg.subtext}
        </p>
      ) : null}

      {done ? (
        <div
          className="mt-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-[13.5px]"
          style={{ borderColor: "var(--cf-accent)", background: "color-mix(in srgb, var(--cf-accent) 12%, transparent)" }}
          role="status"
        >
          <Check className="mt-0.5 size-4 shrink-0" style={{ color: "var(--cf-accent)" }} />
          <span>{cfg.successMessage || "Check your inbox — it's on the way!"}</span>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-4 space-y-2.5" noValidate>
          <input
            className={inputClass}
            style={{ background: "var(--cf-surface-alt)", borderColor: "var(--cf-border)", color: "var(--cf-text)" }}
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            aria-label="Your name"
          />
          {wantEmail ? (
            <input
              className={inputClass}
              style={{ background: "var(--cf-surface-alt)", borderColor: "var(--cf-border)", color: "var(--cf-text)" }}
              placeholder="you@email.com"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              aria-label="Email address"
            />
          ) : null}
          {wantPhone ? (
            <input
              className={inputClass}
              style={{ background: "var(--cf-surface-alt)", borderColor: "var(--cf-border)", color: "var(--cf-text)" }}
              placeholder="WhatsApp number (e.g. +91 98765 43210)"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
              aria-label="Phone number"
            />
          ) : null}
          <TurnstileWidget onToken={setToken} className="min-h-[65px]" />
          {error ? (
            <p className="text-[13px] font-medium" style={{ color: "#ff8f8f" }} role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className="cf-bio-card-hover flex h-12 w-full items-center justify-center gap-2 rounded-full text-[14.5px] font-bold disabled:opacity-60"
            style={{ background: "var(--cf-accent)", color: "var(--cf-accent-text)" }}
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {cfg.ctaLabel || "Send it to me"}
          </button>
          <p className="flex items-center justify-center gap-1 text-center text-[11.5px]" style={{ color: "var(--cf-muted)" }}>
            <ShieldCheck className="size-3.5" /> No spam. Unsubscribe anytime.
          </p>
        </form>
      )}
    </section>
  );
}

function VideoBlock({ block }: BlockProps) {
  const cfg = useConfig("video", block.configJson);
  const embed = safeEmbedUrl(cfg.embedUrl);
  return (
    <section className="overflow-hidden border" style={{ background: "var(--cf-surface)", borderColor: "var(--cf-border)" }} aria-label={block.title || "Video"}>
      {block.title ? (
        <div className="flex items-center gap-2 px-4 pb-2 pt-3.5 text-[13.5px] font-semibold">
          <span className="flex size-6 items-center justify-center rounded-full" style={{ background: "var(--cf-accent)", color: "var(--cf-accent-text)" }}>
            <svg viewBox="0 0 24 24" className="size-3" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
          {block.title}
        </div>
      ) : null}
      {embed ? (
        <div className="aspect-video w-full bg-black">
          <iframe
            src={embed}
            title={block.title || "Embedded video"}
            className="size-full"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : (
        <div className="flex aspect-video items-center justify-center text-xs" style={{ color: "var(--cf-muted)" }}>
          Add a YouTube or Vimeo URL in the bio builder.
        </div>
      )}
    </section>
  );
}

function DividerBlock({ block }: BlockProps) {
  const cfg = useConfig("divider", block.configJson);
  if (cfg.style === "space") return <div className="h-3" aria-hidden="true" />;
  if (cfg.style === "dots") {
    return (
      <div className="flex items-center justify-center gap-1.5 py-2" aria-hidden="true">
        <span className="size-1 rounded-full" style={{ background: "var(--cf-muted)" }} />
        <span className="size-1 rounded-full" style={{ background: "var(--cf-muted)" }} />
        <span className="size-1 rounded-full" style={{ background: "var(--cf-muted)" }} />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 py-1.5" role="separator">
      <span className="h-px flex-1" style={{ background: "var(--cf-border)" }} />
      {block.title ? (
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ color: "var(--cf-muted)" }}>
          {block.title}
        </span>
      ) : null}
      <span className="h-px flex-1" style={{ background: "var(--cf-border)" }} />
    </div>
  );
}

function TextBlock({ block }: BlockProps) {
  const cfg = useConfig("text", block.configJson);
  return (
    <section className={cn("px-1 py-1", cfg.align === "center" ? "text-center" : "text-left")}>
      {block.title ? (
        <h2 className="text-[17px] font-bold" style={{ fontFamily: "var(--cf-display)" }}>
          {block.title}
        </h2>
      ) : null}
      <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed" style={{ color: "var(--cf-muted)" }}>
        {cfg.body || block.subtitle || ""}
      </p>
    </section>
  );
}

function SocialBlock({ block, socials, preview }: BlockProps) {
  const cfg = useConfig("social", block.configJson);
  if (socials.length === 0) return null;
  return (
    <section aria-label={cfg.title || block.title || "Social links"}>
      {cfg.title || block.title ? (
        <h2 className="mb-2.5 text-center text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color: "var(--cf-muted)" }}>
          {cfg.title || block.title}
        </h2>
      ) : null}
      <div className="grid grid-cols-2 gap-2.5">
        {socials.map((social, idx) => {
          const href = safeHttpUrl(social.url);
          if (!href) return null;
          return (
            <SmartLink
              key={`${social.platform}-${idx}`}
              href={href}
              onClick={preview ? undefined : () => trackClick({ profileUsername: "profile", eventType: "block_click", refId: `social:${social.platform}` })}
              className="cf-bio-card-hover flex items-center justify-center gap-2 rounded-full border px-3 py-2.5 text-[13px] font-semibold"
            >
              <SocialGlyph platform={social.platform} className="size-4" />
              <span className="truncate">{social.label || social.platform}</span>
            </SmartLink>
          );
        })}
      </div>
    </section>
  );
}

function CountdownBlock({ block }: BlockProps) {
  const cfg = useConfig("countdown", block.configJson);
  const target = React.useMemo(() => {
    const t = Date.parse(cfg.targetIso);
    return Number.isFinite(t) ? t : 0;
  }, [cfg.targetIso]);
  const [remaining, setRemaining] = React.useState<number | null>(null);

  React.useEffect(() => {
    const tick = () => setRemaining(Math.max(0, target - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  const expired = remaining !== null && remaining <= 0;
  const total = remaining ?? 0;
  const days = Math.floor(total / 86_400_000);
  const hours = Math.floor((total % 86_400_000) / 3_600_000);
  const mins = Math.floor((total % 3_600_000) / 60_000);
  const secs = Math.floor((total % 60_000) / 1000);
  const cells: [string, number][] = [
    ["Days", days],
    ["Hrs", hours],
    ["Min", mins],
    ["Sec", secs],
  ];

  return (
    <section
      className="border p-4 text-center"
      style={{ background: "var(--cf-surface)", borderColor: "var(--cf-border)" }}
      aria-label={block.title || "Countdown"}
    >
      <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: "var(--cf-accent)" }}>
        <Clock className="size-3.5" />
        {cfg.label || "Offer ends in"}
      </p>
      {block.title ? (
        <h2 className="mt-1.5 text-[17px] font-bold" style={{ fontFamily: "var(--cf-display)" }}>
          {block.title}
        </h2>
      ) : null}
      {expired ? (
        <p className="mt-3 text-sm font-semibold" style={{ color: "var(--cf-muted)" }}>
          {cfg.expiredText || "Offer ended"}
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {cells.map(([label, value]) => (
            <div key={label} className="rounded-xl px-1 py-2.5" style={{ background: "var(--cf-surface-alt)" }}>
              <div className="text-[22px] font-bold leading-none tabular-nums" style={{ fontFamily: "var(--cf-display)" }}>
                {remaining === null ? "--" : String(value).padStart(2, "0")}
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--cf-muted)" }}>
                {label}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function FaqBlock({ block }: BlockProps) {
  const cfg = useConfig("faq", block.configJson);
  const items = Array.isArray(cfg.items) ? cfg.items : [];
  const [open, setOpen] = React.useState<number | null>(0);
  if (items.length === 0) return null;
  return (
    <section aria-label={block.title || "FAQ"}>
      {block.title ? (
        <h2 className="mb-2.5 px-1 text-[17px] font-bold" style={{ fontFamily: "var(--cf-display)" }}>
          {block.title}
        </h2>
      ) : null}
      <div className="overflow-hidden border" style={{ background: "var(--cf-surface)", borderColor: "var(--cf-border)" }}>
        {items.map((item, idx) => {
          const isOpen = open === idx;
          return (
            <div key={idx} style={{ borderTop: idx === 0 ? "none" : "1px solid var(--cf-border)" }}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[14px] font-semibold"
                onClick={() => setOpen(isOpen ? null : idx)}
                aria-expanded={isOpen}
              >
                <span>{item.q}</span>
                <ChevronDown className={cn("size-4 shrink-0 transition-transform", isOpen && "rotate-180")} style={{ color: "var(--cf-muted)" }} />
              </button>
              {isOpen ? (
                <p className="whitespace-pre-line px-4 pb-4 text-[13.5px] leading-relaxed" style={{ color: "var(--cf-muted)" }}>
                  {item.a}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  BioPage                                                                   */
/* -------------------------------------------------------------------------- */

export function BioPage({
  profile,
  blocks,
  products,
  preview = false,
  footerNote,
}: {
  profile: BioPageProfileData;
  blocks: BioBlockData[];
  products: Record<string, BioProductData>;
  preview?: boolean;
  footerNote?: React.ReactNode;
}) {
  const theme = React.useMemo(
    () => resolveTheme(profile.themePreset, profile.customThemeJson ?? undefined),
    [profile.themePreset, profile.customThemeJson],
  );
  const style = React.useMemo(() => themeStyle(theme), [theme]);
  const socials = React.useMemo(
    () => (Array.isArray(profile.socialLinksJson) ? profile.socialLinksJson.filter((s) => s && typeof s.platform === "string" && typeof s.url === "string") : []),
    [profile.socialLinksJson],
  );

  React.useEffect(() => {
    if (preview) return;
    trackBioView(profile.username);
  }, [preview, profile.username]);

  const cardStyle = React.useMemo(
    () =>
      ({
        background: "var(--cf-surface)",
        borderColor: "var(--cf-border)",
        borderRadius: "var(--cf-radius)",
      }) as React.CSSProperties,
    [],
  );
  const cardClass = cn("border shadow-sm backdrop-blur-xl", theme.id === "glass-midnight" ? "backdrop-blur-2xl" : "");

  const renderBlock = (block: BioBlockData, index: number) => {
    const props: BlockProps = { block, profile, products, socials, preview };
    let inner: React.ReactNode = null;
    switch (block.type) {
      case "header":
        inner = <HeaderBlock {...props} />;
        break;
      case "link":
        inner = (
          <div className={cardClass} style={cardStyle}>
            <LinkCardBlock {...props} />
          </div>
        );
        break;
      case "featured":
        inner = (
          <div className="overflow-hidden" style={{ borderRadius: "var(--cf-radius)" }}>
            <FeaturedBlock {...props} />
          </div>
        );
        break;
      case "product":
        inner =
          block.type === "product" && products[(block.configJson?.productSlug as string) ?? ""] ? (
            <div className={cn(cardClass, "overflow-hidden")} style={cardStyle}>
              <ProductCardBlock {...props} />
            </div>
          ) : (
            <ProductCardBlock {...props} />
          );
        break;
      case "lead":
        inner = (
          <div className="overflow-hidden" style={{ borderRadius: "var(--cf-radius)" }}>
            <div style={{ borderRadius: "var(--cf-radius)" }} className="[&>section]:rounded-[var(--cf-radius)]">
              <LeadBlock {...props} />
            </div>
          </div>
        );
        break;
      case "video":
        inner = (
          <div className="overflow-hidden" style={{ borderRadius: "var(--cf-radius)" }}>
            <div className="[&>section]:rounded-[var(--cf-radius)]">
              <VideoBlock {...props} />
            </div>
          </div>
        );
        break;
      case "divider":
        inner = <DividerBlock {...props} />;
        break;
      case "text":
        inner = <TextBlock {...props} />;
        break;
      case "social":
        inner = (
          <div className="[&_a]:bg-[var(--cf-surface)] [&_a]:border-[var(--cf-border)]">
            <SocialBlock {...props} />
          </div>
        );
        break;
      case "countdown":
        inner = (
          <div className="overflow-hidden" style={{ borderRadius: "var(--cf-radius)" }}>
            <div className="[&>section]:rounded-[var(--cf-radius)]">
              <CountdownBlock {...props} />
            </div>
          </div>
        );
        break;
      case "faq":
        inner = (
          <div className="overflow-hidden [&>section>div]:rounded-[var(--cf-radius)]" style={{ borderRadius: "var(--cf-radius)" }}>
            <FaqBlock {...props} />
          </div>
        );
        break;
      default:
        inner = null;
    }
    if (!inner) return null;
    return (
      <div
        key={block.id}
        className={cn("cf-rise w-full", preview ? "" : "pb-[1px]")}
        style={{ animationDelay: `${Math.min(index * 55, 480)}ms` }}
      >
        {inner}
      </div>
    );
  };

  return (
    <div
      style={style}
      className={cn("relative isolate w-full overflow-hidden text-[var(--cf-text)]", preview ? "min-h-full" : "min-h-dvh")}
      data-theme={theme.id}
    >
      {/* Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: theme.backdrop }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-64 opacity-60"
        style={{
          background:
            "radial-gradient(60% 100% at 50% 0%, color-mix(in srgb, var(--cf-accent) 26%, transparent), transparent 70%)",
        }}
        aria-hidden="true"
      />

      <main className={cn("relative mx-auto flex w-full max-w-[520px] flex-col gap-3.5 px-4", preview ? "pb-8 pt-6" : "pb-10 pt-8 sm:pt-10")}>
        {blocks.map((block, index) => renderBlock(block, index))}

        {blocks.length === 0 ? (
          <div className={cn(cardClass, "p-6 text-center text-sm")} style={cardStyle}>
            Your bio page is ready to build. Add blocks from the admin panel.
          </div>
        ) : null}

        <footer className="mt-6 flex flex-col items-center gap-2 pb-2 text-center">
          {footerNote ? (
            footerNote
          ) : preview ? (
            <span className="text-[11px]" style={{ color: "var(--cf-muted)" }}>
              Live preview
            </span>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] font-medium" style={{ color: "var(--cf-muted)" }}>
              <a href={`/@${profile.username}`} className="inline-flex items-center gap-1 hover:underline" style={{ color: "var(--cf-muted)" }}>
                <Globe className="size-3" /> @{profile.username}
              </a>
              <a href="/store" className="hover:underline" style={{ color: "var(--cf-muted)" }}>
                Store
              </a>
              <a href="/book" className="hover:underline" style={{ color: "var(--cf-muted)" }}>
                Book a call
              </a>
              <span className="inline-flex items-center gap-1 opacity-70">
                <ExternalLink className="size-3" /> CreatorFlow
              </span>
            </div>
          )}
        </footer>
      </main>
    </div>
  );
}
