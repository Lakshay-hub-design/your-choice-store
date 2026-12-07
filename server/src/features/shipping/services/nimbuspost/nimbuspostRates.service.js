import ApiError from "../../../../utils/ApiError.js";
import nimbuspostService from "./nimbuspost.service.js";

const validatePincode = (pincode, fieldName) => {
  const value = String(pincode || "").trim();

  if (!/^[1-9]\d{5}$/.test(value)) {
    throw new ApiError(400, `Invalid ${fieldName}.`);
  }

  return value;
};

const normalizeRates = (response) => {
  const data = response.data;

  const available = (data.available || []).map((courier) => {
    const result = courier.result || {};

    return {
      provider: "nimbuspost",

      courierId: courier.courierId,
      courierName: courier.courierName,
      courierType: courier.courierType || null,
      zone: courier.zone || null,

      estimatedDeliveryDays: courier.tatDays ?? null,

      chargeableWeightGrams: result.chargeableGrams ?? null,

      shippingCharge: Number(result.shippingChargesPaise || 0) / 100,

      codCharge: Number(result.codChargesPaise || 0) / 100,

      totalCharge: Number(result.totalPaise || 0) / 100,

      currency: "INR",
    };
  });

  available.sort((a, b) => a.totalCharge - b.totalCharge);

  return {
    provider: "nimbuspost",

    pickupPincode: data.pickupPincode,
    deliveryPincode: data.deliveryPincode,
    paymentMode: data.paymentMode,

    totalChargeableGrams: data.totalChargeableGrams ?? null,

    available,
    excluded: data.excluded || [],

    requestId: response.meta?.requestId || null,
  };
};

const getRates = async ({
  pickupPincode,
  deliveryPincode,
  paymentMode,
  packageDetails,
  orderValue,
}) => {
  const pickup = validatePincode(pickupPincode, "pickup pincode");

  const delivery = validatePincode(deliveryPincode, "delivery pincode");

  if (!["cod", "prepaid"].includes(paymentMode)) {
    throw new ApiError(400, "Payment mode must be cod or prepaid.");
  }

  if (!packageDetails) {
    throw new ApiError(400, "Package details are required.");
  }

  const { weight, length, breadth, height } = packageDetails;

  if (
    !Number.isFinite(Number(weight)) ||
    Number(weight) <= 0 ||
    !Number.isFinite(Number(length)) ||
    Number(length) <= 0 ||
    !Number.isFinite(Number(breadth)) ||
    Number(breadth) <= 0 ||
    !Number.isFinite(Number(height)) ||
    Number(height) <= 0
  ) {
    throw new ApiError(400, "Invalid package weight or dimensions.");
  }

  const value = Number(orderValue);

  if (!Number.isFinite(value) || value < 0) {
    throw new ApiError(400, "Invalid order value.");
  }

  const payload = {
    pickupPincode: pickup,
    deliveryPincode: delivery,
    paymentMode,

    packages: [
      {
        weight: Math.ceil(Number(weight) * 1000),
        length: Number(length),
        width: Number(breadth),
        height: Number(height),
      },
    ],

    orderValuePaise: Math.round(value * 100),
  };

  const response = await nimbuspostService.checkServiceability(payload);

  return normalizeRates(response);
};

export default {
  getRates,
};
