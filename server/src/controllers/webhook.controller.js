import asyncHandler from "../utils/asyncHandler.js";

import Order, { SHIPMENT_STATUS, SHIPMENT_PROVIDER } from "../models/Order.js";

import verifyNimbusPostWebhookSignature from "../utils/verifyNimbusPostWebhookSignature.js";

import shippingService from "../features/shipping/services/shipping.service.js";

import { updateOrderStatusFromShipment } from "../features/shipping/services/shipmentStatus.service.js";

import { sendCustomerOrderDeliveredNotification } from "../features/notifications/services/customerNotification.service.js";

// Parse NimbusPost dates safely.
const parseNimbusDate = (value) => {
  if (!value) return null;

  const normalized = String(value).trim();

  const isoValue = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(normalized)
    ? normalized.replace(" ", "T") + "Z"
    : normalized;

  const date = new Date(isoValue);

  return Number.isNaN(date.getTime()) ? null : date;
};

// Convert NimbusPost status into our internal shipment status.

const getWebhookShipmentStatus = (status = "", message = "") => {
  const normalized = String(status).toLowerCase().replace(/[_-]/g, " ").replace(/\s+/g, " ").trim();

  const normalizedMessage = String(message).toLowerCase();

  // Pickup cancellation is different from shipment cancellation.
  if (
    normalized === "pickup failed" ||
    normalized === "pickup exception" ||
    normalized === "pickup cancelled" ||
    normalized === "pickup canceled" ||
    ((normalized === "cancelled" || normalized === "canceled") &&
      normalizedMessage.includes("pickup"))
  ) {
    return SHIPMENT_STATUS.PICKUP_CANCELLED;
  }

  if (normalized === "cancelled" || normalized === "canceled") {
    return SHIPMENT_STATUS.CANCELLED;
  }

  if (normalized === "pickup completed" || normalized === "picked") {
    return SHIPMENT_STATUS.PICKED_UP;
  }

  if (normalized === "pickup pending" || normalized === "pending pickup") {
    return SHIPMENT_STATUS.PICKUP_SCHEDULED;
  }

  if (normalized.startsWith("rto ") || normalized === "rto") {
    return SHIPMENT_STATUS.RTO;
  }

  if (normalized === "rad" || normalized === "in transit") {
    return SHIPMENT_STATUS.IN_TRANSIT;
  }

  return shippingService.mapNimbusPostStatus(normalized);
};

// Find order using NimbusPost order ID or AWB.
const findOrderForWebhook = async (payload) => {
  const conditions = [];

  if (payload.awb_number) {
    conditions.push(
      { "shipment.nimbuspostAwb": payload.awb_number },
      { "shipment.awbCode": payload.awb_number }
    );
  }

  if (payload.order_id) {
    conditions.push({
      "shipment.nimbuspostOrderId": String(payload.order_id),
    });
  }

  if (!conditions.length) return null;

  return Order.findOne({
    "shipment.provider": SHIPMENT_PROVIDER.NIMBUSPOST,
    $or: conditions,
  });
};

const isHistoricalAwb = (shipment, awb) => {
  if (!awb) return false;

  return (shipment.bookingHistory || []).some((booking) => booking.awbCode === String(awb));
};

// Get the latest timestamp already present in tracking history.
const getLatestTrackingTimestamp = (trackingEvents = []) => {
  let latestTimestamp = null;

  for (const event of trackingEvents) {
    if (!event.timestamp) continue;

    const timestamp = new Date(event.timestamp);

    if (Number.isNaN(timestamp.getTime())) continue;

    if (!latestTimestamp || timestamp > latestTimestamp) {
      latestTimestamp = timestamp;
    }
  }

  return latestTimestamp;
};

const nimbuspostWebhook = asyncHandler(async (req, res) => {
  const rawBody = req.body;
  const signature = req.headers["x-nimbus-signature"];

  // 1. Verify original raw request body.
  const signatureValid = verifyNimbusPostWebhookSignature({
    rawBody,
    signature,
  });

  if (!signatureValid) {
    return res.status(401).json({
      success: false,
      message: "Invalid NimbusPost webhook signature.",
    });
  }

  // 2. Parse payload after signature verification.
  let payload;

  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid webhook JSON.",
    });
  }

  const rawEventName = String(req.headers["x-nimbus-event"] || "").toLowerCase();

  const eventAliases = {
    "order.update": "order.updated",
    "tracking.update": "tracking.updated",
  };

  const eventName = eventAliases[rawEventName] || rawEventName;

  const deliveryId = req.headers["x-nimbus-delivery"];

  const supportedEvents = ["order.created", "order.updated", "tracking.updated"];

  if (!supportedEvents.includes(eventName)) {
    return res.status(200).json({
      success: true,
      ignored: true,
    });
  }

  // Delivery ID is useful for debugging.
  // We are not storing it because this implementation
  // intentionally avoids a separate webhook collection.
  if (deliveryId) {
    console.log("NimbusPost webhook received:", {
      eventName,
      deliveryId,
    });
  }

  // order.created does not change our shipment lifecycle.
  if (eventName === "order.created") {
    return res.status(200).json({
      success: true,
      received: true,
    });
  }

  // 3. Find matching store order.
  const order = await findOrderForWebhook(payload);

  if (!order) {
    console.warn("NimbusPost webhook: matching order not found", {
      eventName,
      awb: payload.awb_number,
      orderId: payload.order_id,
    });

    return res.status(200).json({
      success: true,
      received: true,
      orderFound: false,
    });
  }

  const shipment = order.shipment;

  const incomingAwb = String(payload.awb_number || "").trim();
  const currentAwb = String(shipment.awbCode || shipment.nimbuspostAwb || "").trim();

  const incomingStatus = getWebhookShipmentStatus(payload.status, payload.message);

  const changedAt = parseNimbusDate(payload.event_time) || new Date();

  shipment.trackingEvents = shipment.trackingEvents || [];

  // Keep NimbusPost order ID.
  if (payload.order_id && !shipment.nimbuspostOrderId) {
    shipment.nimbuspostOrderId = String(payload.order_id);
  }

  // Check whether this webhook belongs to an old booking.
  const isOldAwb = incomingAwb && isHistoricalAwb(shipment, incomingAwb);

  // If current shipment is cancelled, ignore delayed tracking events.
  // Cancellation itself is handled below.
  const isCancelledShipment = shipment.currentStatus === SHIPMENT_STATUS.CANCELLED;

  // If a new AWB is already active, ignore events for another AWB.
  const isDifferentAwb = incomingAwb && currentAwb && incomingAwb !== currentAwb;

  // Only accept cancellation from order.updated.
  // Tracking updates must not cancel or revive a shipment.
  const isCancellationEvent =
    eventName === "order.updated" && incomingStatus === SHIPMENT_STATUS.CANCELLED;

  // Prevent delayed tracking events from modifying the current shipment.
  const ignoreForCurrentShipment =
    !isCancellationEvent && (isOldAwb || isDifferentAwb || isCancelledShipment);

  let shouldNotifyCustomerDelivered = false;

  if (!ignoreForCurrentShipment) {
    // Update AWB only for the current valid shipment.
    if (incomingAwb) {
      shipment.nimbuspostAwb = incomingAwb;
      shipment.awbCode = incomingAwb;
    }

    if (payload.courier_name) {
      shipment.courierName = payload.courier_name;
      shipment.selectedCourierName = payload.courier_name;
    }

    if (payload.courier_id) {
      shipment.selectedCourierId = String(payload.courier_id);
    }

    if (payload.edd) {
      const edd = parseNimbusDate(payload.edd);

      if (edd) {
        shipment.estimatedDeliveryAt = edd;
      }
    }

    let statusToApply = incomingStatus;

    if (!statusToApply && incomingAwb && eventName === "order.updated") {
      statusToApply = SHIPMENT_STATUS.AWB_ASSIGNED;
    }

    if (statusToApply === SHIPMENT_STATUS.CANCELLED) {
      // Do not let a cancellation for an old AWB
      // cancel a newer active shipment.
      if (isDifferentAwb || isOldAwb) {
        console.log("Ignoring cancellation for historical/different AWB:", {
          orderNumber: order.orderNumber,
          incomingAwb,
          currentAwb,
        });
      } else {
        const oldAwb = String(shipment.awbCode || shipment.nimbuspostAwb || "").trim();

        shipment.bookingHistory = shipment.bookingHistory || [];

        // Preserve the old booking only once.
        if (
          oldAwb &&
          !shipment.bookingHistory.some((booking) => String(booking.awbCode) === oldAwb)
        ) {
          shipment.bookingHistory.push({
            awbCode: oldAwb,
            courierName: shipment.selectedCourierName || shipment.courierName || "",
            courierId: String(shipment.selectedCourierId || ""),
            providerCost: shipment.providerCost ?? null,
            status: "CANCELLED",
            cancelledAt: changedAt,
          });
        }

        // Clear active shipment details.
        shipment.awbCode = "";
        shipment.nimbuspostAwb = "";
        shipment.selectedCourierId = "";
        shipment.selectedCourierName = "";
        shipment.courierName = "";
        shipment.providerCost = null;

        shipment.trackingUrl = "";
        shipment.labelUrl = "";
        shipment.pickupScheduledAt = null;
        shipment.pickupTokenNumber = "";
        shipment.lastTrackedAt = null;
        shipment.estimatedDeliveryAt = null;

        // Keep NimbusPost order ID for future rebooking.
        shipment.currentStatus = SHIPMENT_STATUS.CANCELLED;
        shipment.selectionStatus = "PICKUP_CANCELLED";
        shipment.failureReason = "NimbusPost shipment cancelled.";
      }
    } else if (statusToApply) {
      const canUpdate = shippingService.shouldUpdateShipmentStatus(
        shipment.currentStatus,
        statusToApply
      );

      if (canUpdate) {
        shipment.currentStatus = statusToApply;

        if (statusToApply === SHIPMENT_STATUS.AWB_ASSIGNED && incomingAwb) {
          shipment.selectionStatus = "BOOKED";
        }

        const orderStatusChanged = await updateOrderStatusFromShipment({
          order,
          shipmentStatus: statusToApply,
          changedAt,
        });

        if (statusToApply === SHIPMENT_STATUS.DELIVERED && orderStatusChanged) {
          shouldNotifyCustomerDelivered = true;
        }

        if (statusToApply === SHIPMENT_STATUS.PICKUP_CANCELLED) {
          shipment.selectionStatus = "PICKUP_CANCELLED";
        }
      }
    }
  }

  // Always preserve tracking history, even for ignored old events.
  if (payload.status || payload.message) {
    shippingService.addTrackingEvent(order, {
      status: payload.status || incomingStatus || "unknown",
      description: payload.message || payload.status || "NimbusPost shipment update.",
      location: payload.location || "",
      timestamp: changedAt,
    });
  }

  if (!ignoreForCurrentShipment) {
    const latestTimestamp = getLatestTrackingTimestamp(shipment.trackingEvents);

    if (!latestTimestamp || changedAt >= latestTimestamp) {
      shipment.lastTrackedAt = changedAt;
    }
  }

  await order.save();

  if (shouldNotifyCustomerDelivered) {
    sendCustomerOrderDeliveredNotification(order).catch((error) => {
      console.error("Customer delivery notification failed:", error);
    });
  }

  console.log("NimbusPost webhook processing result:", {
    orderNumber: order.orderNumber,
    eventName,
    incomingStatus,
    previousShipmentStatus: shipment.currentStatus,
    selectionStatus: shipment.selectionStatus,
    orderStatus: order.orderStatus,
    incomingAwb,
    currentAwb,
    isCancellationEvent,
    isOldAwb,
    isDifferentAwb,
    bookingHistoryCount: shipment.bookingHistory?.length || 0,
  });

  return res.status(200).json({
    success: true,
    received: true,
    event: eventName,
    orderNumber: order.orderNumber,
    shipmentStatus: shipment.currentStatus,
  });
});

export { nimbuspostWebhook };
