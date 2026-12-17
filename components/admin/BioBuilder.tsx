"use client";

import * as React from "react";
import Link from "next/link";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlignCenter,
  AlignLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  GripVertical,
  HelpCircle,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  Loader2,
  Mail,
  Megaphone,
  Minus,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Save,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Type,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/field";
import { Switch, SwitchRow } from "@/components/ui/switch";
import {
  BioPage,
  type BioBlockData,
  type BioProductData,
  type BioPageProfileData,
} from "@/components/bio/BioPage";
import {
  BIO_BLOCK_TYPES,
  BLOCK_TYPE_LABEL,
  defaultConfigFor,
  type BioBlockType,
  type SocialLink,
} from "@/lib/domain";
import {
  THEME_PRESETS,
  THEME_PRESET_LIST,
  resolveTheme,
  type CustomTheme,
  type ThemePresetId,
} from "@/lib/theme";
import { cn, initials } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export type BioBuilderBlock = {
  uid: string;
  id?: string;
  type: BioBlockType;
  title: string;
  subtitle: string;
  url: string;
  thumbnailUrl: string;
  badgeText: string;
  configJson: Record<string, unknown>;
  scheduleStart: string;
  scheduleEnd: string;
  isActive: boolean;
};

export type BioBuilderProfile = {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  verifiedBadge: boolean;
  themePreset: ThemePresetId;
  customTheme: CustomTheme;
  socialLinks: SocialLink[];
  seoTitle: string;
  seoDescription: string;
};

type Props = {
  initialProfile: BioBuilderProfile;
  initialBlocks: BioBuilderBlock[];
  products: { slug: string; title: string; shortDesc: string; priceInr: number; comparePriceInr: number | null; isFree: boolean; coverImageUrl: string | null }[];
};

function newUid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `uid-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const BLOCK_ICONS: Record<BioBlockType, React.ComponentType<{ className?: string }>> = {
  header: UserRound,
  link: Link2,
  featured: Star,
  product: ShoppingBag,
  lead: Mail,
  video: Play,
  divider: Minus,
  text: Type,
  social: Share2,
  countdown: Clock,
  faq: HelpCircle,
};

const SOCIAL_PLATFORMS: { value: string; label: string; placeholder: string }[] = [
  { value: "instagram", label: "Instagram", placeholder: "https://instagram.com/yourhandle" },
  { value: "youtube", label: "YouTube", placeholder: "https://youtube.com/@yourchannel" },
  { value: "x", label: "X (Twitter)", placeholder: "https://x.com/yourhandle" },
  { value: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/you" },
  { value: "whatsapp", label: "WhatsApp", placeholder: "https://wa.me/91XXXXXXXXXX" },
  { value: "telegram", label: "Telegram", placeholder: "https://t.me/yourchannel" },
  { value: "website", label: "Website", placeholder: "https://yoursite.com" },
  { value: "email", label: "Email", placeholder: "mailto:you@example.com" },
];

/* -------------------------------------------------------------------------- */
/*  Sortable row                                                              */
/* -------------------------------------------------------------------------- */

function SortableBlockRow({
  block,
  index,
  selected,
  onSelect,
  onToggleActive,
  onDuplicate,
  onDelete,
}: {
  block: BioBuilderBlock;
  index: number;
  selected: boolean;
  onSelect: () => void;
  onToggleActive: (value: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.uid });
  const Icon = BLOCK_ICONS[block.type];
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
  };
  const label = block.title.trim() || BLOCK_TYPE_LABEL[block.type];
  const summary =
    block.type === "product"
      ? (block.configJson.productSlug as string) || "No product selected"
      : block.type === "lead"
        ? (block.configJson.headline as string) || "Lead capture form"
        : block.type === "text"
          ? (block.configJson.body as string)?.slice(0, 80) || ""
          : block.subtitle || block.url || "";

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "group flex items-center gap-2 rounded-xl border bg-card/80 px-2 py-2 transition-colors",
        selected ? "border-primary/60 bg-primary/[0.06]" : "border-border hover:border-white/20",
        isDragging && "shadow-2xl ring-2 ring-primary/40",
        !block.isActive && "opacity-55",
      )}
    >
      <button
        type="button"
        className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-white/[0.06] hover:text-foreground active:cursor-grabbing"
        aria-label={`Drag to reorder ${label}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none"
        aria-expanded={selected}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-black/25 text-muted-foreground">
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{label}</span>
            {!block.isActive ? <Badge variant="secondary" className="text-[9px]">Hidden</Badge> : null}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
            {BLOCK_TYPE_LABEL[block.type]}
            {summary ? ` · ${summary}` : ""}
          </span>
        </span>
        <span className="shrink-0 text-[10px] font-mono text-muted-foreground/60">#{index + 1}</span>
      </button>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => onToggleActive(!block.isActive)}
          className="hidden size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground sm:flex"
          aria-label={block.isActive ? `Hide ${label}` : `Show ${label}`}
          title={block.isActive ? "Visible — click to hide" : "Hidden — click to show"}
        >
          {block.isActive ? <Eye className="size-4" /> : <Eye className="size-4 opacity-40" />}
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
          aria-label={`Duplicate ${label}`}
          title="Duplicate"
        >
          <Copy className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
          aria-label={`Delete ${label}`}
          title="Delete"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </li>
  );
}

/* -------------------------------------------------------------------------- */
/*  Config editors                                                            */
/* -------------------------------------------------------------------------- */

function TagsInput({
  value,
  onChange,
  placeholder = "Add tag and press Enter",
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = React.useState("");
  const add = () => {
    const parts = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = Array.from(new Set([...value, ...parts])).slice(0, 20);
    onChange(next);
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-black/25 py-1 pl-2.5 pr-1 text-xs text-foreground/90"
          >
            {tag}
            <button
              type="button"
              onClick={() => onChange(value.filter((t) => t !== tag))}
              className="flex size-4 items-center justify-center rounded-full hover:bg-white/10"
              aria-label={`Remove ${tag}`}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          maxLength={60}
        />
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
    </div>
  );
}

function BlockEditor({
  block,
  products,
  onChange,
  onConfig,
}: {
  block: BioBuilderBlock;
  products: Props["products"];
  onChange: (patch: Partial<BioBuilderBlock>) => void;
  onConfig: (patch: Record<string, unknown>) => void;
}) {
  const cfg = block.configJson as Record<string, unknown>;
  const type = block.type;

  return (
    <div className="space-y-4">
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field>
          <Label htmlFor="blk-title">Admin label / title</Label>
          <Input
            id="blk-title"
            value={block.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder={BLOCK_TYPE_LABEL[type]}
            maxLength={140}
          />
          <FieldHint>Shown as the block heading on your page (and in the block list).</FieldHint>
        </Field>
        <Field>
          <Label htmlFor="blk-badge">
            Badge text <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
          </Label>
          <Input
            id="blk-badge"
            value={block.badgeText}
            onChange={(e) => onChange({ badgeText: e.target.value })}
            placeholder="NEW · FREE"
            maxLength={40}
          />
        </Field>
      </div>

      {/* URL row for link-like blocks */}
      {type === "link" || type === "featured" ? (
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field>
            <Label htmlFor="blk-url">Destination URL</Label>
            <Input
              id="blk-url"
              value={block.url}
              onChange={(e) => onChange({ url: e.target.value })}
              placeholder="https://…"
              maxLength={2000}
              inputMode="url"
            />
          </Field>
          <Field>
            <Label htmlFor="blk-thumb">Thumbnail image URL</Label>
            <Input
              id="blk-thumb"
              value={block.thumbnailUrl}
              onChange={(e) => onChange({ thumbnailUrl: e.target.value })}
              placeholder="https://…/cover.jpg"
              maxLength={2000}
              inputMode="url"
            />
          </Field>
        </div>
      ) : null}

      {type === "featured" ? (
        <Field>
          <Label htmlFor="blk-sub">Description</Label>
          <Textarea
            id="blk-sub"
            value={block.subtitle}
            onChange={(e) => onChange({ subtitle: e.target.value })}
            placeholder="A short line that sells the click."
            maxLength={400}
          />
        </Field>
      ) : null}

      {/* Per-type config */}
      {type === "header" ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <SwitchRow
            label="Show verified badge"
            description="Display the verified check next to your avatar."
            checked={Boolean(cfg.showVerified ?? true)}
            onCheckedChange={(v) => onConfig({ showVerified: v })}
          />
          <SwitchRow
            label="Show social icons"
            description="Display your social links under the bio."
            checked={Boolean(cfg.showSocials ?? true)}
            onCheckedChange={(v) => onConfig({ showSocials: v })}
          />
        </div>
      ) : null}

      {type === "link" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="blk-linkdesc">Description</Label>
            <Input
              id="blk-linkdesc"
              value={block.subtitle}
              onChange={(e) => onChange({ subtitle: e.target.value })}
              placeholder="What will they find when they tap?"
              maxLength={120}
            />
          </Field>
          <SwitchRow
            label="Highlight this card"
            description="Uses your accent colour for the icon tile to draw attention."
            checked={Boolean(cfg.highlight ?? false)}
            onCheckedChange={(v) => onConfig({ highlight: v })}
          />
        </div>
      ) : null}

      {type === "featured" ? (
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field>
            <Label htmlFor="blk-feat-eyebrow">Eyebrow</Label>
            <Input
              id="blk-feat-eyebrow"
              value={(cfg.eyebrow as string) ?? ""}
              onChange={(e) => onConfig({ eyebrow: e.target.value })}
              placeholder="Featured"
              maxLength={40}
            />
          </Field>
          <Field>
            <Label htmlFor="blk-feat-cta">Button label</Label>
            <Input
              id="blk-feat-cta"
              value={(cfg.ctaLabel as string) ?? ""}
              onChange={(e) => onConfig({ ctaLabel: e.target.value })}
              placeholder="Explore now"
              maxLength={40}
            />
          </Field>
        </div>
      ) : null}

      {type === "product" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="blk-product">Product</Label>
            <Select
              id="blk-product"
              value={(cfg.productSlug as string) ?? ""}
              onChange={(e) => {
                const slug = e.target.value;
                const prod = products.find((p) => p.slug === slug);
                onConfig({ productSlug: slug });
                if (prod) onChange({ subtitle: prod.shortDesc });
              }}
            >
              <option value="">Select a product…</option>
              {products.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.title} {p.isFree ? "(Free)" : `(₹${p.priceInr})`}
                </option>
              ))}
            </Select>
            <FieldHint>
              Only published products appear.{" "}
              <Link href="/admin/store" className="text-primary hover:underline">
                Manage products →
              </Link>
            </FieldHint>
          </Field>
          <SwitchRow
            label="Compact card"
            description="Show a slim horizontal card instead of a large cover card."
            checked={Boolean(cfg.compact ?? false)}
            onCheckedChange={(v) => onConfig({ compact: v })}
          />
        </div>
      ) : null}

      {type === "lead" ? (
        <div className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="blk-lead-headline">Headline</Label>
              <Input
                id="blk-lead-headline"
                value={(cfg.headline as string) ?? ""}
                onChange={(e) => onConfig({ headline: e.target.value })}
                placeholder="Get the free resource"
                maxLength={100}
              />
            </Field>
            <Field>
              <Label htmlFor="blk-lead-cta">Button label</Label>
              <Input
                id="blk-lead-cta"
                value={(cfg.ctaLabel as string) ?? ""}
                onChange={(e) => onConfig({ ctaLabel: e.target.value })}
                placeholder="Send it to me"
                maxLength={40}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="blk-lead-sub">Supporting text</Label>
            <Textarea
              id="blk-lead-sub"
              value={(cfg.subtext as string) ?? ""}
              onChange={(e) => onConfig({ subtext: e.target.value })}
              placeholder="Drop your details and I'll send it instantly."
              maxLength={240}
              className="min-h-[68px]"
            />
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="blk-lead-collect">Collect</Label>
              <Select
                id="blk-lead-collect"
                value={(cfg.collect as string) ?? "email"}
                onChange={(e) => onConfig({ collect: e.target.value })}
              >
                <option value="email">Email only</option>
                <option value="phone">Phone / WhatsApp only</option>
                <option value="both">Email + Phone</option>
              </Select>
            </Field>
            <Field>
              <Label htmlFor="blk-lead-success">Success message</Label>
              <Input
                id="blk-lead-success"
                value={(cfg.successMessage as string) ?? ""}
                onChange={(e) => onConfig({ successMessage: e.target.value })}
                placeholder="Check your inbox!"
                maxLength={200}
              />
            </Field>
          </div>
          <Field>
            <Label>Tags applied to new leads</Label>
            <TagsInput
              value={Array.isArray(cfg.tags) ? (cfg.tags as string[]) : []}
              onChange={(next) => onConfig({ tags: next })}
            />
            <FieldHint>Use tags to segment leads (e.g. bio-lead, freebie).</FieldHint>
          </Field>
        </div>
      ) : null}

      {type === "video" ? (
        <Field>
          <Label htmlFor="blk-video">YouTube / Vimeo embed URL</Label>
          <Input
            id="blk-video"
            value={(cfg.embedUrl as string) ?? ""}
            onChange={(e) => onConfig({ embedUrl: e.target.value })}
            placeholder="https://www.youtube.com/watch?v=…"
            maxLength={2000}
            inputMode="url"
          />
          <FieldHint>Paste a regular YouTube or Vimeo link — it&apos;s converted to a privacy-friendly embed.</FieldHint>
        </Field>
      ) : null}

      {type === "text" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="blk-text-body">Body</Label>
            <Textarea
              id="blk-text-body"
              value={(cfg.body as string) ?? ""}
              onChange={(e) => onConfig({ body: e.target.value })}
              placeholder="Write a short announcement, quote or note."
              maxLength={1200}
              className="min-h-[96px]"
            />
          </Field>
          <div className="flex gap-2" role="group" aria-label="Text alignment">
            {(
              [
                { v: "left", label: "Left", Icon: AlignLeft },
                { v: "center", label: "Center", Icon: AlignCenter },
              ] as const
            ).map(({ v, label, Icon }) => {
              const active = ((cfg.align as string) ?? "center") === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => onConfig({ align: v })}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "border-primary/60 bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" /> {label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {type === "divider" ? (
        <Field>
          <Label htmlFor="blk-div-style">Style</Label>
          <Select
            id="blk-div-style"
            value={(cfg.style as string) ?? "line"}
            onChange={(e) => onConfig({ style: e.target.value })}
          >
            <option value="line">Thin line</option>
            <option value="dots">Dots</option>
            <option value="space">Empty space</option>
          </Select>
        </Field>
      ) : null}

      {type === "social" ? (
        <Field>
          <Label htmlFor="blk-social-title">Section title (optional)</Label>
          <Input
            id="blk-social-title"
            value={(cfg.title as string) ?? block.title ?? ""}
            onChange={(e) => {
              onConfig({ title: e.target.value });
            }}
            placeholder="Find me on"
            maxLength={60}
          />
          <FieldHint>Icons come from the Social links section above.</FieldHint>
        </Field>
      ) : null}

      {type === "countdown" ? (
        <div className="space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="blk-count-label">Small label</Label>
              <Input
                id="blk-count-label"
                value={(cfg.label as string) ?? ""}
                onChange={(e) => onConfig({ label: e.target.value })}
                placeholder="Offer ends in"
                maxLength={60}
              />
            </Field>
            <Field>
              <Label htmlFor="blk-count-target">Target date &amp; time</Label>
              <Input
                id="blk-count-target"
                type="datetime-local"
                value={toLocalInput((cfg.targetIso as string) ?? "")}
                onChange={(e) => onConfig({ targetIso: fromLocalInput(e.target.value) ?? new Date().toISOString() })}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="blk-count-expired">Expired message</Label>
            <Input
              id="blk-count-expired"
              value={(cfg.expiredText as string) ?? ""}
              onChange={(e) => onConfig({ expiredText: e.target.value })}
              placeholder="Offer ended"
              maxLength={80}
            />
          </Field>
        </div>
      ) : null}

      {type === "faq" ? (
        <div className="space-y-2.5">
          <Label>Questions &amp; answers</Label>
          {(Array.isArray(cfg.items) ? (cfg.items as { q: string; a: string }[]) : []).map((item, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-border bg-black/15 p-3">
              <div className="flex items-center gap-2">
                <Input
                  value={item.q}
                  onChange={(e) => {
                    const items = [...((cfg.items as { q: string; a: string }[]) ?? [])];
                    items[idx] = { ...items[idx]!, q: e.target.value };
                    onConfig({ items });
                  }}
                  placeholder={`Question ${idx + 1}`}
                  maxLength={160}
                />
                <button
                  type="button"
                  onClick={() => {
                    const items = [...((cfg.items as { q: string; a: string }[]) ?? [])].filter((_, i) => i !== idx);
                    onConfig({ items });
                  }}
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                  aria-label={`Remove question ${idx + 1}`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
              <Textarea
                value={item.a}
                onChange={(e) => {
                  const items = [...((cfg.items as { q: string; a: string }[]) ?? [])];
                  items[idx] = { ...items[idx]!, a: e.target.value };
                  onConfig({ items });
                }}
                placeholder="Answer"
                maxLength={1200}
                className="min-h-[60px]"
              />
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const items = [...((cfg.items as { q: string; a: string }[]) ?? [])];
              if (items.length >= 10) {
                toast.error("Maximum 10 FAQ items.");
                return;
              }
              items.push({ q: "New question?", a: "Add an answer." });
              onConfig({ items });
            }}
          >
            <Plus className="size-3.5" /> Add question
          </Button>
        </div>
      ) : null}

      {/* Scheduling */}
      <div className="rounded-xl border border-border bg-black/15 p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Clock className="size-3.5" /> Visibility &amp; scheduling
        </p>
        <div className="mt-3 grid gap-3.5 sm:grid-cols-2">
          <Field>
            <Label htmlFor="blk-start">Show from (optional)</Label>
            <Input
              id="blk-start"
              type="datetime-local"
              value={block.scheduleStart}
              onChange={(e) => onChange({ scheduleStart: e.target.value })}
            />
          </Field>
          <Field>
            <Label htmlFor="blk-end">Hide after (optional)</Label>
            <Input
              id="blk-end"
              type="datetime-local"
              value={block.scheduleEnd}
              onChange={(e) => onChange({ scheduleEnd: e.target.value })}
            />
          </Field>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          Leave blank to always show it. Scheduled blocks are hidden outside the window — handy for launches and
          limited-time offers. Times use your local timezone.
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Main BioBuilder                                                           */
/* -------------------------------------------------------------------------- */

export function BioBuilder({ initialProfile, initialBlocks, products }: Props) {
  const [profile, setProfile] = React.useState<BioBuilderProfile>(initialProfile);
  const [blocks, setBlocks] = React.useState<BioBuilderBlock[]>(initialBlocks);
  const [socials, setSocials] = React.useState<SocialLink[]>(
    initialProfile.socialLinks.length > 0 ? initialProfile.socialLinks : [],
  );
  const [selectedUid, setSelectedUid] = React.useState<string | null>(initialBlocks[0]?.uid ?? null);
  const [showAdd, setShowAdd] = React.useState(initialBlocks.length === 0);
  const [saving, setSaving] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const [showPreview, setShowPreview] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const markDirty = React.useCallback(() => setDirty(true), []);

  const setProfileField = <K extends keyof BioBuilderProfile>(key: K, value: BioBuilderProfile[K]) => {
    setProfile((p) => ({ ...p, [key]: value }));
    markDirty();
  };

  const updateBlock = (uid: string, patch: Partial<BioBuilderBlock>) => {
    setBlocks((list) => list.map((b) => (b.uid === uid ? { ...b, ...patch } : b)));
    markDirty();
  };

  const updateConfig = (uid: string, patch: Record<string, unknown>) => {
    setBlocks((list) =>
      list.map((b) => (b.uid === uid ? { ...b, configJson: { ...b.configJson, ...patch } } : b)),
    );
    markDirty();
  };

  const addBlock = (type: BioBlockType) => {
    if (blocks.length >= 40) {
      toast.error("You've reached the 40-block limit.");
      return;
    }
    const uid = newUid();
    const defaults = defaultConfigFor(type) as unknown as Record<string, unknown>;
    let title = BLOCK_TYPE_LABEL[type];
    let subtitle = "";
    let configJson = defaults;
    if (type === "product") {
      configJson = { ...defaults, productSlug: products[0]?.slug ?? "" };
      title = products[0]?.title ?? "Product";
      subtitle = products[0]?.shortDesc ?? "";
    }
    if (type === "lead") {
      title = "";
    }
    const block: BioBuilderBlock = {
      uid,
      type,
      title,
      subtitle,
      url: "",
      thumbnailUrl: "",
      badgeText: "",
      configJson,
      scheduleStart: "",
      scheduleEnd: "",
      isActive: true,
    };
    setBlocks((list) => [...list, block]);
    setSelectedUid(uid);
    setShowAdd(false);
    markDirty();
    toast.success(`${BLOCK_TYPE_LABEL[type]} added`);
  };

  const duplicateBlock = (uid: string) => {
    const source = blocks.find((b) => b.uid === uid);
    if (!source) return;
    if (blocks.length >= 40) {
      toast.error("You've reached the 40-block limit.");
      return;
    }
    const copy: BioBuilderBlock = {
      ...structuredClone(source),
      uid: newUid(),
      id: undefined,
      title: source.title ? `${source.title} (copy)` : source.title,
    };
    setBlocks((list) => {
      const idx = list.findIndex((b) => b.uid === uid);
      const next = [...list];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setSelectedUid(copy.uid);
    markDirty();
  };

  const deleteBlock = (uid: string) => {
    setBlocks((list) => list.filter((b) => b.uid !== uid));
    if (selectedUid === uid) setSelectedUid(null);
    markDirty();
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setBlocks((list) => {
      const oldIndex = list.findIndex((b) => b.uid === active.id);
      const newIndex = list.findIndex((b) => b.uid === over.id);
      if (oldIndex < 0 || newIndex < 0) return list;
      return arrayMove(list, oldIndex, newIndex);
    });
    markDirty();
  };

  const save = React.useCallback(async () => {
    if (saving) return;
    setError(null);
    if (profile.displayName.trim().length === 0) {
      setError("Display name is required.");
      return;
    }
    if (!/^[a-z0-9._]{2,30}$/.test(profile.username.trim().toLowerCase())) {
      setError("Username must be 2–30 characters: lowercase letters, numbers, dots or underscores.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/bio", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: profile.username.trim().toLowerCase(),
          displayName: profile.displayName.trim(),
          bio: profile.bio.trim(),
          avatarUrl: profile.avatarUrl.trim() || null,
          verifiedBadge: profile.verifiedBadge,
          themePreset: profile.themePreset,
          customTheme: {
            ...(profile.customTheme.bg ? { bg: profile.customTheme.bg } : {}),
            ...(profile.customTheme.surface ? { surface: profile.customTheme.surface } : {}),
            ...(profile.customTheme.text ? { text: profile.customTheme.text } : {}),
            ...(profile.customTheme.accent ? { accent: profile.customTheme.accent } : {}),
            ...(profile.customTheme.accentText ? { accentText: profile.customTheme.accentText } : {}),
            ...(profile.customTheme.radius ? { radius: profile.customTheme.radius } : {}),
            ...(profile.customTheme.font ? { font: profile.customTheme.font } : {}),
          },
          socialLinks: socials
            .filter((s) => s.platform.trim() && s.url.trim())
            .map((s) => ({
              platform: s.platform,
              url: s.url.trim(),
              ...(s.label?.trim() ? { label: s.label.trim() } : {}),
            })),
          seoTitle: profile.seoTitle.trim() || null,
          seoDescription: profile.seoDescription.trim() || null,
          blocks: blocks.map((b) => ({
            ...(b.id ? { id: b.id } : {}),
            type: b.type,
            title: b.title.trim() || null,
            subtitle: b.subtitle.trim() || null,
            url: b.url.trim() || null,
            thumbnailUrl: b.thumbnailUrl.trim() || null,
            badgeText: b.badgeText.trim() || null,
            configJson: b.configJson,
            scheduleStart: fromLocalInput(b.scheduleStart),
            scheduleEnd: fromLocalInput(b.scheduleEnd),
            isActive: b.isActive,
          })),
        }),
      });
      let data: { ok?: boolean; error?: string; username?: string } = {};
      try {
        data = await response.json();
      } catch {
        data = {};
      }
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not save your bio page. Please try again.");
        toast.error(data.error ?? "Save failed");
        return;
      }
      setDirty(false);
      toast.success("Bio page saved!");
      // Reflect server-normalized username/urls without a full reload.
      if (data.username && data.username !== profile.username) {
        setProfile((p) => ({ ...p, username: data.username! }));
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }, [blocks, profile, saving, socials]);

  // Cmd/Ctrl+S saves
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  // Warn before leaving with unsaved changes
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const selected = blocks.find((b) => b.uid === selectedUid) ?? null;

  /* ----------------------------- preview data ----------------------------- */
  const previewProfile: BioPageProfileData = React.useMemo(
    () => ({
      username: profile.username || "yourhandle",
      displayName: profile.displayName || "Your Name",
      bio: profile.bio,
      avatarUrl: profile.avatarUrl.trim() || null,
      verifiedBadge: profile.verifiedBadge,
      themePreset: profile.themePreset,
      customThemeJson: profile.customTheme as CustomTheme,
      socialLinksJson: socials.filter((s) => s.platform && s.url.trim()),
    }),
    [profile, socials],
  );
  const previewBlocks: BioBlockData[] = React.useMemo(
    () =>
      blocks
        .filter((b) => b.isActive)
        .map((b) => ({
          id: b.uid,
          type: b.type,
          title: b.title.trim() || null,
          subtitle: b.subtitle.trim() || null,
          url: b.url.trim() || null,
          thumbnailUrl: b.thumbnailUrl.trim() || null,
          badgeText: b.badgeText.trim() || null,
          configJson: { ...(defaultConfigFor(b.type) as unknown as Record<string, unknown>), ...b.configJson },
        })),
    [blocks],
  );
  const previewProducts: Record<string, BioProductData> = React.useMemo(
    () => Object.fromEntries(products.map((p) => [p.slug, { ...p }])),
    [products],
  );

  const theme = resolveTheme(profile.themePreset, profile.customTheme);
  const activePreset = THEME_PRESETS[profile.themePreset] ?? THEME_PRESETS["creator-dark"];
  const setCustom = (patch: Partial<CustomTheme>) => {
    setProfile((p) => ({ ...p, customTheme: { ...p.customTheme, ...patch } }));
    markDirty();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Bio page builder</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Your link-in-bio</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Drag blocks to reorder, edit on the left and watch the live preview. Changes go live when you save.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link href={`/@${profile.username || "yourhandle"}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" /> View live page
            </Link>
          </Button>
          <Button variant="outline" className="xl:hidden" onClick={() => setShowPreview(true)}>
            <Eye className="size-4" /> Preview
          </Button>
          <Button onClick={() => void save()} disabled={saving || !dirty} className="min-w-[132px]">
            {saving ? <Loader2 className="size-4 animate-spin" /> : dirty ? <Save className="size-4" /> : <Check className="size-4" />}
            {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
          </Button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* ------------------------------ Left column ------------------------------ */}
        <div className="min-w-0 space-y-6">
          {/* Profile & SEO */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <UserRound className="size-4" />
                </span>
                <div>
                  <CardTitle>Profile</CardTitle>
                  <CardDescription>Your name, handle, photo and bio.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {/* Avatar preview */}
                <div className="flex shrink-0 flex-col items-center gap-2">
                  {profile.avatarUrl.trim() ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profile.avatarUrl.trim()}
                      alt="Avatar preview"
                      className="size-20 rounded-full border-2 border-border object-cover"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <span
                      className="flex size-20 items-center justify-center rounded-full text-xl font-bold text-white"
                      style={{ background: `linear-gradient(140deg, ${theme.colors.accent}, ${theme.colors.surfaceAlt})` }}
                    >
                      {initials(profile.displayName || profile.username) || "CF"}
                    </span>
                  )}
                </div>
                <div className="grid min-w-0 flex-1 gap-3.5 sm:grid-cols-2">
                  <Field>
                    <Label htmlFor="bio-display-name">Display name</Label>
                    <Input
                      id="bio-display-name"
                      value={profile.displayName}
                      onChange={(e) => setProfileField("displayName", e.target.value)}
                      placeholder="Your Name"
                      maxLength={80}
                    />
                  </Field>
                  <Field>
                    <Label htmlFor="bio-username">Username (handle)</Label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                        @
                      </span>
                      <Input
                        id="bio-username"
                        value={profile.username}
                        onChange={(e) =>
                          setProfileField("username", e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ""))
                        }
                        placeholder="yourhandle"
                        maxLength={30}
                        className="pl-7"
                      />
                    </div>
                    <FieldHint>
                      Public URL:{" "}
                      <span className="font-mono text-foreground/75">/@{(profile.username || "yourhandle").trim()}</span>
                    </FieldHint>
                  </Field>
                </div>
              </div>

              <Field>
                <Label htmlFor="bio-avatar-url">
                  Avatar image URL{" "}
                  <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
                </Label>
                <Input
                  id="bio-avatar-url"
                  value={profile.avatarUrl}
                  onChange={(e) => setProfileField("avatarUrl", e.target.value)}
                  placeholder="https://…/photo.jpg"
                  maxLength={2000}
                  inputMode="url"
                />
              </Field>

              <Field>
                <Label htmlFor="bio-bio">Bio</Label>
                <Textarea
                  id="bio-bio"
                  value={profile.bio}
                  onChange={(e) => setProfileField("bio", e.target.value)}
                  placeholder="Tell visitors who you are and what they'll find here."
                  maxLength={400}
                  className="min-h-[80px]"
                />
                <FieldHint>{profile.bio.length}/400 characters · line breaks are preserved.</FieldHint>
              </Field>

              <SwitchRow
                label="Verified badge"
                description="Show a check badge on your avatar."
                checked={profile.verifiedBadge}
                onCheckedChange={(v) => setProfileField("verifiedBadge", v)}
              />

              <details className="group rounded-xl border border-border bg-black/15 p-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium">
                  <span>SEO &amp; social sharing</span>
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-3.5 space-y-3.5">
                  <Field>
                    <Label htmlFor="bio-seo-title">
                      Meta title <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
                    </Label>
                    <Input
                      id="bio-seo-title"
                      value={profile.seoTitle}
                      onChange={(e) => setProfileField("seoTitle", e.target.value)}
                      placeholder="Your Name — Links, Freebies & Store"
                      maxLength={70}
                    />
                    <FieldHint>{profile.seoTitle.length}/70 characters</FieldHint>
                  </Field>
                  <Field>
                    <Label htmlFor="bio-seo-desc">
                      Meta description{" "}
                      <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
                    </Label>
                    <Textarea
                      id="bio-seo-desc"
                      value={profile.seoDescription}
                      onChange={(e) => setProfileField("seoDescription", e.target.value)}
                      placeholder="One sentence about what visitors get here."
                      maxLength={160}
                      className="min-h-[64px]"
                    />
                    <FieldHint>{profile.seoDescription.length}/160 characters</FieldHint>
                  </Field>
                </div>
              </details>
            </CardContent>
          </Card>

          {/* Theme */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/12 text-violet-300">
                  <Palette className="size-4" />
                </span>
                <div>
                  <CardTitle>Theme</CardTitle>
                  <CardDescription>Pick a preset, then fine-tune colours if you like.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Theme presets">
                {THEME_PRESET_LIST.map((preset) => {
                  const active = profile.themePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setProfileField("themePreset", preset.id)}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                        active
                          ? "border-primary bg-primary/[0.07] shadow-[0_0_0_1px_var(--color-primary)]"
                          : "border-border bg-black/15 hover:border-white/20",
                      )}
                    >
                      <span
                        className="flex size-12 shrink-0 flex-col justify-between overflow-hidden rounded-lg border border-white/10 p-1.5"
                        style={{ background: preset.colors.bg }}
                        aria-hidden
                      >
                        <span className="h-1.5 w-7 rounded-full" style={{ background: preset.colors.accent }} />
                        <span className="h-1.5 w-full rounded-full" style={{ background: preset.colors.surface }} />
                        <span className="h-1.5 w-5 rounded-full" style={{ background: preset.colors.surfaceAlt }} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{preset.name}</span>
                          {active ? <Check className="size-3.5 text-primary" /> : null}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {preset.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <details className="group rounded-xl border border-border bg-black/15 p-3.5" open={Object.keys(profile.customTheme).length > 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium">
                  <span>Custom overrides</span>
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-4 space-y-4">
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    {(
                      [
                        { key: "bg", label: "Background", fallback: activePreset.colors.bg },
                        { key: "surface", label: "Card surface", fallback: activePreset.colors.surface },
                        { key: "text", label: "Text", fallback: activePreset.colors.text },
                        { key: "accent", label: "Accent", fallback: activePreset.colors.accent },
                      ] as const
                    ).map(({ key, label, fallback }) => (
                      <Field key={key}>
                        <Label htmlFor={`ct-${key}`}>{label}</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label={`${label} colour picker`}
                            value={/^#[0-9a-fA-F]{6}$/.test(profile.customTheme[key] ?? "") ? (profile.customTheme[key] as string) : /^#[0-9a-fA-F]{6}$/.test(fallback) ? fallback : "#000000"}
                            onChange={(e) => setCustom({ [key]: e.target.value })}
                            className="size-10 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-1"
                          />
                          <Input
                            id={`ct-${key}`}
                            value={profile.customTheme[key] ?? ""}
                            onChange={(e) => setCustom({ [key]: e.target.value })}
                            placeholder={fallback}
                            maxLength={80}
                            className="font-mono text-xs"
                          />
                        </div>
                      </Field>
                    ))}
                  </div>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field>
                      <Label htmlFor="ct-radius">Card radius</Label>
                      <Select
                        id="ct-radius"
                        value={profile.customTheme.radius ?? ""}
                        onChange={(e) => setCustom({ radius: e.target.value || undefined })}
                      >
                        <option value="">Preset ({activePreset.radius})</option>
                        <option value="8px">Subtle (8px)</option>
                        <option value="14px">Soft (14px)</option>
                        <option value="20px">Rounded (20px)</option>
                        <option value="28px">Pill-like (28px)</option>
                      </Select>
                    </Field>
                    <Field>
                      <Label htmlFor="ct-font">Heading font</Label>
                      <Select
                        id="ct-font"
                        value={profile.customTheme.font ?? ""}
                        onChange={(e) =>
                          setCustom({ font: (e.target.value || undefined) as CustomTheme["font"] })
                        }
                      >
                        <option value="">Preset ({activePreset.displayFont === "editorial" ? "Editorial serif" : "Modern sans"})</option>
                        <option value="sans">Modern sans</option>
                        <option value="editorial">Editorial serif</option>
                      </Select>
                    </Field>
                  </div>
                  {Object.keys(profile.customTheme).length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setProfile((p) => ({ ...p, customTheme: {} }));
                        markDirty();
                      }}
                    >
                      <RotateCcw className="size-3.5" /> Reset to preset
                    </Button>
                  ) : null}
                </div>
              </details>
            </CardContent>
          </Card>

          {/* Social links */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/12 text-sky-300">
                  <Share2 className="size-4" />
                </span>
                <div>
                  <CardTitle>Social links</CardTitle>
                  <CardDescription>Shown as icons under your bio and in the Social Row block.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {socials.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-xs text-muted-foreground">
                  No social links yet. Add Instagram, YouTube, X or any other profile.
                </p>
              ) : null}
              {socials.map((social, idx) => (
                <div key={idx} className="grid gap-2.5 rounded-xl border border-border bg-black/15 p-3 sm:grid-cols-[150px_minmax(0,1fr)_40px]">
                  <Select
                    aria-label={`Platform for social link ${idx + 1}`}
                    value={social.platform}
                    onChange={(e) => {
                      const next = [...socials];
                      next[idx] = { ...social, platform: e.target.value };
                      setSocials(next);
                      markDirty();
                    }}
                  >
                    {SOCIAL_PLATFORMS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                    {!SOCIAL_PLATFORMS.some((p) => p.value === social.platform) ? (
                      <option value={social.platform}>{social.platform}</option>
                    ) : null}
                  </Select>
                  <Input
                    aria-label={`URL for ${social.platform}`}
                    value={social.url}
                    onChange={(e) => {
                      const next = [...socials];
                      next[idx] = { ...social, url: e.target.value };
                      setSocials(next);
                      markDirty();
                    }}
                    placeholder={SOCIAL_PLATFORMS.find((p) => p.value === social.platform)?.placeholder ?? "https://…"}
                    maxLength={2000}
                    inputMode="url"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSocials(socials.filter((_, i) => i !== idx));
                      markDirty();
                    }}
                    className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                    aria-label={`Remove ${social.platform} link`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={socials.length >= 12}
                onClick={() => {
                  const used = new Set(socials.map((s) => s.platform));
                  const nextPlatform = SOCIAL_PLATFORMS.find((p) => !used.has(p.value))?.value ?? "website";
                  setSocials([...socials, { platform: nextPlatform, url: "" }]);
                  markDirty();
                }}
              >
                <Plus className="size-3.5" /> Add social link
              </Button>
            </CardContent>
          </Card>

          {/* Blocks */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/12 text-amber-300">
                  <LayoutTemplate className="size-4" />
                </span>
                <div>
                  <CardTitle>Blocks</CardTitle>
                  <CardDescription>
                    {blocks.length} block{blocks.length === 1 ? "" : "s"} · {blocks.filter((b) => b.isActive).length} visible.
                    Drag the handle to reorder.
                  </CardDescription>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setShowAdd((v) => !v)} aria-expanded={showAdd}>
                {showAdd ? <X className="size-3.5" /> : <Plus className="size-3.5" />} {showAdd ? "Close" : "Add block"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add palette */}
              {showAdd ? (
                <div className="cf-pop rounded-xl border border-border bg-black/20 p-3">
                  <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Choose a block type
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {BIO_BLOCK_TYPES.map((bt) => {
                      const Icon = BLOCK_ICONS[bt.type];
                      return (
                        <button
                          key={bt.type}
                          type="button"
                          onClick={() => addBlock(bt.type)}
                          className="group flex items-start gap-2.5 rounded-xl border border-border bg-card p-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          title={bt.description}
                        >
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-muted-foreground group-hover:text-primary">
                            <Icon className="size-3.5" />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold">{bt.label}</span>
                            <span className="mt-0.5 line-clamp-2 block text-[10px] leading-snug text-muted-foreground">
                              {bt.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {blocks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
                  <span className="mx-auto flex size-11 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-muted-foreground">
                    <LayoutTemplate className="size-5" />
                  </span>
                  <p className="mt-3 text-sm font-semibold">Your page is empty</p>
                  <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                    Start with a Header block (avatar + name) and add link cards, a lead box or products below it.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button size="sm" onClick={() => addBlock("header")}>
                      <UserRound className="size-3.5" /> Add header
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => addBlock("link")}>
                      <Link2 className="size-3.5" /> Add link card
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => addBlock("lead")}>
                      <Mail className="size-3.5" /> Add lead box
                    </Button>
                  </div>
                </div>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                  <SortableContext items={blocks.map((b) => b.uid)} strategy={verticalListSortingStrategy}>
                    <ul className="space-y-2">
                      {blocks.map((block, index) => (
                        <SortableBlockRow
                          key={block.uid}
                          block={block}
                          index={index}
                          selected={block.uid === selectedUid}
                          onSelect={() => setSelectedUid(block.uid === selectedUid ? null : block.uid)}
                          onToggleActive={(v) => updateBlock(block.uid, { isActive: v })}
                          onDuplicate={() => duplicateBlock(block.uid)}
                          onDelete={() => deleteBlock(block.uid)}
                        />
                      ))}
                    </ul>
                  </SortableContext>
                </DndContext>
              )}
            </CardContent>
          </Card>

          {/* Selected block editor */}
          {selected ? (
            <Card className="border-primary/30">
              <CardHeader className="flex-row items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary/12 text-primary">
                    {React.createElement(BLOCK_ICONS[selected.type], { className: "size-4" })}
                  </span>
                  <div>
                    <CardTitle>Edit {BLOCK_TYPE_LABEL[selected.type]}</CardTitle>
                    <CardDescription>Changes appear in the preview instantly.</CardDescription>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    Visible
                    <Switch
                      checked={selected.isActive}
                      onCheckedChange={(v) => updateBlock(selected.uid, { isActive: v })}
                      aria-label="Block visible"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSelectedUid(null)}
                    className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                    aria-label="Close editor"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </CardHeader>
              <CardContent>
                <BlockEditor
                  block={selected}
                  products={products}
                  onChange={(patch) => updateBlock(selected.uid, patch)}
                  onConfig={(patch) => updateConfig(selected.uid, patch)}
                />
              </CardContent>
            </Card>
          ) : blocks.length > 0 ? (
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5" /> Select a block above to edit its content.
            </p>
          ) : null}
        </div>

        {/* ------------------------------ Right column: preview ------------------------------ */}
        <aside className="hidden xl:block">
          <div className="sticky top-6">
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Eye className="size-3.5" /> Live preview
              </p>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-2 rounded-full" style={{ background: theme.colors.accent }} />
                {activePreset.name}
              </span>
            </div>
            <div className="mx-auto w-full max-w-[390px]">
              <div className="relative rounded-[2.4rem] border border-white/10 bg-[#050507] p-2 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)]">
                <div className="pointer-events-none absolute left-1/2 top-3.5 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-black" aria-hidden />
                <div className="cf-scroll h-[calc(100dvh-11rem)] max-h-[760px] min-h-[520px] overflow-y-auto overscroll-contain rounded-[1.9rem]">
                  {previewBlocks.length === 0 ? (
                    <div className="flex h-full min-h-[500px] items-center justify-center p-8 text-center text-xs text-muted-foreground">
                      Add a block to see it here.
                    </div>
                  ) : (
                    <BioPage profile={previewProfile} blocks={previewBlocks} products={previewProducts} preview />
                  )}
                </div>
              </div>
              <p className="mt-3 text-center text-[11px] text-muted-foreground">
                Preview only shows visible blocks. Scheduled blocks follow their window on the live site.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile preview overlay */}
      {showPreview ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/80 backdrop-blur-sm xl:hidden" role="dialog" aria-modal="true" aria-label="Bio page preview">
          <div className="flex items-center justify-between border-b border-border bg-[#0b0b10] px-4 py-3">
            <p className="text-sm font-semibold">Live preview</p>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="flex size-9 items-center justify-center rounded-lg border border-border text-foreground hover:bg-white/[0.06]"
              aria-label="Close preview"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="cf-scroll flex-1 overflow-y-auto">
            {previewBlocks.length === 0 ? (
              <p className="p-10 text-center text-sm text-muted-foreground">Add a block to see it here.</p>
            ) : (
              <BioPage profile={previewProfile} blocks={previewBlocks} products={previewProducts} preview />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
