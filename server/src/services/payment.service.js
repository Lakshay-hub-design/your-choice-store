import Razorpay from "razorpay";
import ApiError from "../utils/ApiError.js";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

/**
 * Create a Razorpay order.
 *
 * IMPORTANT:
 * amount is received in INR,
 * Razorpay expects paise.
 */
const createRazorpayOrder = async ({ orderId, amount }) => {
  if (!orderId) {
    throw new ApiError(400, "Order ID is required.");
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ApiError(400, "Invalid payment amount.");
  }

  try {
    const razorpayOrder = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",

      receipt: orderId.toString(),

      notes: {
        orderId: orderId.toString(),
      },
    });

    return razorpayOrder;
  } catch (error) {
    console.error("Razorpay order creation failed:", error);

    throw new ApiError(502, "Unable to initialize online payment.");
  }
};

/**
 * Fetch a Razorpay order.
 */
const getRazorpayOrder = async (razorpayOrderId) => {
  try {
    return await razorpay.orders.fetch(razorpayOrderId);
  } catch (error) {
    console.error("Razorpay order fetch failed:", error);

    throw new ApiError(502, "Unable to verify payment order.");
  }
};

/**
 * Fetch a Razorpay payment.
 */
const getRazorpayPayment = async (paymentId) => {
  try {
    return await razorpay.payments.fetch(paymentId);
  } catch (error) {
    console.error("Razorpay payment fetch failed:", error);

    throw new ApiError(502, "Unable to verify payment.");
  }
};

const createRazorpayRefund = async ({ paymentId, amount, idempotencyKey, receipt, notes = {} }) => {
  if (!paymentId) {
    throw new ApiError(400, "Razorpay payment ID is required.");
  }

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new ApiError(400, "Refund amount must be a positive integer in paise.");
  }

  if (!idempotencyKey || idempotencyKey.length < 10) {
    throw new ApiError(400, "A valid refund idempotency key is required.");
  }

  if (!receipt) {
    throw new ApiError(400, "Refund receipt is required.");
  }

  try {
    const credentials = Buffer.from(
      `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
    ).toString("base64");

    const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
        "X-Refund-Idempotency": idempotencyKey,
      },
      body: JSON.stringify({
        amount,
        speed: "normal",
        receipt,
        notes,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Razorpay refund request failed:", {
        status: response.status,
        error: data?.error?.description || data?.error?.reason,
      });

      throw new ApiError(
        response.status >= 500 ? 502 : 400,
        data?.error?.description || "Unable to initiate Razorpay refund."
      );
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    console.error("Razorpay refund network error:", error.message);

    // Do not automatically retry with a new idempotency key.
    throw new ApiError(502, "Unable to confirm Razorpay refund request.");
  }
};

export { createRazorpayOrder, getRazorpayOrder, getRazorpayPayment, createRazorpayRefund };
