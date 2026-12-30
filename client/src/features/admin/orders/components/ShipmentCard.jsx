"use client";

import { useEffect, useState } from "react";

import { CheckCircle2, Copy, ExternalLink, Loader2, Package, Save, Truck } from "lucide-react";

import { toast } from "sonner";

import { updatePorterTracking } from "@/features/admin/orders/services/adminOrderService";

const PORTER_STATUSES = [
  { value: "PICKUP_SCHEDULED", label: "Pickup Scheduled" },
  { value: "PICKED_UP", label: "Picked Up" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "IN_TRANSIT", label: "In Transit" },
  { value: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "RTO", label: "Return to Origin (RTO)" },
];

export default function ShipmentCard({ order, onUpdated }) {
  const shipment = order?.shipment;

  const provider = shipment?.provider || "";
  const isPorter = provider === "PORTER";
  const isNimbusPost = provider === "NIMBUSPOST";

  const porter = shipment?.porter || {};

  const [copiedField, setCopiedField] = useState("");

  const [bookingReference, setBookingReference] = useState("");
  const [deliveryPartnerName, setDeliveryPartnerName] = useState("");
  const [deliveryPartnerPhone, setDeliveryPartnerPhone] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");

  const [status, setStatus] = useState("");
  const [notes, setNotes] = useState("");

  const [isSavingBooking, setIsSavingBooking] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  useEffect(() => {
    setBookingReference(porter.bookingReference || "");
    setDeliveryPartnerName(porter.deliveryPartnerName || "");
    setDeliveryPartnerPhone(porter.deliveryPartnerPhone || "");
    setVehicleNumber(porter.vehicleNumber || "");
    setStatus("");
    setNotes("");
  }, [
    order?._id,
    porter.bookingReference,
    porter.deliveryPartnerName,
    porter.deliveryPartnerPhone,
    porter.vehicleNumber,
  ]);

  const providerName =
    {
      NIMBUSPOST: "NimbusPost",
      PORTER: "Porter",
    }[provider] || "Not selected";

  const providerOrderId = isNimbusPost ? shipment?.nimbuspostOrderId : null;

  const awbCode = shipment?.nimbuspostAwb || shipment?.awbCode || null;

  const courierName =
    shipment?.selectedCourierName ||
    shipment?.courierName ||
    (isPorter ? "Porter Manual Booking" : null);

  const hasPorterBooking = Boolean(
    porter.bookingReference ||
    porter.deliveryPartnerName ||
    porter.deliveryPartnerPhone ||
    porter.vehicleNumber
  );

  const isTerminal = ["DELIVERED", "RTO", "CANCELLED"].includes(shipment?.currentStatus);

  const copyToClipboard = async (value, field) => {
    if (!value) return;

    try {
      await navigator.clipboard.writeText(String(value));

      setCopiedField(field);

      setTimeout(() => {
        setCopiedField("");
      }, 1500);
    } catch {
      toast.error("Unable to copy.");
    }
  };

  const handleSaveBooking = async (event) => {
    event.preventDefault();

    if (
      !bookingReference.trim() &&
      !deliveryPartnerName.trim() &&
      !deliveryPartnerPhone.trim() &&
      !vehicleNumber.trim()
    ) {
      toast.error("Enter at least one Porter booking detail.");
      return;
    }

    if (deliveryPartnerPhone.trim() && !/^\d{10}$/.test(deliveryPartnerPhone.trim())) {
      toast.error("Enter a valid 10-digit delivery partner phone number.");
      return;
    }

    try {
      setIsSavingBooking(true);

      await updatePorterTracking(order._id, {
        bookingReference: bookingReference.trim(),
        deliveryPartnerName: deliveryPartnerName.trim(),
        deliveryPartnerPhone: deliveryPartnerPhone.trim(),
        vehicleNumber: vehicleNumber.trim(),
      });

      await onUpdated?.();

      toast.success("Porter booking details saved.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save Porter booking details.");
    } finally {
      setIsSavingBooking(false);
    }
  };

  const handleUpdateStatus = async (event) => {
    event.preventDefault();

    if (!status) {
      toast.error("Select a shipment status.");
      return;
    }

    if (isTerminal) {
      toast.error("This shipment has already reached a terminal status.");
      return;
    }

    try {
      setIsUpdatingStatus(true);

      await updatePorterTracking(order._id, {
        status,
        notes: notes.trim(),
      });

      await onUpdated?.();

      setStatus("");
      setNotes("");

      toast.success("Porter shipment status updated.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to update Porter shipment status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (!shipment) {
    return (
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <ShipmentHeader />

        <div className="mt-5 rounded-xl bg-[#FFF9F5] p-4 text-center">
          <Package size={22} className="mx-auto text-[#D1D5DB]" />

          <p className="mt-2 text-sm font-medium text-[#6B7280]">
            Shipment has not been created yet.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
      <ShipmentHeader />

      {/* Provider */}
      <div className="mt-5 rounded-xl bg-[#FFF9F5] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Truck size={17} className="text-[#FF5A5F]" />

            <div>
              <p className="text-xs text-[#9CA3AF]">Shipping Provider</p>

              <p className="mt-0.5 text-sm font-bold text-[#242424]">{providerName}</p>
            </div>
          </div>

          {shipment.selectionStatus && (
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#6B7280]">
              {formatShipmentStatus(shipment.selectionStatus)}
            </span>
          )}
        </div>
      </div>

      {/* Shipment Status */}
      <div className="mt-4">
        <ShipmentStatus status={shipment.currentStatus} />
      </div>

      {/* Common Shipment Information */}
      <div className="mt-5 space-y-3">
        <ShipmentInfoRow label="Courier" value={courierName} />

        {isNimbusPost && (
          <>
            <ShipmentInfoRow
              label="Provider Order ID"
              value={providerOrderId}
              copyable
              copied={copiedField === "providerOrderId"}
              onCopy={() => copyToClipboard(providerOrderId, "providerOrderId")}
            />

            <ShipmentInfoRow
              label="AWB Number"
              value={awbCode}
              copyable
              copied={copiedField === "awbCode"}
              onCopy={() => copyToClipboard(awbCode, "awbCode")}
            />
          </>
        )}

        <ShipmentInfoRow
          label="Provider Cost"
          value={shipment.providerCost != null ? `₹${formatMoney(shipment.providerCost)}` : null}
        />

        <ShipmentInfoRow
          label="Estimated Delivery"
          value={shipment.estimatedDeliveryAt ? formatDateTime(shipment.estimatedDeliveryAt) : null}
        />

        {isNimbusPost && (
          <ShipmentInfoRow
            label="Last Tracked"
            value={shipment.lastTrackedAt ? formatDateTime(shipment.lastTrackedAt) : null}
          />
        )}
      </div>

      {/* NimbusPost Tracking Summary */}
      {isNimbusPost && (
        <div className="mt-6 rounded-xl border border-[#E5E7EB] p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#242424]">NimbusPost Tracking Details</h3>

            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600">
              API Tracking
            </span>
          </div>

          {(() => {
            const latestEvent = [...(shipment.trackingEvents || [])].sort(
              (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
            )[0];

            return (
              <div className="mt-4 space-y-4">
                <div>
                  <p className="text-xs text-[#9CA3AF]">Latest Courier Update</p>

                  <p className="mt-1 text-sm font-semibold text-[#242424]">
                    {latestEvent?.status
                      ? formatShipmentStatus(latestEvent.status)
                      : "No tracking update available"}
                  </p>

                  {latestEvent?.description && (
                    <p className="mt-1 text-xs leading-5 text-[#6B7280]">
                      {latestEvent.description}
                    </p>
                  )}
                </div>

                {latestEvent?.location && (
                  <ShipmentInfoRow label="Latest Location" value={latestEvent.location} />
                )}

                {latestEvent?.timestamp && (
                  <ShipmentInfoRow
                    label="Latest Update Time"
                    value={formatDateTime(latestEvent.timestamp)}
                  />
                )}

                {shipment.trackingUrl && (
                  <a
                    href={shipment.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFF9F5] px-4 py-2.5 text-sm font-semibold text-[#FF5A5F] transition hover:bg-[#FFF0F0]"
                  >
                    <ExternalLink size={15} />
                    Open Courier Tracking
                  </a>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Porter Management */}
      {isPorter && (
        <div className="mt-6 border-t border-[#F0F0F0] pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#242424]">Porter Booking Details</h3>

            {hasPorterBooking && (
              <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-600">
                Saved
              </span>
            )}
          </div>

          <form onSubmit={handleSaveBooking} className="mt-4 space-y-3">
            <FormField
              label="Booking Reference"
              value={bookingReference}
              onChange={setBookingReference}
              placeholder="Enter Porter booking ID"
            />

            <FormField
              label="Delivery Partner Name"
              value={deliveryPartnerName}
              onChange={setDeliveryPartnerName}
              placeholder="Enter partner name"
            />

            <FormField
              label="Delivery Partner Phone"
              value={deliveryPartnerPhone}
              onChange={setDeliveryPartnerPhone}
              placeholder="10-digit phone number"
              inputMode="numeric"
              maxLength={10}
            />

            <FormField
              label="Vehicle Number"
              value={vehicleNumber}
              onChange={setVehicleNumber}
              placeholder="e.g. RJ01AB1234"
            />

            <button
              type="submit"
              disabled={isSavingBooking || isUpdatingStatus}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A5F] px-4 text-sm font-semibold text-white transition hover:bg-[#f1494e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSavingBooking ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save size={15} />
                  {hasPorterBooking ? "Update Booking Details" : "Save Booking Details"}
                </>
              )}
            </button>
          </form>

          {/* Porter Status Update */}
          <div className="mt-6 border-t border-[#F0F0F0] pt-5">
            <h3 className="text-sm font-semibold text-[#242424]">Update Shipment Status</h3>

            {isTerminal ? (
              <div className="mt-3 rounded-xl bg-[#FFF9F5] p-3">
                <p className="text-xs leading-5 text-[#6B7280]">
                  This shipment has reached a terminal status. Further status updates are disabled.
                </p>
              </div>
            ) : (
              <form onSubmit={handleUpdateStatus} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6B7280]">
                    New Shipment Status
                  </label>

                  <select
                    value={status}
                    onChange={(event) => setStatus(event.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#242424] transition outline-none focus:border-[#FF5A5F]"
                  >
                    <option value="">Select shipment status</option>

                    {PORTER_STATUSES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6B7280]">
                    Update Notes (optional)
                  </label>

                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={3}
                    maxLength={1000}
                    placeholder="Add delivery update or location..."
                    className="w-full resize-none rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm text-[#242424] transition outline-none placeholder:text-[#9CA3AF] focus:border-[#FF5A5F]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isUpdatingStatus || isSavingBooking || !status}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#242424] px-4 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isUpdatingStatus ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} />
                      Update Shipment Status
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Saved Porter Information */}
          {(porter.bookedAt || porter.deliveredAt || porter.notes) && (
            <div className="mt-5 space-y-3 border-t border-[#F0F0F0] pt-4">
              <ShipmentInfoRow
                label="Booked At"
                value={porter.bookedAt ? formatDateTime(porter.bookedAt) : null}
              />

              <ShipmentInfoRow
                label="Delivered At"
                value={porter.deliveredAt ? formatDateTime(porter.deliveredAt) : null}
              />

              {porter.notes && (
                <div>
                  <p className="text-xs text-[#9CA3AF]">Latest Notes</p>
                  <p className="mt-1 text-sm leading-5 text-[#242424]">{porter.notes}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Failure Information */}
      {shipment.failureReason && (
        <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3">
          <p className="text-xs font-semibold text-red-700">Shipment Issue</p>

          <p className="mt-1 text-xs leading-5 text-red-600">{shipment.failureReason}</p>
        </div>
      )}
    </section>
  );
}

function ShipmentHeader() {
  return (
    <div className="flex items-center gap-2">
      <Package size={17} className="text-[#FF5A5F]" />

      <h2 className="font-semibold text-[#242424]">Shipment</h2>
    </div>
  );
}

function ShipmentStatus({ status }) {
  const styles = {
    CREATING: "bg-gray-100 text-gray-600",
    CREATED: "bg-blue-50 text-blue-600",
    AWB_ASSIGNED: "bg-indigo-50 text-indigo-600",
    PICKUP_SCHEDULED: "bg-amber-50 text-amber-600",
    PICKUP_CANCELLED: "bg-red-50 text-red-600",
    PICKED_UP: "bg-purple-50 text-purple-600",
    SHIPPED: "bg-purple-50 text-purple-600",
    IN_TRANSIT: "bg-orange-50 text-orange-600",
    OUT_FOR_DELIVERY: "bg-yellow-50 text-yellow-600",
    DELIVERED: "bg-green-50 text-green-600",
    RTO: "bg-red-50 text-red-600",
    CANCELLED: "bg-red-50 text-red-600",
    FAILED: "bg-red-50 text-red-600",
  };

  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-[#9CA3AF]">Shipment Status</span>

      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
          styles[status] || "bg-gray-100 text-gray-600"
        }`}
      >
        {status === "DELIVERED" && <CheckCircle2 size={13} />}

        {formatShipmentStatus(status)}
      </span>
    </div>
  );
}

function ShipmentInfoRow({ label, value, copyable = false, copied = false, onCopy }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="shrink-0 text-[#9CA3AF]">{label}</span>

      <div className="flex min-w-0 items-center gap-2">
        <span className="max-w-[180px] truncate text-right font-medium text-[#242424]">
          {value || "—"}
        </span>

        {copyable && value && (
          <button
            type="button"
            onClick={onCopy}
            title={copied ? "Copied" : "Copy"}
            className="shrink-0 rounded-md p-1.5 text-[#9CA3AF] transition hover:bg-[#FFF9F5] hover:text-[#FF5A5F]"
          >
            {copied ? <CheckCircle2 size={14} /> : <Copy size={14} />}
          </button>
        )}
      </div>
    </div>
  );
}

function FormField({ label, value, onChange, placeholder, inputMode, maxLength }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-[#6B7280]">{label}</label>

      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={maxLength}
        className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#242424] transition outline-none placeholder:text-[#9CA3AF] focus:border-[#FF5A5F]"
      />
    </div>
  );
}

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShipmentStatus(status = "") {
  if (!status) return "Not started";

  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
}
