/**
 * Zero-fee UPI helpers. Pure functions — safe to import on client and server.
 * UPI deep link spec: upi://pay?pa=<vpa>&pn=<payee>&am=<amount>&cu=INR&tn=<note>
 */

export const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const UPI_UTR_REGEX = /^\d{12}$/;
export const MAX_UPI_AMOUNT_INR = 1_000_000;

export type UpiParams = {
  payeeVpa: string;
  payeeName: string;
  amountInr: number | string;
  note?: string;
  currency?: string;
  transactionRef?: string;
};

export function isValidUpiId(vpa: string): boolean {
  return UPI_VPA_REGEX.test(vpa.trim());
}

export function isValidUtr(utr: string): boolean {
  return UPI_UTR_REGEX.test(utr.trim());
}

export function normalizeUtr(utr: string): string {
  return utr.replace(/\D/g, "").slice(0, 12);
}

/** Returns a two-decimal rupee string, e.g. 199 -> "199.00". */
export function formatUpiAmount(amountInr: number | string): string {
  const value = typeof amountInr === "string" ? Number(amountInr.replace(/,/g, "").trim()) : amountInr;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("UPI amount must be a positive number.");
  }
  if (value > MAX_UPI_AMOUNT_INR) {
    throw new Error(`UPI amount cannot exceed ₹${MAX_UPI_AMOUNT_INR.toLocaleString("en-IN")}.`);
  }
  return (Math.round(value * 100) / 100).toFixed(2);
}

const enc = (value: string) => encodeURIComponent(value);

export function buildUpiUri(params: UpiParams): string {
  const vpa = params.payeeVpa.trim();
  if (!isValidUpiId(vpa)) throw new Error("Enter a valid UPI ID, e.g. yourname@upi.");
  const payee = params.payeeName.trim();
  if (!payee) throw new Error("UPI payee name is required.");

  const amount = formatUpiAmount(params.amountInr);
  const currency = (params.currency ?? "INR").toUpperCase();
  const query = [
    `pa=${enc(vpa)}`,
    `pn=${enc(payee)}`,
    `am=${amount}`,
    `cu=${enc(currency)}`,
  ];
  if (params.transactionRef) query.push(`tr=${enc(params.transactionRef.slice(0, 35))}`);
  const note = params.note?.trim();
  if (note) query.push(`tn=${enc(note.slice(0, 50))}`);
  return `upi://pay?${query.join("&")}`;
}

/** Builds a product-specific order note that identifies the order in bank statements. */
export function buildUpiNote(orderCode: string, productTitle?: string): string {
  const code = orderCode.replace(/\s+/g, " ").trim().slice(0, 24);
  const title = (productTitle ?? "").replace(/\s+/g, " ").trim();
  if (!code) return title.slice(0, 50);
  if (!title) return `Order ${code}`.slice(0, 50);
  // Always keep the order code intact so payments can be reconciled from bank statements.
  const suffix = ` ${code}`;
  const maxTitle = 50 - suffix.length;
  if (maxTitle < 4) return `Order ${code}`.slice(0, 50);
  const clipped =
    title.length > maxTitle ? `${title.slice(0, Math.max(0, maxTitle - 1)).trimEnd()}…` : title;
  return `${clipped}${suffix}`;
}

export function normalizeWhatsappNumber(input: string): string {
  return input.replace(/[^\d]/g, "");
}

/** Official click-to-chat link. Works without WhatsApp Business API. */
export function buildWhatsappUrl(number: string, message: string): string {
  const digits = normalizeWhatsappNumber(number);
  if (digits.length < 10) throw new Error("WhatsApp number is not configured.");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildProductInquiryMessage(input: {
  productTitle: string;
  priceInr: number;
  orderCode: string;
}): string {
  const price = input.priceInr > 0 ? ` — ₹${input.priceInr.toLocaleString("en-IN")}` : " (Free)";
  return `Hi! I'm interested in "${input.productTitle}"${price}.\nOrder code: ${input.orderCode}\nPlease share the next steps.`;
}
