import ApiError from "../../utils/ApiError.js";
import nimbuspostService from "./providers/nimbuspost/nimbuspost.service.js";

const toValidPincode = (value, fieldName) => {
  const pincode = String(value || "").trim();

  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    throw new ApiError(400, `Invalid ${fieldName}.`);
  }

  return pincode;
};

const toPositiveNumber = (value, fieldName) => {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    throw new ApiError(400, `Invalid package ${fieldName}.`);
  }

  return number;
};

const normalizeNimbusRates = (response) => {
  const data = response.data || {};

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

const getNimbusPostRates = async ({
  pickupPincode,
  deliveryPincode,
  paymentMode,
  packageDetails,
  orderValue,
}) => {
  const pickup = toValidPincode(pickupPincode, "pickup pincode");
  const delivery = toValidPincode(deliveryPincode, "delivery pincode");

  if (!["cod", "prepaid"].includes(paymentMode)) {
    throw new ApiError(400, "Payment mode must be cod or prepaid.");
  }

  if (!packageDetails) {
    throw new ApiError(400, "Package details are required.");
  }

  // Existing calculatePackage() should provide weight in kg
  // and dimensions in cm.
  const weightKg = toPositiveNumber(packageDetails.weight, "weight");
  const length = toPositiveNumber(packageDetails.length, "length");
  const width = toPositiveNumber(packageDetails.width, "width");
  const height = toPositiveNumber(packageDetails.height, "height");

  const valueInRupees = Number(orderValue);

  if (!Number.isFinite(valueInRupees) || valueInRupees < 0) {
    throw new ApiError(400, "Invalid order value.");
  }

  const payload = {
    pickupPincode: pickup,
    deliveryPincode: delivery,
    paymentMode,
    packages: [
      {
        weight: Math.ceil(weightKg * 1000),
        length,
        width,
        height,
      },
    ],
    orderValuePaise: Math.round(valueInRupees * 100),
  };

  const response = await nimbuspostService.checkServiceability(payload);

  return normalizeNimbusRates(response);
};

export default {
  getNimbusPostRates,
};
