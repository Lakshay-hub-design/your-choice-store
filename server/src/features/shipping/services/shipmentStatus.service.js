import { ORDER_STATUS, SHIPMENT_STATUS } from "../../../models/Order.js";
import { updateOrderStatus } from "../../../services/order.service.js";

const updateOrderStatusFromShipment = async ({ order, shipmentStatus, changedAt = new Date() }) => {
  const terminalOrderStatuses = [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED, ORDER_STATUS.RTO];

  if (terminalOrderStatuses.includes(order.orderStatus)) {
    return false;
  }

  // Pickup scheduled: move the order into processing.
  if (shipmentStatus === SHIPMENT_STATUS.PICKUP_SCHEDULED) {
    if ([ORDER_STATUS.PLACED, ORDER_STATUS.CONFIRMED].includes(order.orderStatus)) {
      await updateOrderStatus({
        order,
        status: ORDER_STATUS.PROCESSING,
        changedAt,
      });
    }

    return;
  }

  // Pickup cancelled: the order itself is not cancelled.
  // Keep the order in PROCESSING so pickup can be rescheduled.
  if (shipmentStatus === SHIPMENT_STATUS.PICKUP_CANCELLED) {
    return;
  }

  if (shipmentStatus === SHIPMENT_STATUS.PICKED_UP || shipmentStatus === SHIPMENT_STATUS.SHIPPED) {
    await updateOrderStatus({
      order,
      status: ORDER_STATUS.SHIPPED,
      changedAt,
    });

    return;
  }

  if (shipmentStatus === SHIPMENT_STATUS.IN_TRANSIT) {
    return;
  }

  if (shipmentStatus === SHIPMENT_STATUS.OUT_FOR_DELIVERY) {
    await updateOrderStatus({
      order,
      status: ORDER_STATUS.OUT_FOR_DELIVERY,
      changedAt,
    });

    return;
  }

  if (shipmentStatus === SHIPMENT_STATUS.DELIVERED) {
    const statusChanged = await updateOrderStatus({
      order,
      status: ORDER_STATUS.DELIVERED,
      changedAt,
    });

    return statusChanged;
  }

  if (shipmentStatus === SHIPMENT_STATUS.RTO) {
    await updateOrderStatus({
      order,
      status: ORDER_STATUS.RTO,
      changedAt,
    });
  }
};

export { updateOrderStatusFromShipment };
