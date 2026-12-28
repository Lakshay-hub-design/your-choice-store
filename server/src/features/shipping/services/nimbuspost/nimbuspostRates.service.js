import ApiError from "../../../../utils/ApiError.js";
import nimbuspostService from "./nimbuspost.service.js";

const validatePincode = (pincode, fieldName) => {
  const value = String(pincode || "").trim();

  if (!/^[1-9]\d{5}$/.test(value)) {
    throw new ApiError(400, `Invalid ${fieldName}.`);
  }

  return value;
};

const paiseToRupees = (value, fieldName) => {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new ApiError(502, `Invalid ${fieldName} received from NimbusPost.`);
  }

  return amount / 100;
};

const normalizeRates = (response) => {
  const data = response?.data;

  if (!data || !Array.isArray(data.available)) {
    throw new ApiError(502, "Invalid courier-rate response received from NimbusPost.");
  }

  const couriers = data.available.map((courier) => {
    const result = courier.result;

    if (!courier.courierId || !courier.courierName || !result) {
      throw new ApiError(502, "Incomplete courier information received from NimbusPost.");
    }

    return {
      provider: "NIMBUSPOST",

      courierId: courier.courierId,
      courierName: courier.courierName,
      courierType: courier.courierType || null,
      zone: courier.zone || null,

      estimatedDeliveryDays: courier.tatDays ?? null,

      chargeableWeightGrams: result.chargeableGrams ?? null,

      shippingCharge: paiseToRupees(result.shippingChargesPaise, "shipping charge"),

      codCharge: paiseToRupees(result.codChargesPaise ?? 0, "COD charge"),

      totalCharge: paiseToRupees(result.totalPaise, "total courier charge"),

      currency: "INR",
    };
  });

  couriers.sort((a, b) => a.totalCharge - b.totalCharge);

  return {
    provider: "NIMBUSPOST",

    pickupPincode: data.pickupPincode,
    deliveryPincode: data.deliveryPincode,
    paymentMode: data.paymentMode,

    totalChargeableGrams: data.totalChargeableGrams ?? null,

    couriers,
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

  // console.log("NIMBUSPOST RESPONSE:", {
  //   success: response.success,
  //   requestId: response.meta?.requestId,
  //   pickupPincode: response.data?.pickupPincode,
  //   deliveryPincode: response.data?.deliveryPincode,
  //   paymentMode: response.data?.paymentMode,
  //   totalChargeableGrams: response.data?.totalChargeableGrams,
  //   available: response.data?.available,
  //   excluded: response.data?.excluded,
  // });

  return normalizeRates(response);
};

export default {
  getRates,
};
