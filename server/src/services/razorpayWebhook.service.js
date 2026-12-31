import Order from "../models/Order.js";
import ApiError from "../utils/ApiError.js";
import orderService from "../services/order.service.js";

const processRazorpayWebhook = async ({ event }) => {
  const eventName = event?.event;

  // PAYMENT CAPTURED
  if (eventName === "payment.captured") {
    const payment = event.payload?.payment?.entity;

    if (!payment?.order_id || !payment?.id) {
      throw new ApiError(400, "Payment data missing from webhook.");
    }

    const order = await Order.findOne({
      paymentMethod: "ONLINE",
      "payment.provider": "RAZORPAY",
      "payment.providerOrderId": payment.order_id,
    });

    if (!order) {
      throw new ApiError(404, "Local order not found.");
    }

    // finalizeOnlinePayment must handle late captures on cancelled orders.
    return orderService.finalizeOnlinePayment({
      orderId: order._id,
      razorpayPayment: payment,
    });
  }

  // REFUND EVENTS
  const refundEvents = ["refund.created", "refund.processed", "refund.failed"];

  if (refundEvents.includes(eventName)) {
    const refund = event.payload?.refund?.entity;

    if (!refund?.id || !refund?.payment_id) {
      throw new ApiError(400, "Refund data missing from webhook.");
    }

    const order = await Order.findOne({
      paymentMethod: "ONLINE",
      "payment.provider": "RAZORPAY",
      "payment.paymentId": refund.payment_id,
    });

    if (!order) {
      throw new ApiError(404, "Order for refund not found.");
    }

    const currentRefundId = order.refund?.providerRefundId;

    // Do not allow a different refund to overwrite this refund record.
    if (currentRefundId && currentRefundId !== refund.id) {
      return { processed: false, ignored: true };
    }

    let nextStatus;

    if (eventName === "refund.created") {
      nextStatus = "PENDING";
    } else if (eventName === "refund.processed") {
      nextStatus = "SUCCEEDED";
    } else {
      nextStatus = "FAILED";
    }

    const update = {
      "refund.providerRefundId": refund.id,
      "refund.amount": refund.amount,
      "refund.status": nextStatus,
    };

    if (nextStatus === "SUCCEEDED") {
      update["refund.completedAt"] = new Date();
      update["refund.failureReason"] = "";
      update.paymentStatus = "REFUNDED";
    }

    if (nextStatus === "FAILED") {
      update["refund.failureReason"] =
        refund.error_description || refund.error_reason || "Razorpay refund failed.";
    }

    // Terminal states must never be overwritten by delayed events.
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        "refund.status": {
          $nin: ["SUCCEEDED", "FAILED"],
        },
        $or: [
          { "refund.providerRefundId": refund.id },
          { "refund.providerRefundId": "" },
          { "refund.providerRefundId": null },
        ],
      },
      { $set: update },
      { new: true }
    );

    return {
      processed: Boolean(updatedOrder),
      ignored: !updatedOrder,
      event: eventName,
      orderId: order._id,
    };
  }

  return {
    processed: false,
    ignored: true,
  };
};

export default processRazorpayWebhook;
