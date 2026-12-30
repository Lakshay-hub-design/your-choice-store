"use client";

import { useState } from "react";

import { CheckCircle2, Loader2, Truck, XCircle } from "lucide-react";

import { toast } from "sonner";

import {
  cancelAdminOrder,
  updateAdminOrderStatus,
  getShippingOptions,
  selectShippingProvider,
  bookSelectedShipping,
} from "@/features/admin/orders/services/adminOrderService";

import AdminCancelOrderModal from "./AdminCancelOrderModal";
import CourierSelectionModal from "./CourierSelectionModal";
import BookShipmentModal from "./BookShipmentModal";

const NEXT_STATUS = {
  PLACED: "CONFIRMED",
};

const LABELS = {
  CONFIRMED: "Confirm Order",
};

const ACTIVE_SHIPMENT_STATUSES = [
  "PICKUP_SCHEDULED",
  "PICKED_UP",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "RTO",
];

export default function AdminOrderStatus({ order, onUpdated }) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);

  // Courier selection
  const [showCourierModal, setShowCourierModal] = useState(false);
  const [shippingOptions, setShippingOptions] = useState(null);
  const [isLoadingCouriers, setIsLoadingCouriers] = useState(false);
  const [courierFetchError, setCourierFetchError] = useState("");
  const [courierAssignError, setCourierAssignError] = useState("");
  const [selectedCourier, setSelectedCourier] = useState(null);
  const [isAssigningCourier, setIsAssigningCourier] = useState(false);

  // Pickup scheduling
  const [showPickupModal, setShowPickupModal] = useState(false);
  const [isSchedulingPickup, setIsSchedulingPickup] = useState(false);
  const [pickupError, setPickupError] = useState("");

  const shipment = order.shipment || {};
  const shipmentStatus = shipment.currentStatus || "";
  const selectionStatus = shipment.selectionStatus || "";
  const provider = shipment.provider || "";

  const nextStatus = NEXT_STATUS[order.orderStatus];

  const canCancel = ["PLACED", "CONFIRMED", "PROCESSING"].includes(order.orderStatus);

  // Distinguish full shipment cancellation from pickup-only cancellation.
  const isShipmentCancelled = shipmentStatus === "CANCELLED";

  const isPickupCancelled =
    shipmentStatus === "PICKUP_CANCELLED" || selectionStatus === "PICKUP_CANCELLED";

  // A cancelled shipment is no longer active, even if an old BOOKED
  // selection status remains in the database.
  const isActiveShipment =
    !isShipmentCancelled &&
    !isPickupCancelled &&
    (ACTIVE_SHIPMENT_STATUSES.includes(shipmentStatus) || selectionStatus === "BOOKED");

  const isBookingInProgress = selectionStatus === "BOOKING_IN_PROGRESS";

  const isPorterSelected = provider === "PORTER" && selectionStatus === "MANUAL_BOOKING_REQUIRED";

  const canManageShipment =
    ["CONFIRMED", "PROCESSING"].includes(order.orderStatus) ||
    (order.orderStatus === "SHIPPED" && (isShipmentCancelled || isPickupCancelled));

  const canSchedulePickup =
    canManageShipment &&
    !isActiveShipment &&
    !isBookingInProgress &&
    !isPorterSelected &&
    (!provider || provider === "NIMBUSPOST" || isPickupCancelled);

  const showPickupScheduled = isActiveShipment;

  // --------------------------------------------------------------------------
  // Order Status
  // --------------------------------------------------------------------------

  const handleUpdate = async () => {
    if (!nextStatus) return;

    try {
      setIsUpdating(true);

      const updatedOrder = await updateAdminOrderStatus(order._id, nextStatus);

      onUpdated(updatedOrder);

      toast.success(`Order marked as ${formatStatus(nextStatus)}`);
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to update order status.");
    } finally {
      setIsUpdating(false);
    }
  };

  // --------------------------------------------------------------------------
  // Open Courier Selection
  // --------------------------------------------------------------------------

  const handleOpenSchedulePickup = async () => {
    setShowCourierModal(true);
    setIsLoadingCouriers(true);

    setCourierFetchError("");
    setCourierAssignError("");

    setShippingOptions(null);
    setSelectedCourier(null);

    try {
      const data = await getShippingOptions(order._id);
      setShippingOptions(data);
    } catch (error) {
      setCourierFetchError(error.response?.data?.message || "Unable to load shipping options.");
    } finally {
      setIsLoadingCouriers(false);
    }
  };

  const handleCloseCourierModal = () => {
    if (isAssigningCourier) return;

    setShowCourierModal(false);
    setSelectedCourier(null);
    setCourierFetchError("");
    setCourierAssignError("");
  };

  // --------------------------------------------------------------------------
  // Assign Courier
  // --------------------------------------------------------------------------

  const handleAssignCourier = async () => {
    if (!selectedCourier) return;

    try {
      setIsAssigningCourier(true);
      setCourierAssignError("");

      await selectShippingProvider(order._id, selectedCourier.provider, selectedCourier.courierId);

      setShowCourierModal(false);

      if (selectedCourier.provider === "PORTER") {
        setSelectedCourier(null);

        toast.success("Porter selected. Complete the booking in the Porter app.");

        await onUpdated();
        return;
      }

      setPickupError("");
      setShowPickupModal(true);
    } catch (error) {
      setCourierAssignError(error.response?.data?.message || "Unable to select shipping provider.");
    } finally {
      setIsAssigningCourier(false);
    }
  };

  // --------------------------------------------------------------------------
  // Schedule / Reschedule Pickup
  // --------------------------------------------------------------------------

  const handleSchedulePickup = async () => {
    if (!selectedCourier || selectedCourier.provider !== "NIMBUSPOST") {
      setPickupError("Please select a NimbusPost courier again.");
      return;
    }

    try {
      setIsSchedulingPickup(true);
      setPickupError("");

      const data = await bookSelectedShipping(
        order._id,
        selectedCourier.provider,
        selectedCourier.courierId
      );

      if (data?.order) {
        onUpdated(data.order);
      } else {
        await onUpdated();
      }

      setShowPickupModal(false);
      setSelectedCourier(null);

      toast.success(
        isShipmentCancelled
          ? "NimbusPost shipment rebooked successfully."
          : isPickupCancelled
            ? "NimbusPost pickup rescheduled successfully."
            : "NimbusPost shipment booked successfully."
      );
    } catch (error) {
      setPickupError(
        error.response?.data?.message ||
          "Unable to book shipment. Please check the shipment status before retrying."
      );
    } finally {
      setIsSchedulingPickup(false);
    }
  };

  // --------------------------------------------------------------------------
  // Cancel Order
  // --------------------------------------------------------------------------

  const handleCancel = async (reason) => {
    try {
      setIsCancelling(true);

      const updatedOrder = await cancelAdminOrder(order._id, reason);

      onUpdated(updatedOrder);
      setShowCancelModal(false);

      toast.success("Order cancelled successfully");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to cancel order.");
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="font-semibold text-[#242424]">Order Status</h2>

        {/* Current Order Status */}
        <div className="mt-4">
          <p className="mb-1.5 text-xs text-[#9CA3AF]">Current Status</p>

          <OrderStatusBadge status={order.orderStatus} />
        </div>

        {/* Confirm Order */}
        {nextStatus && (
          <div className="mt-5 border-t border-[#F0F0F0] pt-5">
            <p className="text-xs text-[#6B7280]">Next step</p>

            <p className="mt-1 text-sm font-semibold text-[#242424]">{formatStatus(nextStatus)}</p>

            <button
              type="button"
              disabled={isUpdating || isCancelling}
              onClick={handleUpdate}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A5F] px-4 text-sm font-semibold text-white transition hover:bg-[#f1494e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isUpdating ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Updating...
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  {LABELS[nextStatus]}
                </>
              )}
            </button>
          </div>
        )}

        {/* Schedule / Reschedule Pickup */}
        {canSchedulePickup && (
          <div className="mt-5 border-t border-[#F0F0F0] pt-5">
            <p className="text-xs text-[#6B7280]">Next step</p>

            <p className="mt-1 text-sm font-semibold text-[#242424]">
              {isShipmentCancelled
                ? "Rebook Shipment"
                : isPickupCancelled
                  ? "Reschedule Shipment Pickup"
                  : "Schedule Shipment Pickup"}
            </p>

            <button
              type="button"
              disabled={
                isUpdating ||
                isCancelling ||
                isLoadingCouriers ||
                isAssigningCourier ||
                isSchedulingPickup
              }
              onClick={handleOpenSchedulePickup}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A5F] px-4 text-sm font-semibold text-white transition hover:bg-[#f1494e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Truck size={16} />

              {isShipmentCancelled
                ? "Rebook Shipment"
                : isPickupCancelled
                  ? "Reschedule Pickup"
                  : "Schedule Pickup"}
            </button>
          </div>
        )}

        {/* Booking In Progress */}
        {isBookingInProgress && (
          <div className="mt-5 rounded-xl bg-amber-50 p-4">
            <p className="text-xs font-semibold text-amber-700">Shipment booking in progress</p>

            <p className="mt-1 text-xs leading-5 text-amber-600">
              Please wait for the shipping provider booking to finish before attempting another
              booking.
            </p>
          </div>
        )}

        {/* Pickup Scheduled / Shipment Booked */}
        {showPickupScheduled && (
          <div className="mt-5 rounded-xl border border-green-100 bg-green-50 p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={17} className="text-green-600" />

              <p className="text-sm font-semibold text-green-700">
                {shipmentStatus === "PICKUP_SCHEDULED" ? "Pickup Scheduled" : "Shipment Booked"}
              </p>
            </div>

            <p className="mt-1 text-xs leading-5 text-green-700">
              {shipmentStatus === "PICKUP_SCHEDULED"
                ? "The shipment pickup has been scheduled. You can monitor its progress in the shipment tracking section."
                : "The shipment has been booked. Check the shipment tracking section for the latest pickup and delivery updates."}
            </p>
          </div>
        )}

        {/* Pickup Cancelled */}
        {isPickupCancelled && !canSchedulePickup && (
          <div className="mt-5 rounded-xl bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-700">Pickup Cancelled</p>

            <p className="mt-1 text-xs leading-5 text-amber-600">
              The previous pickup was cancelled. Check the shipment details before attempting
              another booking.
            </p>
          </div>
        )}

        {/* Porter Information */}
        {isPorterSelected && (
          <div className="mt-5 rounded-xl bg-[#FFF9F5] p-4">
            <p className="text-xs font-semibold text-[#242424]">Porter booking required</p>

            <p className="mt-1 text-xs leading-5 text-[#6B7280]">
              Complete your booking in the Porter app and enter the booking details in the Shipment
              section.
            </p>
          </div>
        )}

        {/* Other Processing Information */}
        {order.orderStatus === "PROCESSING" &&
          !showPickupScheduled &&
          !isPickupCancelled &&
          !isPorterSelected &&
          !canSchedulePickup && (
            <div className="mt-5 rounded-xl bg-[#FFF9F5] p-4">
              <p className="text-xs font-semibold text-[#242424]">Shipment in progress</p>

              <p className="mt-1 text-xs leading-5 text-[#6B7280]">
                Shipment booking and tracking are managed through the selected shipping provider.
              </p>
            </div>
          )}

        {/* Cancel Order */}
        {canCancel && (
          <button
            type="button"
            disabled={isUpdating || isCancelling || isAssigningCourier || isSchedulingPickup}
            onClick={() => setShowCancelModal(true)}
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-500 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <XCircle size={16} />
            Cancel Order
          </button>
        )}

        {/* Delivered */}
        {order.orderStatus === "DELIVERED" && (
          <p className="mt-4 text-xs leading-5 text-[#6B7280]">
            This order has been delivered and no further fulfillment actions are available.
          </p>
        )}

        {/* Cancelled */}
        {order.orderStatus === "CANCELLED" && (
          <p className="mt-4 text-xs leading-5 text-[#6B7280]">
            This order has been cancelled and cannot be updated.
          </p>
        )}
      </div>

      {/* Cancel Modal */}
      <AdminCancelOrderModal
        open={showCancelModal}
        order={order}
        isCancelling={isCancelling}
        onClose={() => {
          if (!isCancelling) {
            setShowCancelModal(false);
          }
        }}
        onConfirm={handleCancel}
      />

      {/* Courier Selection */}
      <CourierSelectionModal
        isOpen={showCourierModal}
        onClose={handleCloseCourierModal}
        providers={shippingOptions?.providers}
        packageDetails={shippingOptions?.providers?.nimbuspost?.package}
        deliveryType={shippingOptions?.deliveryType}
        isLoading={isLoadingCouriers}
        fetchError={courierFetchError}
        assignError={courierAssignError}
        selectedCourier={selectedCourier}
        onSelectCourier={setSelectedCourier}
        onAssign={handleAssignCourier}
        isAssigning={isAssigningCourier}
      />

      {/* Pickup Booking Modal */}
      <BookShipmentModal
        isOpen={showPickupModal}
        onClose={() => {
          if (!isSchedulingPickup) {
            setShowPickupModal(false);
            setSelectedCourier(null);
            setPickupError("");
          }
        }}
        onBack={() => {
          if (!isSchedulingPickup) {
            setShowPickupModal(false);
            setShowCourierModal(true);
            setPickupError("");
          }
        }}
        onSchedule={handleSchedulePickup}
        isScheduling={isSchedulingPickup}
        error={pickupError}
      />
    </>
  );
}

function OrderStatusBadge({ status }) {
  const styles = {
    PLACED: "bg-blue-50 text-blue-600",
    CONFIRMED: "bg-indigo-50 text-indigo-600",
    PROCESSING: "bg-amber-50 text-amber-600",
    SHIPPED: "bg-purple-50 text-purple-600",
    OUT_FOR_DELIVERY: "bg-orange-50 text-orange-600",
    DELIVERED: "bg-green-50 text-green-600",
    RTO: "bg-red-50 text-red-600",
    CANCELLED: "bg-red-50 text-red-600",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      {formatStatus(status)}
    </span>
  );
}

function formatStatus(status = "") {
  if (!status) return "—";

  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
