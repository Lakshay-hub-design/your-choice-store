"use client";

import { AlertCircle, Check, Clock3, LoaderCircle, Package, Star, Truck, X } from "lucide-react";

export default function CourierSelectionModal({
  isOpen,
  onClose,
  providers,
  packageDetails,
  deliveryType,
  isLoading,
  fetchError,
  assignError,
  selectedCourier,
  onSelectCourier,
  onAssign,
  isAssigning,
}) {
  if (!isOpen) return null;

  const nimbuspostCouriers = providers?.nimbuspost?.couriers || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#242424]">Select Shipping Provider </h2>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Select the best courier for this order.
              {deliveryType && ` Delivery type: ${deliveryType}.`}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isAssigning}
            className="rounded-lg p-2 text-[#9CA3AF] hover:bg-[#FFF9F5] hover:text-[#242424] disabled:opacity-50"
          >
            <X size={19} />
          </button>
        </div>

        {/* Package information */}
        {packageDetails && (
          <div className="border-b border-[#F0F0F0] bg-[#FFF9F5] px-5 py-3">
            <div className="flex items-center gap-2">
              <Package size={15} className="text-[#FF5A5F]" />
              <p className="text-sm font-semibold text-[#242424]">Package</p>
            </div>

            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#6B7280]">
              <span>
                Weight: <strong className="text-[#242424]">{packageDetails.weight} kg</strong>
              </span>
              <span>
                Dimensions:{" "}
                <strong className="text-[#242424]">
                  {packageDetails.length} × {packageDetails.breadth} × {packageDetails.height} cm
                </strong>
              </span>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {isLoading && <CourierLoading />}

          {!isLoading && fetchError && (
            <CourierError title="Unable to load shipping options" message={fetchError} />
          )}

          {!isLoading && !fetchError && assignError && (
            <CourierError title="Unable to select courier" message={assignError} />
          )}

          {!isLoading && !fetchError && providers && (
            <div className="space-y-5">
              <ProviderSection
                name="NimbusPost"
                provider="NIMBUSPOST"
                data={providers.nimbuspost}
                couriers={nimbuspostCouriers}
                selectedCourier={selectedCourier}
                onSelectCourier={onSelectCourier}
                disabled={isAssigning}
              />

              {providers.porter?.available && (
                <div className="rounded-xl border border-dashed border-[#E5E7EB] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#242424]">Porter</p>
                      <p className="mt-1 text-xs text-[#9CA3AF]">Manual local delivery</p>
                    </div>

                    <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-600">
                      Available
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-[#6B7280]">{providers.porter.message}</p>

                  <button
                    type="button"
                    disabled={isAssigning}
                    onClick={() =>
                      onSelectCourier({
                        key: "PORTER-MANUAL",
                        provider: "PORTER",
                        courierId: null,
                        courierName: "Porter Manual Booking",
                        price: null,
                      })
                    }
                    className={`mt-3 w-full rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                      selectedCourier?.provider === "PORTER"
                        ? "border-[#FF5A5F] bg-[#FFF9F5] text-[#FF5A5F]"
                        : "border-[#E5E7EB] text-[#242424] hover:bg-[#FFF9F5]"
                    }`}
                  >
                    {selectedCourier?.provider === "PORTER" ? "Porter Selected" : "Select Porter"}
                  </button>
                </div>
              )}
            </div>
          )}

          {!isLoading && !fetchError && !providers && (
            <CourierError
              title="No shipping data"
              message="No provider information was returned."
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-3 border-t border-[#E5E7EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#9CA3AF]">
            Selecting a courier will not book the shipment yet.
          </p>

          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              disabled={isAssigning}
              className="rounded-xl border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold text-[#242424] hover:bg-[#FFF9F5] disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={onAssign}
              disabled={!selectedCourier || isAssigning || isLoading || Boolean(fetchError)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5A5F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e94d52] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAssigning ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" />
                  Saving Selection...
                </>
              ) : (
                <>
                  <Check size={16} />
                  Select Provider
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProviderSection({
  name,
  provider,
  data,
  couriers,
  selectedCourier,
  onSelectCourier,
  disabled,
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-[#E5E7EB]">
      <div className="flex items-center justify-between gap-3 bg-[#FFF9F5] px-4 py-3">
        <h3 className="font-semibold text-[#242424]">{name}</h3>

        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            data?.available ? "bg-green-50 text-green-600" : "bg-red-50 text-red-600"
          }`}
        >
          {data?.available ? `${couriers.length} available` : "Unavailable"}
        </span>
      </div>

      {!data?.available ? (
        <div className="p-4 text-sm text-red-500">{data?.error || "Unable to fetch rates."}</div>
      ) : couriers.length === 0 ? (
        <div className="p-4 text-sm text-[#6B7280]">
          No couriers available for this destination.
        </div>
      ) : (
        <div className="divide-y divide-[#F0F0F0]">
          {couriers.map((courier, index) => {
            const courierKey = `${provider}-${courier.courierId}`;

            const isSelected = selectedCourier?.key === courierKey;

            const price = courier.totalCharge;
            const codCharge = courier.codCharge;

            const deliveryDays = courier.estimatedDeliveryDays;

            const handleSelect = () => {
              onSelectCourier({
                key: courierKey,
                provider,
                courierId: courier.courierId,
                courierName: courier.courierName,
                price: Number(price || 0),
              });
            };

            return (
              <button
                type="button"
                key={`${courierKey}-${index}`}
                onClick={handleSelect}
                disabled={disabled}
                className={`w-full p-4 text-left transition ${
                  isSelected ? "bg-[#FFF9F5]" : "bg-white hover:bg-[#FFF9F5]/50"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      isSelected ? "border-[#FF5A5F] bg-[#FF5A5F]" : "border-[#D1D5DB]"
                    }`}
                  >
                    {isSelected && <Check size={12} strokeWidth={3} className="text-white" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#242424]">{courier.courierName}</p>

                        <div className="mt-1 flex flex-wrap gap-3 text-xs text-[#6B7280]">
                          {courier.rating > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Star size={12} className="fill-current" />
                              {Number(courier.rating).toFixed(1)}
                            </span>
                          )}

                          {courier.isSurface !== undefined && (
                            <span>{courier.isSurface ? "Surface" : "Air"}</span>
                          )}

                          {courier.courierType && <span>{courier.courierType}</span>}
                        </div>
                      </div>

                      <p className="shrink-0 text-base font-bold text-[#242424]">
                        ₹{formatMoney(price)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#6B7280]">
                      {deliveryDays > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Clock3 size={13} />
                          {deliveryDays} days
                        </span>
                      )}

                      {courier.estimatedDelivery && <span>{courier.estimatedDelivery}</span>}

                      {codCharge > 0 && <span>COD: ₹{formatMoney(codCharge)}</span>}

                      {courier.chargeWeight > 0 && (
                        <span>{courier.chargeWeight} kg chargeable</span>
                      )}

                      {courier.zone && <span>Zone: {courier.zone}</span>}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CourierLoading() {
  return (
    <div className="space-y-4">
      {[1, 2].map((item) => (
        <div
          key={item}
          className="animate-pulse overflow-hidden rounded-xl border border-[#E5E7EB]"
        >
          <div className="h-12 bg-[#FFF9F5]" />
          {[1, 2].map((row) => (
            <div key={row} className="border-t border-[#F0F0F0] p-4">
              <div className="h-4 w-40 rounded bg-[#E5E7EB]" />
              <div className="mt-3 h-3 w-56 rounded bg-[#F0F0F0]" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function CourierError({ title, message }) {
  return (
    <div className="rounded-xl border border-red-100 bg-red-50 p-4">
      <div className="flex items-start gap-3">
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-500" />
        <div>
          <p className="text-sm font-semibold text-red-700">{title}</p>
          <p className="mt-1 text-xs leading-5 text-red-600">{message}</p>
        </div>
      </div>
    </div>
  );
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
}
