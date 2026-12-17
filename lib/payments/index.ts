export * from "@/lib/payments/razorpay";
export * from "@/lib/payments/cashfree";

/** High-level payment capability flags shown on the admin payments settings page. */
export function getPaymentAdapterStatus(): {
  upiManual: true;
  whatsappInquiry: true;
  razorpay: boolean;
  cashfree: boolean;
} {
  const razorpay = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() &&
      process.env.RAZORPAY_KEY_SECRET?.trim() &&
      process.env.RAZORPAY_WEBHOOK_SECRET?.trim(),
  );
  const cashfree = Boolean(
    process.env.CASHFREE_APP_ID?.trim() &&
      process.env.CASHFREE_SECRET_KEY?.trim() &&
      process.env.CASHFREE_WEBHOOK_SECRET?.trim(),
  );
  return { upiManual: true, whatsappInquiry: true, razorpay, cashfree };
}
