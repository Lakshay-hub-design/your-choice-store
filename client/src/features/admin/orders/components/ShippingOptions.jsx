"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, RefreshCw, Truck } from "lucide-react";

import { getShippingOptions } from "@/features/admin/orders/services/adminOrderService";

export default function ShippingOptions({ order }) {
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOptions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const result = await getShippingOptions(order._id);
      setOptions(result);
    } catch (err) {
      console.error("SHIPPING OPTIONS ERROR:", err.response?.data || err);
      setError(err.response?.data?.message || "Unable to fetch shipping options.");
    } finally {
      setLoading(false);
    }
  }, [order._id]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const providers = options?.providers;

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Truck size={17} className="text-[#FF5A5F]" />
          <h2 className="font-semibold text-[#242424]">Available Shipping Options</h2>
        </div>

        <button
          type="button"
          onClick={loadOptions}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-semibold text-[#6B7280] transition hover:bg-[#FFF9F5] disabled:opacity-50"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {options?.deliveryType && (
        <p className="mt-2 text-xs text-[#9CA3AF]">Delivery type: {options.deliveryType}</p>
      )}

      {loading && (
        <div className="mt-5 space-y-3">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-xl bg-[#F3F4F6]" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="mt-5 rounded-xl bg-red-50 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-red-600">
            <AlertCircle size={16} />
            {error}
          </div>
          <button
            type="button"
            onClick={loadOptions}
            className="mt-3 text-sm font-semibold text-red-600 underline"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && providers && (
        <div className="mt-5 space-y-4">
          <ProviderSection
            name="Shiprocket"
            provider={providers.shiprocket}
            getPrice={(courier) => courier.rate}
            getCodCharge={(courier) => courier.codCharges}
            getDelivery={(courier) =>
              courier.estimatedDeliveryDays
                ? `${courier.estimatedDeliveryDays} days`
                : courier.estimatedDelivery
            }
          />

          <ProviderSection
            name="NimbusPost"
            provider={providers.nimbuspost}
            getPrice={(courier) => courier.totalCharge}
            getCodCharge={(courier) => courier.codCharge}
            getDelivery={(courier) =>
              courier.estimatedDeliveryDays ? `${courier.estimatedDeliveryDays} days` : null
            }
          />

          <div className="rounded-xl border border-dashed border-[#E5E7EB] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-[#242424]">Porter</p>
                <p className="mt-1 text-xs text-[#9CA3AF]">Manual booking</p>
              </div>

              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  providers.porter?.available
                    ? "bg-green-50 text-green-600"
                    : "bg-gray-100 text-gray-500"
                }`}
              >
                {providers.porter?.available ? "Available" : "Unavailable"}
              </span>
            </div>

            <p className="mt-3 text-sm text-[#6B7280]">
              {providers.porter?.message || "Manual delivery option."}
            </p>
          </div>
        </div>
      )}

      {!loading && !error && !providers && (
        <p className="mt-5 text-sm text-[#6B7280]">No shipping options were returned.</p>
      )}
    </section>
  );
}

function ProviderSection({ name, provider, getPrice, getCodCharge, getDelivery }) {
  const couriers = provider?.couriers || [];

  return (
    <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
      <div className="flex items-center justify-between gap-3 bg-[#FFF9F5] px-4 py-3">
        <h3 className="font-semibold text-[#242424]">{name}</h3>

        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            provider?.available ? "bg-green-50 text-green-600" : "bg-red-50 text-red-600"
          }`}
        >
          {provider?.available ? `${couriers.length} options` : "Unavailable"}
        </span>
      </div>

      {!provider?.available ? (
        <p className="p-4 text-sm text-red-500">{provider?.error || "Rate check failed."}</p>
      ) : couriers.length === 0 ? (
        <p className="p-4 text-sm text-[#6B7280]">No couriers available for this destination.</p>
      ) : (
        <div className="divide-y divide-[#F0F0F0]">
          {couriers.map((courier, index) => {
            const price = Number(getPrice(courier) || 0);
            const codCharge = Number(getCodCharge(courier) || 0);
            const delivery = getDelivery(courier);

            return (
              <div key={`${courier.courierId}-${index}`} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#242424]">
                      {courier.courierName || "Unnamed courier"}
                    </p>

                    {courier.courierType && (
                      <p className="mt-1 text-xs text-[#9CA3AF]">{courier.courierType}</p>
                    )}
                  </div>

                  <p className="shrink-0 font-bold text-[#242424]">₹{formatMoney(price)}</p>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#6B7280]">
                  {delivery && <span>Delivery: {delivery}</span>}

                  {codCharge > 0 && <span>COD charge: ₹{formatMoney(codCharge)}</span>}

                  {courier.zone && <span>Zone: {courier.zone}</span>}

                  {courier.rating > 0 && <span>Rating: {courier.rating}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
}
