"use client";

import { Banknote, Check, CreditCard, Info, ShieldCheck } from "lucide-react";

export default function CheckoutPayment({ value, onChange }) {
  return (
    <div>
      {/* PAYMENT OPTIONS */}
      <div className="space-y-2.5 sm:space-y-3">
        {/* CASH ON DELIVERY */}
        <button
          type="button"
          onClick={() => onChange("COD")}
          className={`group flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all duration-200 sm:gap-4 sm:rounded-2xl sm:p-4 ${
            value === "COD"
              ? "border-[#FF5A5F] bg-[#FFF9F9] shadow-[0_4px_16px_rgba(255,90,95,0.07)] ring-1 ring-[#FF5A5F]/20"
              : "border-[#EDE9E6] bg-white hover:border-[#FFB5B7] hover:shadow-[0_4px_16px_rgba(36,36,36,0.04)]"
          }`}
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl ${
              value === "COD" ? "bg-[#FF5A5F]/10 text-[#FF5A5F]" : "bg-[#F7F5F3] text-[#6B7280]"
            }`}
          >
            <Banknote size={18} className="sm:hidden" />
            <Banknote size={20} className="hidden sm:block" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <p className="text-[13px] font-semibold text-[#242424] sm:text-sm">
                Cash on Delivery
              </p>

              <span className="rounded-full bg-[#FFF7E6] px-2 py-0.5 text-[9px] font-semibold text-[#B77900] sm:text-[10px]">
                Pay on delivery
              </span>
            </div>

            <p className="mt-0.5 text-[11px] leading-4 text-[#6B7280] sm:mt-1 sm:text-xs sm:leading-5">
              Pay when your order arrives.
            </p>
          </div>

          <RadioIndicator selected={value === "COD"} />
        </button>

        {/* ONLINE PAYMENT */}
        <button
          type="button"
          onClick={() => onChange("ONLINE")}
          className={`group flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all duration-200 sm:gap-4 sm:rounded-2xl sm:p-4 ${
            value === "ONLINE"
              ? "border-[#FF5A5F] bg-[#FFF9F9] shadow-[0_4px_16px_rgba(255,90,95,0.07)] ring-1 ring-[#FF5A5F]/20"
              : "border-[#EDE9E6] bg-white hover:border-[#FFB5B7] hover:shadow-[0_4px_16px_rgba(36,36,36,0.04)]"
          }`}
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl ${
              value === "ONLINE" ? "bg-[#FF5A5F]/10 text-[#FF5A5F]" : "bg-[#F7F5F3] text-[#6B7280]"
            }`}
          >
            <CreditCard size={18} className="sm:hidden" />
            <CreditCard size={20} className="hidden sm:block" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <p className="text-[13px] font-semibold text-[#242424] sm:text-sm">Online Payment</p>

              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[9px] font-semibold text-green-600 sm:text-[10px]">
                <ShieldCheck size={10} />
                Secure
              </span>
            </div>

            <p className="mt-0.5 text-[11px] leading-4 text-[#6B7280] sm:mt-1 sm:text-xs sm:leading-5">
              UPI, cards and net banking.
            </p>
          </div>

          <RadioIndicator selected={value === "ONLINE"} />
        </button>
      </div>

      {/* COMPACT SHIPPING INFORMATION */}
      <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-[#F2E4C8] bg-[#FFFBF2] px-3 py-2.5 sm:mt-4 sm:gap-3 sm:rounded-2xl sm:p-4">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF1CC] sm:h-8 sm:w-8">
          <Info size={14} className="text-[#B77900]" />
        </div>

        <p className="text-[10px] leading-4 text-[#8A6A25] sm:text-[11px] sm:leading-5">
          <span className="font-semibold text-[#7A5700]">Save on delivery charges.</span> Online
          payment may offer lower shipping charges where available.
        </p>
      </div>

      {/* ONLINE PAYMENT SECURITY */}
      {value === "ONLINE" && (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2.5 sm:mt-3 sm:px-3.5 sm:py-3">
          <ShieldCheck size={14} className="shrink-0 text-green-600" />

          <p className="text-[10px] leading-4 text-green-700 sm:text-[11px]">
            Securely processed through Razorpay. Your card details are never stored by us.
          </p>
        </div>
      )}
    </div>
  );
}

/* RADIO INDICATOR */
function RadioIndicator({ selected }) {
  return (
    <div
      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition sm:h-5 sm:w-5 ${
        selected ? "border-[#FF5A5F] bg-[#FF5A5F] text-white" : "border-[#D1D5DB] bg-white"
      }`}
    >
      {selected && <Check size={11} strokeWidth={3} />}
    </div>
  );
}
