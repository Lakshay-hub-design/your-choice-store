"use client";

import { useState } from "react";
import { Check, RefreshCw, Truck, Package, ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { trackShipment } from "@/features/admin/orders/services/adminOrderService";

export default function AdminOrderTimeline({ order, onUpdated }) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  if (!order) return null;

  const shipment = order.shipment;
  const provider = shipment?.provider;
  const isNimbusPost = provider === "NIMBUSPOST";
  const awbCode = shipment?.nimbuspostAwb || shipment?.awbCode;

  const orderHistory = order.statusHistory || [];
  const shipmentEvents = shipment?.trackingEvents || [];

  const handleRefreshTracking = async () => {
    if (!isNimbusPost || !awbCode || isRefreshing) return;

    try {
      setIsRefreshing(true);

      await trackShipment(order._id);
      await onUpdated?.();

      toast.success("NimbusPost tracking refreshed successfully.");
    } catch (error) {
      toast.error(
        error?.response?.data?.message || error?.message || "Unable to refresh shipment tracking."
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-[#242424]">Order Timeline</h2>

        {isNimbusPost && awbCode && (
          <button
            type="button"
            onClick={handleRefreshTracking}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-semibold text-[#242424] transition hover:bg-[#FFF9F5] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />

            {isRefreshing ? "Refreshing..." : "Refresh Tracking"}
          </button>
        )}
      </div>

      {/* Current Order Status */}
      <div className="mt-5 rounded-xl bg-[#FFF9F5] p-4">
        <p className="text-xs text-[#9CA3AF]">Current Order Status</p>

        <div className="mt-2">
          <OrderStatusBadge status={order.orderStatus} />
        </div>

        {provider && (
          <div className="mt-3">
            <p className="text-xs text-[#9CA3AF]">Current Shipment Status</p>
            <p className="mt-1 text-sm font-semibold text-[#242424]">
              {formatStatus(shipment?.currentStatus)}
            </p>
          </div>
        )}
      </div>

      {/* Order Status History */}
      <div className="mt-6">
        <div className="mb-4 flex items-center gap-2">
          <Package size={16} className="text-[#FF5A5F]" />
          <h3 className="text-sm font-semibold text-[#242424]">Order Updates</h3>
        </div>

        {orderHistory.length > 0 ? (
          <Timeline items={orderHistory} type="order" />
        ) : (
          <EmptyTimeline message="No order status history available." />
        )}
      </div>

      {/* Shipment Tracking History */}
      {provider && (
        <div className="mt-7 border-t border-[#F0F0F0] pt-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Truck size={16} className="text-[#FF5A5F]" />
              <h3 className="text-sm font-semibold text-[#242424]">Shipment Tracking</h3>
            </div>

            <span className="rounded-full bg-[#FFF9F5] px-2.5 py-1 text-xs font-semibold text-[#6B7280]">
              {isNimbusPost ? "NimbusPost" : "Porter"}
            </span>
          </div>

          {isNimbusPost && awbCode && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] p-3">
              <div>
                <p className="text-xs text-[#9CA3AF]">AWB Number</p>
                <p className="mt-1 text-sm font-semibold text-[#242424]">{awbCode}</p>
              </div>

              {shipment?.trackingUrl && (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5A5F] hover:underline"
                >
                  Track on NimbusPost
                  <ExternalLink size={13} />
                </a>
              )}
            </div>
          )}

          {shipmentEvents.length > 0 ? (
            <Timeline items={shipmentEvents} type="shipment" />
          ) : (
            <EmptyTimeline
              message={
                provider === "PORTER"
                  ? "No manual tracking updates yet. Add the first update from the Shipment section."
                  : "No shipment tracking events available yet. Refresh tracking to fetch the latest courier updates."
              }
            />
          )}
        </div>
      )}

      {/* Last Tracked */}
      {isNimbusPost && shipment?.lastTrackedAt && (
        <p className="mt-5 border-t border-[#F0F0F0] pt-4 text-xs text-[#9CA3AF]">
          Last synced: {formatDateTime(shipment.lastTrackedAt)}
        </p>
      )}
    </section>
  );
}

function Timeline({ items, type }) {
  const sortedItems = [...items].sort((a, b) => {
    const dateA = new Date(a.timestamp || 0).getTime() || 0;
    const dateB = new Date(b.timestamp || 0).getTime() || 0;

    return dateA - dateB;
  });

  return (
    <div>
      {sortedItems.map((item, index) => {
        const isLast = index === sortedItems.length - 1;

        return (
          <div key={`${item.status}-${item.timestamp}-${index}`} className="relative flex gap-4">
            {!isLast && <div className="absolute top-8 bottom-0 left-[15px] w-px bg-[#E5E7EB]" />}

            <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF5A5F]/10">
              <Check size={14} className="text-[#FF5A5F]" />
            </div>

            <div className={`min-w-0 flex-1 ${!isLast ? "pb-6" : ""}`}>
              <p className="text-sm font-semibold text-[#242424]">{formatStatus(item.status)}</p>

              {type === "shipment" && item.description && (
                <p className="mt-1 text-xs leading-5 text-[#6B7280]">{item.description}</p>
              )}

              {type === "shipment" && item.location && (
                <p className="mt-1 text-xs text-[#9CA3AF]">Location: {item.location}</p>
              )}

              <p className="mt-1 text-xs text-[#9CA3AF]">{formatDateTime(item.timestamp)}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function EmptyTimeline({ message }) {
  return (
    <div className="rounded-xl bg-[#FFF9F5] p-4 text-center">
      <p className="text-sm text-[#6B7280]">{message}</p>
    </div>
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
      className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${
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

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
