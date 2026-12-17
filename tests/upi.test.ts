import { describe, expect, it } from "vitest";
import {
  buildProductInquiryMessage,
  buildUpiNote,
  buildUpiUri,
  buildWhatsappUrl,
  formatUpiAmount,
  isValidUpiId,
  isValidUtr,
  normalizeUtr,
} from "@/lib/upi";

describe("UPI URI builder", () => {
  const base = {
    payeeVpa: "aarav@okhdfcbank",
    payeeName: "Aarav Mehta",
    amountInr: 499,
    note: "Order CF-AB12CD",
    transactionRef: "CF-AB12CD",
  };

  it("builds a zero-fee UPI deep link with encoded params", () => {
    expect(buildUpiUri(base)).toBe(
      "upi://pay?pa=aarav%40okhdfcbank&pn=Aarav%20Mehta&am=499.00&cu=INR&tr=CF-AB12CD&tn=Order%20CF-AB12CD",
    );
  });

  it("formats amounts to two decimals and rounds sub-paise fractions", () => {
    expect(buildUpiUri({ ...base, amountInr: 1499.5, note: undefined, transactionRef: undefined })).toBe(
      "upi://pay?pa=aarav%40okhdfcbank&pn=Aarav%20Mehta&am=1499.50&cu=INR",
    );
    expect(formatUpiAmount("1,299")).toBe("1299.00");
    expect(formatUpiAmount(99.999)).toBe("100.00");
  });

  it("trims long notes and refs to UPI limits", () => {
    const uri = buildUpiUri({
      ...base,
      note: "x".repeat(120),
      transactionRef: "r".repeat(80),
    });
    expect(uri).toContain(`tr=${"r".repeat(35)}`);
    expect(uri).toContain(`tn=${"x".repeat(50)}`);
    expect(uri).not.toContain("r".repeat(36));
  });

  it("supports a custom currency code", () => {
    const uri = buildUpiUri({ ...base, currency: "inr", note: undefined, transactionRef: undefined });
    expect(uri).toContain("cu=INR");
  });

  it("rejects invalid VPA, empty payee name, non-positive or excessive amounts", () => {
    expect(() => buildUpiUri({ ...base, payeeVpa: "not-a-vpa" })).toThrow(/valid UPI ID/);
    expect(() => buildUpiUri({ ...base, payeeName: "   " })).toThrow(/payee name/i);
    expect(() => buildUpiUri({ ...base, amountInr: 0 })).toThrow(/positive/);
    expect(() => buildUpiUri({ ...base, amountInr: -10 })).toThrow(/positive/);
    expect(() => buildUpiUri({ ...base, amountInr: 1_000_001 })).toThrow(/cannot exceed/);
  });
});

describe("UPI VPA / UTR helpers", () => {
  it("validates UPI IDs", () => {
    expect(isValidUpiId("aarav@okhdfcbank")).toBe(true);
    expect(isValidUpiId("  aarav.1@ybl  ")).toBe(true);
    expect(isValidUpiId("aarav@")).toBe(false);
    expect(isValidUpiId("a@b")).toBe(false);
    expect(isValidUpiId("aarav@123")).toBe(false);
  });

  it("validates and normalizes 12-digit UTR numbers", () => {
    expect(isValidUtr("123456789012")).toBe(true);
    expect(isValidUtr("12345678901")).toBe(false);
    expect(isValidUtr("12345678901a")).toBe(false);
    expect(normalizeUtr(" 1234 5678 9012 ")).toBe("123456789012");
    expect(normalizeUtr("123456789012999")).toBe("123456789012");
  });

  it("keeps order notes within the 50 character UPI limit", () => {
    const note = buildUpiNote("CF-AB12CD", "Instagram Automation Playbook — Deluxe Edition");
    expect(note.length).toBeLessThanOrEqual(50);
    expect(note).toContain("CF-AB12CD");
  });
});

describe("WhatsApp inquiry helpers", () => {
  it("builds click-to-chat URLs with country code and encoded text", () => {
    expect(buildWhatsappUrl("+91 98765 43210", "Hi! I want the guide")).toBe(
      "https://wa.me/919876543210?text=Hi!%20I%20want%20the%20guide",
    );
  });

  it("rejects numbers that are too short", () => {
    expect(() => buildWhatsappUrl("12345", "hi")).toThrow(/WhatsApp number/);
  });

  it("builds a product inquiry message with order code", () => {
    const message = buildProductInquiryMessage({
      productTitle: "Notion Creator OS",
      priceInr: 299,
      orderCode: "CF-XY99ZZ",
    });
    expect(message).toContain("Notion Creator OS");
    expect(message).toContain("₹299");
    expect(message).toContain("CF-XY99ZZ");
  });
});
