"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  IndianRupee,
  Loader2,
  Package,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/field";
import { SwitchRow } from "@/components/ui/switch";
import { CopyButton } from "@/components/public/CopyButton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PRODUCT_CATEGORIES,
  type DeliveryType,
  type PaymentStatus,
  type ProductCategory,
  type ProductFaq,
} from "@/lib/domain";
import { formatInr, timeAgo } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export type AdminProduct = {
  id: string;
  title: string;
  slug: string;
  shortDesc: string;
  descriptionMd: string;
  category: ProductCategory;
  priceInr: number;
  comparePriceInr: number | null;
  isFree: boolean;
  requireEmail: boolean;
  requireWhatsapp: boolean;
  deliveryType: DeliveryType;
  coverImageUrl: string | null;
  galleryJson: string[];
  faqJson: ProductFaq[];
  isPublished: boolean;
  salesCount: number;
  createdAt: string;
};

export type AdminOrder = {
  id: string;
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string | null;
  amountInr: number;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  utrReference: string | null;
  productTitle: string;
  productSlug: string;
  createdAt: string;
  paidAt: string | null;
};

type OrderStats = {
  awaitingCount: number;
  awaitingAmount: number;
  paidCount: number;
  paidRevenue: number;
  totalCount: number;
  rejectedCount: number;
};

type Props = {
  products: AdminProduct[];
  orders: AdminOrder[];
  stats: OrderStats;
  upiConfigured: boolean;
  whatsappConfigured: boolean;
  r2Configured: boolean;
};

const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; variant: "success" | "warning" | "secondary" | "destructive" }
> = {
  paid: { label: "Paid", variant: "success" },
  awaiting_verification: { label: "Awaiting UTR check", variant: "warning" },
  pending: { label: "Pending", variant: "secondary" },
  rejected: { label: "Rejected", variant: "destructive" },
};

const METHOD_LABEL: Record<string, string> = {
  free: "Free",
  upi_manual: "UPI (manual)",
  whatsapp_cod: "WhatsApp",
  razorpay: "Razorpay",
  cashfree: "Cashfree",
};

const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  PRODUCT_CATEGORIES.map((c) => [c.value, c.label]),
);

/* -------------------------------------------------------------------------- */
/*  Product form                                                              */
/* -------------------------------------------------------------------------- */

type ProductFormState = {
  id?: string;
  title: string;
  slug: string;
  shortDesc: string;
  descriptionMd: string;
  category: ProductCategory;
  priceInr: string;
  comparePriceInr: string;
  isFree: boolean;
  requireEmail: boolean;
  requireWhatsapp: boolean;
  deliveryType: DeliveryType;
  deliveryPayload: string;
  deliveryFilename: string;
  deliveryNote: string;
  coverImageUrl: string;
  galleryText: string;
  faqs: ProductFaq[];
  isPublished: boolean;
};

function emptyForm(): ProductFormState {
  return {
    title: "",
    slug: "",
    shortDesc: "",
    descriptionMd: "",
    category: "resource",
    priceInr: "0",
    comparePriceInr: "",
    isFree: false,
    requireEmail: true,
    requireWhatsapp: false,
    deliveryType: "external_url",
    deliveryPayload: "",
    deliveryFilename: "",
    deliveryNote: "",
    coverImageUrl: "",
    galleryText: "",
    faqs: [],
    isPublished: true,
  };
}

function formFromProduct(p: AdminProduct): ProductFormState {
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    shortDesc: p.shortDesc,
    descriptionMd: p.descriptionMd,
    category: p.category,
    priceInr: String(p.priceInr),
    comparePriceInr: p.comparePriceInr != null ? String(p.comparePriceInr) : "",
    isFree: p.isFree,
    requireEmail: p.requireEmail,
    requireWhatsapp: p.requireWhatsapp,
    deliveryType: p.deliveryType,
    deliveryPayload: "",
    deliveryFilename: "",
    deliveryNote: "",
    coverImageUrl: p.coverImageUrl ?? "",
    galleryText: (p.galleryJson ?? []).join("\n"),
    faqs: p.faqJson ?? [],
    isPublished: p.isPublished,
  };
}

function ProductDialog({
  open,
  onOpenChange,
  initial,
  r2Configured,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: AdminProduct | null;
  r2Configured: boolean;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState<ProductFormState>(() => (initial ? formFromProduct(initial) : emptyForm()));
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState<"cover" | "file" | null>(null);
  const editing = Boolean(initial);

  // Reset form whenever the dialog opens for a different product.
  React.useEffect(() => {
    if (open) {
      setForm(initial ? formFromProduct(initial) : emptyForm());
      setError(null);
      setUploading(null);
    }
  }, [open, initial]);

  const set = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const upload = async (kind: "image" | "file", target: "cover" | "file", file: File) => {
    setUploading(target);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string | null; key?: string; error?: string };
      if (!res.ok || !data.ok || !data.key) {
        toast.error(data.error ?? "Upload failed.");
        return;
      }
      if (kind === "image") {
        if (data.url) {
          set("coverImageUrl", data.url);
          toast.success("Cover uploaded.");
        } else {
          toast.error("Uploaded, but R2_PUBLIC_BASE_URL is not set. Paste a public URL or set it in env.");
        }
      } else {
        set("deliveryPayload", data.key);
        set("deliveryType", "r2_file");
        if (!form.deliveryFilename) set("deliveryFilename", file.name);
        toast.success("File uploaded — object key filled in.");
      }
    } catch {
      toast.error("Upload failed. Check your connection.");
    } finally {
      setUploading(null);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (form.title.trim().length < 2) {
      setError("Title must be at least 2 characters.");
      return;
    }
    if (form.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
      setError("Slug can only contain lowercase letters, numbers and dashes.");
      return;
    }
    const price = form.isFree ? 0 : Number(form.priceInr);
    if (!form.isFree && (!Number.isFinite(price) || price < 0 || !Number.isInteger(price))) {
      setError("Enter a valid whole-number price in ₹.");
      return;
    }
    const payload = form.deliveryPayload.trim();
    if (!editing || payload) {
      if (!payload) {
        setError(
          form.deliveryType === "r2_file"
            ? "Enter the R2 object key (or upload a file)."
            : form.deliveryType === "external_url"
              ? "Enter the external delivery URL."
              : "Enter the private text/instructions to deliver.",
        );
        return;
      }
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          title: form.title.trim(),
          slug: form.slug.trim(),
          shortDesc: form.shortDesc.trim(),
          descriptionMd: form.descriptionMd.trim(),
          category: form.category,
          priceInr: price,
          comparePriceInr: form.comparePriceInr.trim() === "" ? "" : Number(form.comparePriceInr),
          isFree: form.isFree,
          requireEmail: form.requireEmail,
          requireWhatsapp: form.requireWhatsapp,
          deliveryType: form.deliveryType,
          deliveryPayload: payload,
          deliveryFilename: form.deliveryType === "r2_file" ? form.deliveryFilename.trim() : "",
          deliveryNote: form.deliveryType !== "r2_file" ? form.deliveryNote.trim() : "",
          coverImageUrl: form.coverImageUrl.trim(),
          gallery: form.galleryText
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8),
          faqs: form.faqs
            .map((f) => ({ q: f.q.trim(), a: f.a.trim() }))
            .filter((f) => f.q && f.a),
          isPublished: form.isPublished,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; slug?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not save the product.");
        return;
      }
      toast.success(editing ? "Product updated." : "Product created.");
      onOpenChange(false);
      onSaved();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const payloadLabel =
    form.deliveryType === "r2_file"
      ? "R2 object key"
      : form.deliveryType === "external_url"
        ? "External delivery URL"
        : "Private text / access instructions";

  return (
    <Dialog open={open} onOpenChange={(next) => (!busy ? onOpenChange(next) : undefined)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit product" : "New product"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Update details, pricing and delivery. Leave the delivery payload blank to keep the current one."
              : "Add a digital product, lead magnet or paid service to your store."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? (
            <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
              {error}
            </div>
          ) : null}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <Label htmlFor="pf-title">Title</Label>
              <Input
                id="pf-title"
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="e.g. Reels Hook Vault"
                maxLength={120}
                required
              />
            </Field>
            <Field>
              <Label htmlFor="pf-slug">
                URL slug <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
              </Label>
              <Input
                id="pf-slug"
                value={form.slug}
                onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                placeholder="auto from title"
                maxLength={80}
              />
              <FieldHint>/store/{form.slug || "auto"}</FieldHint>
            </Field>
            <Field>
              <Label htmlFor="pf-category">Category</Label>
              <Select
                id="pf-category"
                value={form.category}
                onChange={(e) => set("category", e.target.value as ProductCategory)}
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field>
            <Label htmlFor="pf-short">Short description</Label>
            <Input
              id="pf-short"
              value={form.shortDesc}
              onChange={(e) => set("shortDesc", e.target.value)}
              placeholder="One line shown on cards and the store grid."
              maxLength={240}
            />
          </Field>

          <Field>
            <Label htmlFor="pf-desc">Full description (Markdown supported)</Label>
            <Textarea
              id="pf-desc"
              value={form.descriptionMd}
              onChange={(e) => set("descriptionMd", e.target.value)}
              placeholder={"## What's inside\n- Item one\n- Item two\n\nWho it's for…"}
              maxLength={12000}
              className="min-h-[110px] font-mono text-xs leading-relaxed"
            />
          </Field>

          {/* Pricing */}
          <div className="rounded-xl border border-border bg-black/15 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <IndianRupee className="size-3.5" /> Pricing
            </p>
            <div className="mt-3 grid gap-3.5 sm:grid-cols-3">
              <Field>
                <Label htmlFor="pf-price">Price (₹)</Label>
                <Input
                  id="pf-price"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={form.isFree ? "0" : form.priceInr}
                  disabled={form.isFree}
                  onChange={(e) => set("priceInr", e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="499"
                />
              </Field>
              <Field>
                <Label htmlFor="pf-compare">
                  Compare-at (₹) <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
                </Label>
                <Input
                  id="pf-compare"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  disabled={form.isFree}
                  value={form.isFree ? "" : form.comparePriceInr}
                  onChange={(e) => set("comparePriceInr", e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="999"
                />
              </Field>
              <div className="flex items-end">
                <SwitchRow
                  label="Free product"
                  checked={form.isFree}
                  onCheckedChange={(v) => {
                    set("isFree", v);
                    if (v) {
                      set("priceInr", "0");
                      set("comparePriceInr", "");
                    }
                  }}
                />
              </div>
            </div>
          </div>

          {/* Delivery */}
          <div className="rounded-xl border border-border bg-black/15 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Package className="size-3.5" /> Delivery
            </p>
            <div className="mt-3 space-y-3.5">
              <Field>
                <Label htmlFor="pf-delivery">How is it delivered after payment?</Label>
                <Select
                  id="pf-delivery"
                  value={form.deliveryType}
                  onChange={(e) => {
                    set("deliveryType", e.target.value as DeliveryType);
                    if (e.target.value !== "r2_file") set("deliveryPayload", "");
                  }}
                >
                  <option value="external_url">External URL — redirect to a private link (Drive, Notion, site…)</option>
                  <option value="r2_file">File stored in Cloudflare R2 — short-lived signed download</option>
                  <option value="text_secret">Private text — license key, password or instructions</option>
                </Select>
              </Field>

              <Field>
                <Label htmlFor="pf-payload">
                  {payloadLabel}
                  {editing ? (
                    <span className="normal-case tracking-normal text-muted-foreground/70"> — leave blank to keep current</span>
                  ) : null}
                </Label>
                {form.deliveryType === "text_secret" ? (
                  <Textarea
                    id="pf-payload"
                    value={form.deliveryPayload}
                    onChange={(e) => set("deliveryPayload", e.target.value)}
                    placeholder="Shown only on the buyer's private download page. e.g. Notion template link + password"
                    maxLength={8000}
                    className="min-h-[76px] font-mono text-xs"
                  />
                ) : (
                  <Input
                    id="pf-payload"
                    value={form.deliveryPayload}
                    onChange={(e) => set("deliveryPayload", e.target.value)}
                    placeholder={
                      form.deliveryType === "r2_file"
                        ? "products/your-file.pdf"
                        : "https://drive.google.com/… or https://notion.so/…"
                    }
                    maxLength={8000}
                    inputMode={form.deliveryType === "external_url" ? "url" : "text"}
                    className={form.deliveryType === "r2_file" ? "font-mono text-xs" : undefined}
                  />
                )}
                {form.deliveryType === "r2_file" ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold transition-colors hover:bg-white/[0.05] ${
                        !r2Configured || uploading ? "pointer-events-none opacity-50" : ""
                      }`}
                    >
                      {uploading === "file" ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                      {uploading === "file" ? "Uploading…" : "Upload file to R2"}
                      <input
                        type="file"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void upload("file", "file", f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <span className="text-[11px] text-muted-foreground">
                      {r2Configured
                        ? "Uploads fill the object key automatically (max 25 MB)."
                        : "R2 isn't configured in env yet — paste an object key or use External URL."}
                    </span>
                  </div>
                ) : null}
                {form.deliveryType === "r2_file" ? (
                  <div className="mt-3 grid gap-3.5 sm:grid-cols-2">
                    <Field>
                      <Label htmlFor="pf-filename">Download filename (optional)</Label>
                      <Input
                        id="pf-filename"
                        value={form.deliveryFilename}
                        onChange={(e) => set("deliveryFilename", e.target.value)}
                        placeholder="reels-hook-vault.pdf"
                        maxLength={160}
                      />
                    </Field>
                  </div>
                ) : (
                  <Field className="mt-3">
                    <Label htmlFor="pf-note">
                      Note shown with delivery <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
                    </Label>
                    <Input
                      id="pf-note"
                      value={form.deliveryNote}
                      onChange={(e) => set("deliveryNote", e.target.value)}
                      placeholder="e.g. Open in desktop for the best experience."
                      maxLength={400}
                    />
                  </Field>
                )}
              </Field>
            </div>
          </div>

          {/* Media */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="pf-cover">Cover image URL</Label>
              <div className="flex gap-2">
                <Input
                  id="pf-cover"
                  value={form.coverImageUrl}
                  onChange={(e) => set("coverImageUrl", e.target.value)}
                  placeholder="https://…/cover.jpg"
                  maxLength={2000}
                  inputMode="url"
                />
                <label
                  className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold transition-colors hover:bg-white/[0.05] ${
                    !r2Configured || uploading ? "pointer-events-none opacity-50" : ""
                  }`}
                  title={r2Configured ? "Upload an image to R2" : "Configure R2 to upload images"}
                >
                  {uploading === "cover" ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                  Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    disabled={!r2Configured || Boolean(uploading)}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload("image", "cover", f);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </Field>
            <Field>
              <Label htmlFor="pf-gallery">
                Gallery image URLs <span className="normal-case tracking-normal text-muted-foreground/70">(one per line, optional)</span>
              </Label>
              <Textarea
                id="pf-gallery"
                value={form.galleryText}
                onChange={(e) => set("galleryText", e.target.value)}
                placeholder={"https://…/preview-1.jpg\nhttps://…/preview-2.jpg"}
                className="min-h-[42px] font-mono text-xs"
              />
            </Field>
          </div>

          {/* FAQs */}
          <div>
            <div className="flex items-center justify-between">
              <Label>FAQs (optional)</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (form.faqs.length >= 10) {
                    toast.error("Maximum 10 FAQs.");
                    return;
                  }
                  set("faqs", [...form.faqs, { q: "", a: "" }]);
                }}
              >
                <Plus className="size-3.5" /> Add FAQ
              </Button>
            </div>
            {form.faqs.length === 0 ? (
              <p className="mt-1.5 text-xs text-muted-foreground">Answer common buying questions right on the product page.</p>
            ) : (
              <div className="mt-2 space-y-2">
                {form.faqs.map((faq, idx) => (
                  <div key={idx} className="flex items-start gap-2 rounded-xl border border-border bg-black/15 p-2.5">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Input
                        aria-label={`FAQ ${idx + 1} question`}
                        value={faq.q}
                        onChange={(e) => {
                          const next = [...form.faqs];
                          next[idx] = { ...next[idx]!, q: e.target.value };
                          set("faqs", next);
                        }}
                        placeholder="Question"
                        maxLength={160}
                      />
                      <Textarea
                        aria-label={`FAQ ${idx + 1} answer`}
                        value={faq.a}
                        onChange={(e) => {
                          const next = [...form.faqs];
                          next[idx] = { ...next[idx]!, a: e.target.value };
                          set("faqs", next);
                        }}
                        placeholder="Answer"
                        maxLength={1200}
                        className="min-h-[52px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => set("faqs", form.faqs.filter((_, i) => i !== idx))}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                      aria-label={`Remove FAQ ${idx + 1}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <SwitchRow
              label="Published"
              description="Visible in the store and available for checkout."
              checked={form.isPublished}
              onCheckedChange={(v) => set("isPublished", v)}
            />
            <SwitchRow
              label="Require email"
              description="Needed to send the receipt and download link."
              checked={form.requireEmail}
              onCheckedChange={(v) => set("requireEmail", v)}
            />
            <SwitchRow
              label="Ask for WhatsApp number"
              description="Shown as optional/required on checkout."
              checked={form.requireWhatsapp}
              onCheckedChange={(v) => set("requireWhatsapp", v)}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : editing ? <Pencil className="size-4" /> : <Plus className="size-4" />}
              {busy ? "Saving…" : editing ? "Save changes" : "Create product"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/*  Main StoreManager                                                         */
/* -------------------------------------------------------------------------- */

export function StoreManager({ products, orders: initialOrders, stats, upiConfigured, whatsappConfigured, r2Configured }: Props) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"products" | "orders">("products");
  const [orders, setOrders] = React.useState<AdminOrder[]>(initialOrders);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<AdminProduct | null>(null);
  const [busyProductId, setBusyProductId] = React.useState<string | null>(null);
  const [orderStatusFilter, setOrderStatusFilter] = React.useState<PaymentStatus | "all">("all");
  const [orderSearch, setOrderSearch] = React.useState("");
  const [orderBusyId, setOrderBusyId] = React.useState<string | null>(null);
  const [rejecting, setRejecting] = React.useState<AdminOrder | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [rejectBusy, setRejectBusy] = React.useState(false);

  // Keep local order list in sync when the server refreshes.
  React.useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  // Deep link from dashboard: /admin/store#orders
  React.useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#orders") setTab("orders");
  }, []);

  const switchTab = (next: "products" | "orders") => {
    setTab(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", next === "orders" ? "#orders" : window.location.pathname);
    }
  };

  const openCreate = () => {
    setEditingProduct(null);
    setDialogOpen(true);
  };
  const openEdit = (p: AdminProduct) => {
    setEditingProduct(p);
    setDialogOpen(true);
  };

  const togglePublish = async (p: AdminProduct) => {
    setBusyProductId(p.id);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(p.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished: !p.isPublished }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not update the product.");
        return;
      }
      toast.success(!p.isPublished ? "Product published." : "Product moved to drafts.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusyProductId(null);
    }
  };

  const removeProduct = async (p: AdminProduct) => {
    if (!window.confirm(`Delete “${p.title}”? This cannot be undone.`)) return;
    setBusyProductId(p.id);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(p.id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not delete the product.");
        return;
      }
      toast.success("Product deleted.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusyProductId(null);
    }
  };

  const approveOrder = async (order: AdminOrder) => {
    if (orderBusyId) return;
    if (!window.confirm(`Approve payment of ${formatInr(order.amountInr)} for ${order.orderCode}?\n\nOnly approve after confirming the UTR in your UPI app. The buyer will be emailed their download link.`)) {
      return;
    }
    setOrderBusyId(order.id);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; alreadyPaid?: boolean; emailSent?: boolean };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not approve the order.");
        return;
      }
      setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, paymentStatus: "paid", paidAt: new Date().toISOString() } : o)));
      toast.success(
        data.alreadyPaid
          ? "Order was already paid."
          : data.emailSent
            ? "Order approved — download unlocked and emailed to the buyer."
            : "Order approved — download unlocked. (Email not configured, share the link from the buyer's order page.)",
      );
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setOrderBusyId(null);
    }
  };

  const submitReject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!rejecting || rejectBusy) return;
    setRejectBusy(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(rejecting.id)}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject", reason: rejectReason.trim() || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not reject the order.");
        return;
      }
      setOrders((list) => list.map((o) => (o.id === rejecting.id ? { ...o, paymentStatus: "rejected" } : o)));
      toast.success("Order rejected and the buyer notified.");
      setRejecting(null);
      setRejectReason("");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setRejectBusy(false);
    }
  };

  const filteredOrders = React.useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== "all" && o.paymentStatus !== orderStatusFilter) return false;
      if (!q) return true;
      return [o.orderCode, o.buyerName, o.buyerEmail, o.utrReference ?? "", o.productTitle].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const statusCounts = React.useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    for (const o of orders) counts[o.paymentStatus] = (counts[o.paymentStatus] ?? 0) + 1;
    return counts;
  }, [orders]);

  const publishedCount = products.filter((p) => p.isPublished).length;
  const awaiting = stats.awaitingCount;

  const kpis = [
    { label: "Paid revenue", value: formatInr(stats.paidRevenue), hint: `${stats.paidCount} paid order${stats.paidCount === 1 ? "" : "s"}`, tone: "text-emerald-300" },
    { label: "Awaiting verification", value: String(awaiting), hint: awaiting > 0 ? `${formatInr(stats.awaitingAmount)} pending` : "Queue is clear", tone: awaiting > 0 ? "text-amber-300" : "text-foreground" },
    { label: "Total orders", value: String(stats.totalCount), hint: `${stats.rejectedCount} rejected`, tone: "text-foreground" },
    { label: "Products", value: `${publishedCount}/${products.length}`, hint: "published / total", tone: "text-foreground" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Store &amp; orders</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Sell your digital products</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Manage products, verify UPI reference numbers from your queue, and unlock downloads in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/store" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" /> View store
            </Link>
          </Button>
          <Button onClick={openCreate}>
            <Plus className="size-4" /> New product
          </Button>
        </div>
      </div>

      {/* Setup hint */}
      {!upiConfigured || !whatsappConfigured ? (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3.5 sm:flex-row sm:items-center">
          <p className="flex items-start gap-2.5 text-sm text-amber-100">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <span>
              {!upiConfigured && !whatsappConfigured
                ? "Checkout has no payment method yet. Add your UPI ID in Settings so buyers can pay via zero-fee UPI QR, or add a WhatsApp number for chat orders."
                : !upiConfigured
                  ? "UPI checkout is off because no UPI ID is set. Add one in Settings to accept zero-fee UPI payments with a QR code."
                  : "WhatsApp is not configured. Add a WhatsApp number in Settings to offer chat-based orders."}
            </span>
          </p>
          <Button asChild variant="outline" size="sm" className="shrink-0 border-amber-500/30 text-amber-100">
            <Link href="/admin/settings#checkout">Open Settings</Link>
          </Button>
        </div>
      ) : null}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label} className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{k.label}</p>
            <p className={`mt-1 text-2xl font-semibold tracking-tight ${k.tone}`}>{k.value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{k.hint}</p>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border bg-card p-1" role="tablist" aria-label="Store sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "products"}
            onClick={() => switchTab("products")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              tab === "products" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShoppingBag className="size-4" /> Products
            <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] ${tab === "products" ? "bg-black/20" : "bg-white/[0.06]"}`}>{products.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "orders"}
            onClick={() => switchTab("orders")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              tab === "orders" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <IndianRupee className="size-4" /> Orders &amp; UPI queue
            {awaiting > 0 ? (
              <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">{awaiting}</span>
            ) : null}
          </button>
        </div>
        {tab === "orders" ? (
          <Button variant="ghost" size="sm" onClick={() => router.refresh()} className="text-muted-foreground">
            <RefreshCw className="size-3.5" /> Refresh
          </Button>
        ) : null}
      </div>

      {/* ------------------------------- Products tab ------------------------------- */}
      {tab === "products" ? (
        products.length === 0 ? (
          <Card className="p-10 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-white/[0.04] text-primary">
              <ShoppingBag className="size-5" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">No products yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Add a free lead magnet to grow your list, or a paid product with UPI checkout. Delivery can be a file, an
              external link or private text.
            </p>
            <Button className="mt-5" onClick={openCreate}>
              <Plus className="size-4" /> Create your first product
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {products.map((p) => {
              const busy = busyProductId === p.id;
              return (
                <Card key={p.id} className={`flex flex-col overflow-hidden ${!p.isPublished ? "border-dashed" : ""}`}>
                  <div className="relative h-36 shrink-0 overflow-hidden border-b border-border bg-black/30">
                    {p.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.coverImageUrl} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="flex size-full items-center justify-center bg-[radial-gradient(120%_120%_at_10%_0%,rgba(240,68,68,0.22),transparent_60%),linear-gradient(160deg,#17171f,#0d0d12)]">
                        <Package className="size-8 text-white/25" />
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <Badge variant={p.isPublished ? "success" : "secondary"}>{p.isPublished ? "Published" : "Draft"}</Badge>
                      {p.isFree ? <Badge variant="info">Free</Badge> : null}
                    </div>
                    <div className="absolute right-3 top-3">
                      <Badge variant="outline" className="bg-black/50 backdrop-blur">
                        {CATEGORY_LABEL[p.category] ?? p.category}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-semibold leading-snug">{p.title}</h3>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">/store/{p.slug}</p>
                      </div>
                      <p className="shrink-0 text-right">
                        <span className="block text-base font-bold">{p.isFree ? "Free" : formatInr(p.priceInr)}</span>
                        {!p.isFree && p.comparePriceInr && p.comparePriceInr > p.priceInr ? (
                          <span className="block text-[11px] text-muted-foreground line-through">{formatInr(p.comparePriceInr)}</span>
                        ) : null}
                      </p>
                    </div>
                    <p className="cf-line-clamp-2 mt-2 text-xs leading-relaxed text-muted-foreground">
                      {p.shortDesc || "No description yet."}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <IndianRupee className="size-3" /> {p.salesCount} paid sale{p.salesCount === 1 ? "" : "s"}
                      </span>
                      <span>
                        Delivery:{" "}
                        {p.deliveryType === "r2_file" ? "R2 file" : p.deliveryType === "text_secret" ? "Private text" : "External URL"}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center gap-1.5 border-t border-border pt-3">
                      <Button size="sm" variant="outline" onClick={() => openEdit(p)} disabled={busy} className="flex-1">
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void togglePublish(p)}
                        disabled={busy}
                        title={p.isPublished ? "Unpublish" : "Publish"}
                        className="px-2.5"
                      >
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : p.isPublished ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        asChild
                        title="View in store"
                        className={!p.isPublished ? "pointer-events-none opacity-40" : ""}
                      >
                        <Link href={`/store/${p.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`View ${p.title} in store`}>
                          <ExternalLink className="size-3.5" />
                        </Link>
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        onClick={() => void removeProduct(p)}
                        disabled={busy}
                        className="text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                        aria-label={`Delete ${p.title}`}
                        title="Delete"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        /* ------------------------------- Orders tab ------------------------------- */
        <div className="space-y-4" id="orders">
          {/* Filters */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="cf-scroll flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { key: "all", label: "All" },
                  { key: "awaiting_verification", label: "Awaiting UTR" },
                  { key: "pending", label: "Pending" },
                  { key: "paid", label: "Paid" },
                  { key: "rejected", label: "Rejected" },
                ] as const
              ).map((f) => {
                const active = orderStatusFilter === f.key;
                const count = statusCounts[f.key] ?? 0;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setOrderStatusFilter(f.key)}
                    aria-pressed={active}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-primary bg-primary/12 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f.label}
                    <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search code, buyer, UTR…"
                aria-label="Search orders"
                className="pl-9"
              />
            </div>
          </div>

          {awaiting > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-sm text-amber-100">
              <QrCode className="mt-0.5 size-4 shrink-0 text-amber-300" />
              <p className="leading-relaxed">
                <strong className="font-semibold">{awaiting} order{awaiting === 1 ? "" : "s"} waiting for verification.</strong>{" "}
                Open your UPI app, match the 12-digit UTR against the received payment, then approve to unlock the
                download and email the buyer.
              </p>
            </div>
          ) : null}

          {filteredOrders.length === 0 ? (
            <Card className="p-10 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-white/[0.04] text-muted-foreground">
                <IndianRupee className="size-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold">{orders.length === 0 ? "No orders yet" : "No orders match this filter"}</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {orders.length === 0
                  ? "Share your store or bio page — free claims and paid UPI orders will show up here with their UTRs."
                  : "Try a different status filter or clear your search."}
              </p>
              {orders.length > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setOrderStatusFilter("all");
                    setOrderSearch("");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((o) => {
                const meta = PAYMENT_STATUS_META[o.paymentStatus];
                const busy = orderBusyId === o.id;
                const canVerify = o.paymentStatus === "awaiting_verification" || o.paymentStatus === "pending" || o.paymentStatus === "rejected";
                return (
                  <Card key={o.id} className={`p-4 ${o.paymentStatus === "awaiting_verification" ? "border-amber-500/30" : ""}`}>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      {/* Left: identity + product */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold tracking-wide">{o.orderCode}</span>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          <Badge variant="outline">{METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod}</Badge>
                          <span className="text-[11px] text-muted-foreground" title={new Date(o.createdAt).toLocaleString("en-IN")}>
                            {timeAgo(new Date(o.createdAt))}
                          </span>
                        </div>
                        <div className="mt-2.5 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {o.buyerName}{" "}
                              <span className="font-normal text-muted-foreground">· {o.buyerEmail}</span>
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {o.buyerPhone ? `${o.buyerPhone} · ` : ""}
                              <Link href={`/store/${o.productSlug}`} target="_blank" className="text-foreground/80 hover:text-primary hover:underline">
                                {o.productTitle}
                              </Link>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                            {o.utrReference ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-black/25 py-1 pl-2.5 pr-1 text-xs">
                                <span className="text-muted-foreground">UTR</span>
                                <span className="font-mono font-semibold tracking-wider">{o.utrReference}</span>
                                <CopyButton value={o.utrReference} label="Copy UTR" />
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {o.paymentStatus === "paid" ? "—" : "No UTR submitted yet"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: amount + actions */}
                      <div className="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-border pt-3 lg:flex-col lg:items-end lg:border-0 lg:pt-0">
                        <div className="text-left lg:text-right">
                          <p className="text-lg font-bold leading-none">{o.amountInr === 0 ? "Free" : formatInr(o.amountInr)}</p>
                          {o.paidAt ? (
                            <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-300 lg:justify-end">
                              <CheckCircle2 className="size-3" /> Paid {timeAgo(new Date(o.paidAt))}
                            </p>
                          ) : null}
                        </div>
                        {canVerify ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="success"
                              onClick={() => void approveOrder(o)}
                              disabled={busy || orderBusyId !== null}
                              className="bg-emerald-500/90 text-emerald-950 hover:bg-emerald-400"
                            >
                              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRejecting(o);
                                setRejectReason("");
                              }}
                              disabled={busy || orderBusyId !== null}
                              className="text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                            >
                              <XCircle className="size-3.5" /> Reject
                            </Button>
                          </div>
                        ) : o.paymentStatus === "paid" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
                            <CheckCircle2 className="size-3.5" /> Download unlocked
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Product create/edit dialog */}
      <ProductDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editingProduct}
        r2Configured={r2Configured}
        onSaved={() => {
          setEditingProduct(null);
          router.refresh();
        }}
      />

      {/* Reject order dialog */}
      <Dialog open={rejecting !== null} onOpenChange={(next) => (!rejectBusy && !next ? setRejecting(null) : undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject this payment?</DialogTitle>
            <DialogDescription>
              Order <span className="font-mono text-foreground">{rejecting?.orderCode}</span> will be marked as rejected
              and the buyer will be emailed. They can resubmit a corrected UTR from the order lookup page.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReject} className="space-y-4">
            <Field>
              <Label htmlFor="reject-reason">
                Reason for the buyer <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
              </Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. The UTR didn't match any UPI payment we received."
                maxLength={300}
                className="min-h-[72px]"
              />
              <FieldHint>Included in the rejection email so the buyer knows what to fix.</FieldHint>
            </Field>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setRejecting(null)} disabled={rejectBusy}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={rejectBusy}>
                {rejectBusy ? <Loader2 className="size-4 animate-spin" /> : <XCircle className="size-4" />}
                {rejectBusy ? "Rejecting…" : "Reject order"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
