"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Search,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Select } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import type { LeadSource } from "@/lib/domain";
import { formatDateTimeIst, timeAgo } from "@/lib/utils";

export type AdminLead = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  igUsername: string | null;
  igUserId: string | null;
  source: LeadSource;
  sourceRefId: string | null;
  tags: string[];
  createdAt: string;
};

type Props = {
  leads: AdminLead[];
  counts: { total: number; today: number; withEmail: number };
  tags: string[];
};

const SOURCE_META: Record<LeadSource, { label: string; variant: "default" | "info" | "success" | "violet" }> = {
  bio: { label: "Bio page", variant: "default" },
  dm: { label: "Instagram DM", variant: "violet" },
  store: { label: "Store", variant: "success" },
  booking: { label: "Booking", variant: "info" },
};

function TagEditor({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = React.useState("");
  const add = () => {
    const parts = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    onChange(Array.from(new Set([...value, ...parts])).slice(0, 20));
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full border border-border bg-black/25 py-1 pl-2.5 pr-1 text-xs">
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
          placeholder="Add a tag and press Enter"
          maxLength={40}
        />
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
    </div>
  );
}

function EditLeadDialog({
  lead,
  allTags,
  onClose,
  onSaved,
}: {
  lead: AdminLead | null;
  allTags: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [tags, setTags] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (lead) {
      setName(lead.name ?? "");
      setEmail(lead.email ?? "");
      setPhone(lead.phone ?? "");
      setTags(lead.tags);
      setError(null);
    }
  }, [lead]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lead || busy) return;
    setError(null);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/leads/${encodeURIComponent(lead.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          tags,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not update the lead.");
        return;
      }
      toast.success("Lead updated.");
      onSaved();
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(open) => (!open && !busy ? onClose() : undefined)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit lead</DialogTitle>
          <DialogDescription>Correct contact details or add tags for segmentation.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          ) : null}
          <Field>
            <Label htmlFor="lead-name">Name</Label>
            <Input id="lead-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Name" />
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="lead-email">Email</Label>
              <Input id="lead-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} placeholder="name@example.com" />
            </Field>
            <Field>
              <Label htmlFor="lead-phone">Phone / WhatsApp</Label>
              <Input id="lead-phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={24} placeholder="+91…" />
            </Field>
          </div>
          <Field>
            <Label>Tags</Label>
            <TagEditor value={tags} onChange={setTags} />
            {allTags.length > 0 ? (
              <FieldHint>
                Existing tags:{" "}
                {allTags.slice(0, 12).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTags(Array.from(new Set([...tags, tag])).slice(0, 20))}
                    className="mr-1 mt-1 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    +{tag}
                  </button>
                ))}
              </FieldHint>
            ) : null}
          </Field>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Pencil className="size-4" />}
              {busy ? "Saving…" : "Save lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LeadsTable({ leads, counts, tags: allTags }: Props) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [source, setSource] = React.useState<LeadSource | "all">("all");
  const [tag, setTag] = React.useState<string>("all");
  const [editing, setEditing] = React.useState<AdminLead | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (source !== "all" && lead.source !== source) return false;
      if (tag !== "all" && !lead.tags.includes(tag)) return false;
      if (!q) return true;
      return [lead.name ?? "", lead.email ?? "", lead.phone ?? "", lead.igUsername ?? "", lead.tags.join(" ")].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [leads, source, tag, search]);

  const remove = async (lead: AdminLead) => {
    if (deletingId) return;
    if (!window.confirm(`Delete ${lead.name || lead.email || "this lead"}? This cannot be undone.`)) return;
    setDeletingId(lead.id);
    try {
      const res = await fetch(`/api/admin/leads/${encodeURIComponent(lead.id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not delete the lead.");
        return;
      }
      toast.success("Lead deleted.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const exportHref = `/api/admin/leads/export?source=${encodeURIComponent(source)}${search.trim() ? `&q=${encodeURIComponent(search.trim())}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Audience</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Leads</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Everyone who gave you an email or WhatsApp number from your bio, store, bookings or Instagram DMs.
          </p>
        </div>
        <Button variant="outline" asChild>
          <a href={exportHref} download>
            <Download className="size-4" /> Export CSV
          </a>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total leads", value: counts.total, hint: "all time" },
          { label: "New today", value: counts.today, hint: "since midnight IST" },
          { label: "With email", value: counts.withEmail, hint: "ready for email campaigns" },
        ].map((k) => (
          <Card key={k.label} className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{k.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{k.value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{k.hint}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select
            aria-label="Filter by source"
            value={source}
            onChange={(e) => setSource(e.target.value as LeadSource | "all")}
            className="sm:w-44"
          >
            <option value="all">All sources</option>
            {(Object.keys(SOURCE_META) as LeadSource[]).map((key) => (
              <option key={key} value={key}>
                {SOURCE_META[key].label}
              </option>
            ))}
          </Select>
          {allTags.length > 0 ? (
            <Select aria-label="Filter by tag" value={tag} onChange={(e) => setTag(e.target.value)} className="sm:w-44">
              <option value="all">All tags</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
        <div className="relative sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone, @handle…"
            aria-label="Search leads"
            className="pl-9"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={leads.length === 0 ? "No leads yet" : "No leads match your filters"}
          description={
            leads.length === 0
              ? "Share your bio page, publish a free lead magnet, or add a lead capture node to an Instagram flow."
              : "Try a different source, tag or search."
          }
          action={
            leads.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setSource("all");
                  setTag("all");
                }}
              >
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <Table>
            <THead>
              <TR>
                <TH>Lead</TH>
                <TH>Contact</TH>
                <TH>Source</TH>
                <TH>Tags</TH>
                <TH>Added</TH>
                <TH className="text-right">Actions</TH>
              </TR>
            </THead>
            <TBody>
              {filtered.map((lead) => {
                const meta = SOURCE_META[lead.source];
                const busy = deletingId === lead.id;
                return (
                  <TR key={lead.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-white/[0.04] text-muted-foreground">
                          <UserRound className="size-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{lead.name || "Unnamed lead"}</p>
                          {lead.igUsername ? (
                            <p className="truncate text-[11px] text-muted-foreground">@{lead.igUsername}</p>
                          ) : lead.sourceRefId ? (
                            <p className="truncate font-mono text-[10px] text-muted-foreground">{lead.sourceRefId}</p>
                          ) : null}
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <div className="space-y-0.5 text-xs">
                        {lead.email ? (
                          <p className="flex items-center gap-1.5">
                            <Mail className="size-3 shrink-0 text-muted-foreground" />
                            <span className="truncate">{lead.email}</span>
                          </p>
                        ) : null}
                        {lead.phone ? (
                          <p className="flex items-center gap-1.5 text-muted-foreground">
                            <Phone className="size-3 shrink-0" />
                            <span className="truncate">{lead.phone}</span>
                          </p>
                        ) : null}
                        {!lead.email && !lead.phone ? <span className="text-muted-foreground">—</span> : null}
                      </div>
                    </TD>
                    <TD>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TD>
                    <TD>
                      {lead.tags.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="flex max-w-[220px] flex-wrap gap-1">
                          {lead.tags.slice(0, 4).map((t) => (
                            <span key={t} className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {t}
                            </span>
                          ))}
                          {lead.tags.length > 4 ? <span className="text-[10px] text-muted-foreground">+{lead.tags.length - 4}</span> : null}
                        </div>
                      )}
                    </TD>
                    <TD>
                      <p className="whitespace-nowrap text-xs text-muted-foreground" title={formatDateTimeIst(lead.createdAt)}>
                        {timeAgo(lead.createdAt)}
                      </p>
                    </TD>
                    <TD>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => setEditing(lead)}
                          disabled={busy}
                          aria-label={`Edit ${lead.name ?? lead.email ?? "lead"}`}
                          title="Edit"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => void remove(lead)}
                          disabled={busy}
                          aria-label={`Delete ${lead.name ?? lead.email ?? "lead"}`}
                          title="Delete"
                          className="text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                        >
                          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                        </Button>
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
          <p className="text-[11px] text-muted-foreground">
            Showing {filtered.length} of {leads.length} leads · newest first
          </p>
        </>
      )}

      <EditLeadDialog
        lead={editing}
        allTags={allTags}
        onClose={() => setEditing(null)}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
