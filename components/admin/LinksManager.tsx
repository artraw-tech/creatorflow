"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  MousePointerClick,
  Pause,
  Pencil,
  Plus,
  QrCode,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Select } from "@/components/ui/field";
import { SwitchRow } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/misc";
import { CopyButton } from "@/components/public/CopyButton";
import { formatDateIst, formatNumber, slugify, cn } from "@/lib/utils";

export type AdminLink = {
  id: string;
  slug: string;
  targetUrl: string;
  title: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  clickCount: number;
  isActive: boolean;
  createdAt: string;
  shortUrl: string;
  trackedUrl: string;
  qrDataUrl: string;
};

type Props = {
  links: AdminLink[];
};

type LinkForm = {
  id?: string;
  title: string;
  slug: string;
  targetUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  isActive: boolean;
};

function emptyForm(): LinkForm {
  return {
    title: "",
    slug: "",
    targetUrl: "",
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    isActive: true,
  };
}

function formFromLink(link: AdminLink): LinkForm {
  return {
    id: link.id,
    title: link.title ?? "",
    slug: link.slug,
    targetUrl: link.targetUrl,
    utmSource: link.utmSource ?? "",
    utmMedium: link.utmMedium ?? "",
    utmCampaign: link.utmCampaign ?? "",
    isActive: link.isActive,
  };
}

const SLUG_INPUT_REGEX = /^[a-z0-9][a-z0-9-]{1,49}$/;

function LinkDialog({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: LinkForm | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState<LinkForm>(initial ?? emptyForm());
  const [slugTouched, setSlugTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setForm(initial ?? emptyForm());
      setSlugTouched(Boolean(initial?.id));
      setError(null);
    }
  }, [open, initial]);

  const set = <K extends keyof LinkForm>(key: K, value: LinkForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const onTitleChange = (value: string) => {
    setForm((current) => {
      const next = { ...current, title: value };
      if (!slugTouched && !current.id) {
        next.slug = slugify(value).slice(0, 50).replace(/-+$/g, "");
      }
      return next;
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const slug = form.slug.trim().toLowerCase();
    const targetUrl = form.targetUrl.trim();
    if (!SLUG_INPUT_REGEX.test(slug)) {
      setError("Slug needs 2–50 lowercase letters, numbers or dashes (start with a letter or number).");
      return;
    }
    if (!/^https?:\/\/[^\s]+$/i.test(targetUrl)) {
      setError("Target URL must start with https:// (or http://).");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          title: form.title.trim(),
          slug,
          targetUrl,
          utmSource: form.utmSource.trim(),
          utmMedium: form.utmMedium.trim(),
          utmCampaign: form.utmCampaign.trim(),
          isActive: form.isActive,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; slug?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not save this link.");
        return;
      }
      toast.success(form.id ? "Link updated." : `Short link /go/${data.slug ?? slug} created.`);
      onSaved();
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next && !busy ? onClose() : undefined)}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{form.id ? "Edit short link" : "New short link"}</DialogTitle>
          <DialogDescription>
            Create a tracked /go/ link with optional UTM tags and an instant QR code for stories, reels and print.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          ) : null}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="link-title">Title (internal label)</Label>
              <Input
                id="link-title"
                value={form.title}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder="Free reel hook guide"
                maxLength={80}
              />
            </Field>
            <Field>
              <Label htmlFor="link-slug">Short slug</Label>
              <div className="flex items-center overflow-hidden rounded-lg border border-input bg-black/25 shadow-sm focus-within:border-primary/70 focus-within:ring-2 focus-within:ring-ring/30">
                <span className="shrink-0 border-r border-border px-2.5 py-2 font-mono text-xs text-muted-foreground">/go/</span>
                <input
                  id="link-slug"
                  value={form.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                  }}
                  placeholder="hook-guide"
                  maxLength={50}
                  autoComplete="off"
                  spellCheck={false}
                  className="h-10 w-full bg-transparent px-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                />
              </div>
              <FieldHint>2–50 chars: a–z, 0–9 and dashes. Must be unique across the site.</FieldHint>
            </Field>
          </div>

          <Field>
            <Label htmlFor="link-target">Destination URL</Label>
            <Input
              id="link-target"
              type="url"
              value={form.targetUrl}
              onChange={(e) => set("targetUrl", e.target.value)}
              placeholder="https://example.com/free-guide"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              maxLength={2000}
            />
            <FieldHint>Where visitors land after the short link redirects. Use a full https:// URL.</FieldHint>
          </Field>

          <div className="rounded-xl border border-border bg-black/15 p-3.5">
            <div className="mb-3 flex items-center gap-2">
              <Tag className="size-3.5 text-primary" />
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">UTM tags (optional)</p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-3">
              <Field>
                <Label htmlFor="link-utm-source">Source</Label>
                <Input
                  id="link-utm-source"
                  value={form.utmSource}
                  onChange={(e) => set("utmSource", e.target.value)}
                  placeholder="instagram"
                  maxLength={60}
                />
              </Field>
              <Field>
                <Label htmlFor="link-utm-medium">Medium</Label>
                <Input
                  id="link-utm-medium"
                  value={form.utmMedium}
                  onChange={(e) => set("utmMedium", e.target.value)}
                  placeholder="bio"
                  maxLength={60}
                />
              </Field>
              <Field>
                <Label htmlFor="link-utm-campaign">Campaign</Label>
                <Input
                  id="link-utm-campaign"
                  value={form.utmCampaign}
                  onChange={(e) => set("utmCampaign", e.target.value)}
                  placeholder="reel-hook-vault"
                  maxLength={60}
                />
              </Field>
            </div>
            <FieldHint className="mt-2.5">
              Appended to the destination URL at redirect time (existing UTM params on the destination are preserved).
            </FieldHint>
          </div>

          <SwitchRow
            label="Link is active"
            description="Inactive links return a friendly “link unavailable” page and stop counting clicks."
            checked={form.isActive}
            onCheckedChange={(value) => set("isActive", value)}
          />

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
              {busy ? "Saving…" : form.id ? "Save changes" : "Create short link"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function QrDialog({ link, onClose }: { link: AdminLink | null; onClose: () => void }) {
  return (
    <Dialog open={link !== null} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="max-w-md">
        {link ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <QrCode className="size-5 text-primary" /> QR code
              </DialogTitle>
              <DialogDescription>
                {link.title || link.slug} · scans straight to your tracked destination.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-4">
              <div className="rounded-2xl border border-border bg-white p-3 shadow-lg">
                {link.qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={link.qrDataUrl}
                    alt={`QR code for ${link.shortUrl}`}
                    width={240}
                    height={240}
                    className="size-56 rounded-lg sm:size-60"
                  />
                ) : (
                  <div className="flex size-56 items-center justify-center text-xs text-black/60">
                    QR code unavailable
                  </div>
                )}
              </div>
              <div className="w-full space-y-2.5">
                <div className="flex items-center gap-2 rounded-lg border border-border bg-black/20 p-1.5 pl-3">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground/90">{link.shortUrl}</span>
                  <CopyButton value={link.shortUrl} label="Copy link" variant="solid" />
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-border bg-black/20 p-1.5 pl-3">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{link.trackedUrl}</span>
                  <CopyButton value={link.trackedUrl} label="Copy target" variant="solid" />
                </div>
              </div>
              <div className="flex w-full flex-wrap gap-2">
                {link.qrDataUrl ? (
                  <Button asChild className="flex-1">
                    <a href={link.qrDataUrl} download={`creatorflow-qr-${link.slug}.png`}>
                      <Download className="size-4" /> Download PNG
                    </a>
                  </Button>
                ) : null}
                <Button variant="outline" asChild className="flex-1">
                  <a href={link.shortUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" /> Test link
                  </a>
                </Button>
              </div>
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Right-click or long-press the QR to save it for Instagram Stories, carousels or printed packaging.
              </p>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function LinksManager({ links: initialLinks }: Props) {
  const router = useRouter();
  const [links, setLinks] = React.useState(initialLinks);
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<"all" | "active" | "paused">("all");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LinkForm | null>(null);
  const [qrLink, setQrLink] = React.useState<AdminLink | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  React.useEffect(() => setLinks(initialLinks), [initialLinks]);

  // Keep an open QR modal in sync after a refresh (e.g. after editing the link).
  React.useEffect(() => {
    setQrLink((current) => {
      if (!current) return current;
      return initialLinks.find((link) => link.id === current.id) ?? null;
    });
  }, [initialLinks]);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (link: AdminLink) => {
    setEditing(formFromLink(link));
    setDialogOpen(true);
  };

  const toggleActive = async (link: AdminLink) => {
    if (busyId) return;
    setBusyId(link.id);
    const next = !link.isActive;
    setLinks((list) => list.map((item) => (item.id === link.id ? { ...item, isActive: next } : item)));
    try {
      const res = await fetch(`/api/admin/links/${encodeURIComponent(link.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setLinks((list) => list.map((item) => (item.id === link.id ? { ...item, isActive: link.isActive } : item)));
        toast.error(data.error ?? "Could not update the link.");
        return;
      }
      toast.success(next ? "Link activated." : "Link paused.");
      router.refresh();
    } catch {
      setLinks((list) => list.map((item) => (item.id === link.id ? { ...item, isActive: link.isActive } : item)));
      toast.error("Network error. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const removeLink = async (link: AdminLink) => {
    if (busyId) return;
    if (!window.confirm(`Delete the short link /go/${link.slug}? Existing QR codes will stop working.`)) return;
    setBusyId(link.id);
    try {
      const res = await fetch(`/api/admin/links/${encodeURIComponent(link.id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not delete the link.");
        return;
      }
      setLinks((list) => list.filter((item) => item.id !== link.id));
      toast.success("Short link deleted.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const totalClicks = links.reduce((sum, link) => sum + link.clickCount, 0);
  const activeCount = links.filter((link) => link.isActive).length;
  const topLink = [...links].sort((a, b) => b.clickCount - a.clickCount)[0];
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = links.filter((link) => {
    if (filter === "active" && !link.isActive) return false;
    if (filter === "paused" && link.isActive) return false;
    if (!normalizedQuery) return true;
    return (
      link.slug.includes(normalizedQuery) ||
      (link.title ?? "").toLowerCase().includes(normalizedQuery) ||
      link.targetUrl.toLowerCase().includes(normalizedQuery) ||
      (link.utmCampaign ?? "").toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Growth tools</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Short links &amp; QR</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Share one clean <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[11px]">/go/</code> link
            everywhere — track clicks, tag campaigns and download QR codes for stories and print.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" /> New short link
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Total links</p>
          <p className="mt-1 text-2xl font-semibold">{links.length}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{activeCount} active</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Total clicks</p>
            <MousePointerClick className="size-4 text-primary/80" />
          </div>
          <p className="mt-1 text-2xl font-semibold">{formatNumber(totalClicks)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">tracked redirects</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Active links</p>
          <p className="mt-1 text-2xl font-semibold">{activeCount}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{links.length - activeCount} paused</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Top performer</p>
          <p className="mt-1 truncate text-base font-semibold">
            {topLink && topLink.clickCount > 0 ? `/go/${topLink.slug}` : "No clicks yet"}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {topLink && topLink.clickCount > 0
              ? `${formatNumber(topLink.clickCount)} click${topLink.clickCount === 1 ? "" : "s"}`
              : "Share a link to start tracking"}
          </p>
        </Card>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search slug, title, URL or campaign…"
            className="pl-9"
            aria-label="Search short links"
          />
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Filter short links"
            value={filter}
            onChange={(e) => setFilter(e.target.value as "all" | "active" | "paused")}
            className="w-full sm:w-44"
          >
            <option value="all">All links ({links.length})</option>
            <option value="active">Active ({activeCount})</option>
            <option value="paused">Paused ({links.length - activeCount})</option>
          </Select>
        </div>
      </div>

      {links.length === 0 ? (
        <EmptyState
          icon={<Link2 />}
          title="No short links yet"
          description="Create a /go/ link for your latest reel, lead magnet or collaboration. Every link gets a click counter and downloadable QR code."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="size-3.5" /> Create your first link
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search />}
          title="No links match"
          description="Try a different search term or clear the status filter."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((link) => {
            const busy = busyId === link.id;
            const utms = [
              link.utmSource ? `source: ${link.utmSource}` : null,
              link.utmMedium ? `medium: ${link.utmMedium}` : null,
              link.utmCampaign ? `campaign: ${link.utmCampaign}` : null,
            ].filter(Boolean) as string[];
            return (
              <Card
                key={link.id}
                className={cn(
                  "overflow-hidden p-4 transition-colors sm:p-5",
                  !link.isActive && "border-border/60 bg-card/60",
                )}
              >
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl border border-border",
                          link.isActive ? "bg-primary/12 text-primary" : "bg-white/[0.03] text-muted-foreground",
                        )}
                      >
                        <Link2 className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className={cn("truncate text-sm font-semibold", !link.isActive && "text-muted-foreground")}>
                            {link.title || `/go/${link.slug}`}
                          </h2>
                          <Badge variant={link.isActive ? "success" : "secondary"}>
                            {link.isActive ? "Active" : "Paused"}
                          </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <code className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-foreground/90">
                            /go/{link.slug}
                          </code>
                          <span className="text-[11px] text-muted-foreground">Created {formatDateIst(link.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-black/20 p-1.5 pl-3">
                      <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground/85">{link.shortUrl}</span>
                      <CopyButton value={link.shortUrl} label="Copy" variant="solid" />
                    </div>

                    <div className="space-y-1.5">
                      <a
                        href={link.shortUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                        title={link.trackedUrl}
                      >
                        <ExternalLink className="size-3 shrink-0" />
                        <span className="truncate">{link.targetUrl}</span>
                      </a>
                      {utms.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {utms.map((utm) => (
                            <span
                              key={utm}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                            >
                              <Tag className="size-2.5" /> {utm}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col gap-3 border-t border-border pt-4 xl:items-end xl:border-0 xl:pt-0">
                    <div className="flex items-center justify-between gap-4 xl:justify-end">
                      <div className="text-left xl:text-right">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Clicks</p>
                        <p className="text-xl font-semibold tabular-nums">{formatNumber(link.clickCount)}</p>
                      </div>
                      <span className="flex size-10 items-center justify-center rounded-xl border border-border bg-white/[0.03] text-primary xl:hidden">
                        <MousePointerClick className="size-4" />
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => setQrLink(link)}>
                        <QrCode className="size-3.5" /> QR code
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openEdit(link)} disabled={busy}>
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        onClick={() => void toggleActive(link)}
                        disabled={busy}
                        aria-label={link.isActive ? `Pause /go/${link.slug}` : `Activate /go/${link.slug}`}
                        title={link.isActive ? "Pause link" : "Activate link"}
                      >
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : link.isActive ? <Pause className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        onClick={() => void removeLink(link)}
                        disabled={busy}
                        aria-label={`Delete /go/${link.slug}`}
                        title="Delete link"
                        className="text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <LinkDialog
        open={dialogOpen}
        initial={editing}
        onClose={() => setDialogOpen(false)}
        onSaved={() => router.refresh()}
      />
      <QrDialog link={qrLink} onClose={() => setQrLink(null)} />
    </div>
  );
}
