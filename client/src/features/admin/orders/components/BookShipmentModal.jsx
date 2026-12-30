"use client";

import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";

export default function BookShipmentModal({
  isOpen,
  onClose,
  onBack,
  onSchedule,
  isScheduling,
  error,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#242424]">Book NimbusPost Shipment</h2>

            <p className="mt-1 text-xs text-[#9CA3AF]">
              Confirm the selected courier and create the shipment.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isScheduling}
            className="rounded-lg p-2 text-[#9CA3AF] hover:bg-[#FFF9F5] disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFF9F5] p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={20} className="mt-0.5 text-[#FF5A5F]" />

              <div>
                <p className="text-sm font-semibold text-[#242424]">Ready to book?</p>

                <p className="mt-1 text-xs leading-5 text-[#6B7280]">
                  NimbusPost will create the shipment and assign the selected courier. Pickup
                  arrangements must be verified separately in NimbusPost.
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-100 bg-red-50 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-500" />

                <div>
                  <p className="text-sm font-semibold text-red-700">Unable to book shipment</p>

                  <p className="mt-1 text-xs leading-5 text-red-600">{error}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-[#E5E7EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onBack}
            disabled={isScheduling}
            className="rounded-xl border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold text-[#242424] hover:bg-[#FFF9F5] disabled:opacity-50"
          >
            ← Back to couriers
          </button>

          <button
            type="button"
            onClick={onSchedule}
            disabled={isScheduling}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5A5F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e94d52] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isScheduling ? (
              <>
                <LoaderCircle size={16} className="animate-spin" />
                Booking...
              </>
            ) : (
              "Confirm Booking"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
