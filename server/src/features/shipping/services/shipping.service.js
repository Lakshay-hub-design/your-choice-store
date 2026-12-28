import ApiError from "../../../utils/ApiError.js";

import nimbuspostService from "./nimbuspost/nimbuspost.service.js";
import nimbuspostRatesService from "./nimbuspost/nimbuspostRates.service.js";
import Product from "../../../models/Product.js";
import Order from "../../../models/Order.js";

import {
  SHIPMENT_STATUS,
  SHIPMENT_PROVIDER,
  PROVIDER_SELECTION_STATUS,
} from "../../../models/Order.js";

import { USER_ROLES } from "../../../constants/roles.js";

import { updateOrderStatusFromShipment } from "./shipmentStatus.service.js";

const calculatePackage = ({ cart, products }) => {
  if (!cart?.items?.length) {
    throw new ApiError(400, "Cart is empty.");
  }

  if (!Array.isArray(products) || products.length === 0) {
    throw new ApiError(400, "Product information is unavailable.");
  }

  const productMap = new Map(products.map((product) => [product._id.toString(), product]));

  let totalWeight = 0;
  let maxLength = 0;
  let maxBreadth = 0;
  let totalHeight = 0;

  for (const cartItem of cart.items) {
    const productId = (cartItem.product?._id || cartItem.product)?.toString();

    if (!productId) {
      throw new ApiError(400, "Invalid product in shipment items.");
    }

    const product = productMap.get(productId);

    if (!product) {
      throw new ApiError(400, "One or more products in your cart are unavailable.");
    }

    const quantity = Number(cartItem.quantity);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ApiError(400, `Invalid quantity for ${product.name || "product"}.`);
    }

    const weight = Number(product.shipping?.weight);
    const length = Number(product.shipping?.dimensions?.length);
    const breadth = Number(product.shipping?.dimensions?.breadth);
    const height = Number(product.shipping?.dimensions?.height);

    const validShippingDetails = [weight, length, breadth, height].every(
      (value) => Number.isFinite(value) && value > 0
    );

    if (!validShippingDetails) {
      throw new ApiError(
        400,
        `Valid shipping weight and dimensions are required for ${product.name || "product"}.`
      );
    }

    totalWeight += weight * quantity;
    maxLength = Math.max(maxLength, length);
    maxBreadth = Math.max(maxBreadth, breadth);
    totalHeight += height * quantity;
  }

  if (
    !Number.isFinite(totalWeight) ||
    !Number.isFinite(maxLength) ||
    !Number.isFinite(maxBreadth) ||
    !Number.isFinite(totalHeight)
  ) {
    throw new ApiError(400, "Invalid combined package dimensions.");
  }

  // Minimum billable package weight: 500 grams.
  const chargeableWeight = Math.max(totalWeight, 0.5);

  const packageDetails = {
    weight: Number(chargeableWeight.toFixed(3)),
    length: Number(maxLength.toFixed(2)),
    breadth: Number(maxBreadth.toFixed(2)),
    height: Number(totalHeight.toFixed(2)),
  };

  if (Object.values(packageDetails).some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new ApiError(400, "Invalid calculated package details.");
  }

  return packageDetails;
};

const isAjmerLocalOrder = (address) => {
  const city = String(address?.city || "")
    .trim()
    .toLowerCase();

  const state = String(address?.state || "")
    .trim()
    .toLowerCase();

  return ["ajmer", "ajmer city"].includes(city) && state === "rajasthan";
};

const normalizeLocation = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const getShippingZone = (address) => {
  const city = normalizeLocation(address?.city);
  const state = normalizeLocation(address?.state);

  if (city === "ajmer" && state === "rajasthan") {
    return {
      zone: "AJMER_LOCAL",
      fee: 49,
    };
  }

  if (state === "rajasthan") {
    return {
      zone: "RAJASTHAN",
      fee: 59,
    };
  }

  const nearbyStates = [
    "gujarat",
    "haryana",
    "punjab",
    "delhi",
    "nct of delhi",
    "national capital territory of delhi",
    "uttar pradesh",
    "madhya pradesh",
  ];

  if (nearbyStates.includes(state)) {
    return {
      zone: "NEARBY_STATES",
      fee: 59,
    };
  }

  return {
    zone: "REST_OF_INDIA",
    fee: 69,
  };
};

const getShippingOptionsForOrder = async ({ orderId }) => {
  const order = await Order.findById(orderId).select("shippingAddress shipment");

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  if (order.shipment?.awbCode) {
    throw new ApiError(400, "Courier has already been assigned to this order.");
  }

  const isLocal = isAjmerLocalOrder(order.shippingAddress);

  let nimbuspost;

  try {
    const result = await getNimbusPostAvailableCouriersForOrder({ orderId });

    nimbuspost = {
      available: true,
      couriers: result.couriers,
      excluded: result.excluded,
      package: result.package,
      requestId: result.requestId,
      error: null,
    };
  } catch (error) {
    nimbuspost = {
      available: false,
      couriers: [],
      error: error.message || "NimbusPost rate check failed.",
    };
  }

  return {
    orderId,
    deliveryType: isLocal ? "LOCAL" : "NATIONAL",

    providers: {
      nimbuspost,

      porter: {
        available: isLocal,
        bookingMode: isLocal ? "MANUAL" : null,
        estimatedCharge: null,
        message: isLocal
          ? "Manual booking through the Porter app."
          : "Porter local delivery is not available for this destination.",
      },
    },
  };
};

const buildNimbusPostOrderPayload = ({ order, user, packageDetails }) => {
  if (!order || !user || !packageDetails) {
    throw new ApiError(400, "Order, customer and package details are required.");
  }

  const warehouseId = process.env.NIMBUSPOST_WAREHOUSE_ID;

  if (!warehouseId) {
    throw new ApiError(500, "NimbusPost warehouse ID is not configured.");
  }

  const address = order.shippingAddress;

  if (!address) {
    throw new ApiError(400, "Customer delivery address is missing.");
  }

  // Validate customer phone number.
  const phone = String(address.phone || "").replace(/\D/g, "");

  if (!/^\d{10}$/.test(phone)) {
    throw new ApiError(400, "A valid 10-digit customer phone number is required.");
  }

  // Validate delivery pincode.
  const pincode = String(address.postalCode || "").trim();

  if (!/^\d{6}$/.test(pincode)) {
    throw new ApiError(400, "A valid 6-digit delivery pincode is required.");
  }

  const paymentMode = order.paymentMethod === "COD" ? "cod" : "prepaid";

  // Map saved order items.
  if (!Array.isArray(order.items) || order.items.length === 0) {
    throw new ApiError(400, "Order must contain at least one item.");
  }

  const items = order.items.map((item) => {
    const price = Number(item.price);
    const quantity = Number(item.quantity);

    if (!Number.isFinite(price) || price <= 0) {
      throw new ApiError(400, `Invalid price for ${item.name || "order item"}.`);
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ApiError(400, `Invalid quantity for ${item.name || "order item"}.`);
    }

    return {
      name: item.name,
      qty: quantity,
      price,
      ...(item.sku ? { sku: item.sku } : {}),
    };
  });

  // Validate saved pricing.
  const itemsTotal = Number(order.pricing?.itemsTotal);
  const shippingFee = Number(order.pricing?.shippingFee || 0);
  const grandTotal = Number(order.pricing?.grandTotal);

  if (
    !Number.isFinite(itemsTotal) ||
    !Number.isFinite(shippingFee) ||
    !Number.isFinite(grandTotal) ||
    itemsTotal < 0 ||
    shippingFee < 0 ||
    grandTotal <= 0
  ) {
    throw new ApiError(400, "Invalid order pricing information.");
  }

  // Verify that the saved item prices match the saved order total.
  const calculatedItemsTotal = items.reduce((total, item) => total + item.price * item.qty, 0);

  if (Math.abs(calculatedItemsTotal - itemsTotal) > 0.01) {
    throw new ApiError(400, "Order item prices do not match the saved order total.");
  }

  const expectedGrandTotal = Number((itemsTotal + shippingFee).toFixed(2));

  if (Math.abs(expectedGrandTotal - grandTotal) > 0.01) {
    throw new ApiError(400, "Order grand total does not match its pricing breakdown.");
  }

  const addressLine = [address.houseNumber, address.formattedAddress]
    .filter(Boolean)
    .join(", ")
    .trim();

  if (!addressLine) {
    throw new ApiError(400, "Customer delivery address is incomplete.");
  }

  if (!address.fullName || !address.city || !address.state) {
    throw new ApiError(400, "Customer delivery address is incomplete.");
  }

  const payload = {
    order_number: String(order.orderNumber),
    order_type: "b2c",
    payment_mode: paymentMode,

    warehouse_id: warehouseId,

    shipping_address: {
      name: address.fullName,
      ...(user.email ? { email: user.email } : {}),
      address: addressLine,
      ...(address.landmark ? { address_opt: address.landmark } : {}),
      pincode: Number(pincode),
      city: address.city,
      state: address.state,
      country: address.country || "India",
      phone: Number(phone),
    },

    items,

    package: {
      weight: packageDetails.weight,
      length: packageDetails.length,
      width: packageDetails.breadth,
      height: packageDetails.height,
    },

    ...(shippingFee > 0
      ? {
          org_charges: {
            shipping_charges: shippingFee,
          },
        }
      : {}),

    ...(paymentMode === "cod"
      ? {
          order_collectable_amount: grandTotal,
        }
      : {}),
  };

  return payload;
};

const createNimbusPostOrderForOrder = async ({ order, user }) => {
  if (!order?._id) {
    throw new ApiError(400, "A valid order is required.");
  }

  if (!user) {
    throw new ApiError(400, "Customer information is required.");
  }

  const orderId = order._id;

  if (order.shipment?.provider !== SHIPMENT_PROVIDER.NIMBUSPOST) {
    throw new ApiError(409, "NimbusPost is not selected for this order.");
  }

  if (order.shipment?.nimbuspostOrderId) {
    return {
      alreadyCreated: true,
      orderId: order.shipment.nimbuspostOrderId,
      order,
    };
  }

  if (order.shipment?.awbCode || order.shipment?.nimbuspostAwb) {
    throw new ApiError(409, "Shipment has already been booked.");
  }

  if (!Array.isArray(order.items) || order.items.length === 0) {
    throw new ApiError(400, "Order must contain at least one item.");
  }

  // Build package details before acquiring the creation lock.
  const productIds = order.items.map((item) => item.product);

  const products = await Product.find({
    _id: { $in: productIds },
  }).select("_id name shipping");

  const packageDetails = calculatePackage({
    cart: {
      items: order.items.map((item) => ({
        product: item.product,
        quantity: item.quantity,
      })),
    },
    products,
  });

  const payload = buildNimbusPostOrderPayload({
    order,
    user,
    packageDetails,
  });

  // Atomically claim NimbusPost order creation.
  const lockedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      "shipment.provider": SHIPMENT_PROVIDER.NIMBUSPOST,
      "shipment.nimbuspostOrderId": { $in: ["", null] },
      "shipment.awbCode": { $in: ["", null] },
      "shipment.nimbuspostAwb": { $in: ["", null] },
      "shipment.currentStatus": { $ne: SHIPMENT_STATUS.CREATING },
      "shipment.selectionStatus": PROVIDER_SELECTION_STATUS.SELECTED,
    },
    {
      $set: {
        "shipment.currentStatus": SHIPMENT_STATUS.CREATING,
        "shipment.failureReason": "",
      },
    },
    {
      new: true,
    }
  );

  if (!lockedOrder) {
    const latestOrder = await Order.findById(orderId);

    if (!latestOrder) {
      throw new ApiError(404, "Order not found.");
    }

    if (latestOrder.shipment?.nimbuspostOrderId) {
      return {
        alreadyCreated: true,
        orderId: latestOrder.shipment.nimbuspostOrderId,
        order: latestOrder,
      };
    }

    if (latestOrder.shipment?.currentStatus === SHIPMENT_STATUS.CREATING) {
      throw new ApiError(
        409,
        "NimbusPost order creation is already in progress or its previous result is uncertain. Check NimbusPost before retrying."
      );
    }

    throw new ApiError(
      409,
      "Unable to start NimbusPost order creation. Verify the provider selection and order status."
    );
  }

  // Do not automatically release the lock after an uncertain API result.
  let response;

  try {
    response = await nimbuspostService.createOrder(payload);
  } catch (error) {
    await Order.updateOne(
      {
        _id: orderId,
        "shipment.currentStatus": SHIPMENT_STATUS.CREATING,
      },
      {
        $set: {
          "shipment.failureReason":
            error.message ||
            "NimbusPost order creation result is uncertain. Verify the order in NimbusPost before retrying.",
        },
      }
    );

    throw new ApiError(
      502,
      "NimbusPost order creation could not be confirmed. Check the NimbusPost dashboard before retrying."
    );
  }

  const nimbuspostOrderId = response?.data?.order_id;

  if (!nimbuspostOrderId) {
    await Order.updateOne(
      {
        _id: orderId,
        "shipment.currentStatus": SHIPMENT_STATUS.CREATING,
      },
      {
        $set: {
          "shipment.failureReason":
            "NimbusPost response did not contain an order ID. Verify the order in NimbusPost before retrying.",
        },
      }
    );

    throw new ApiError(
      502,
      "NimbusPost did not return an order ID. Check NimbusPost before retrying."
    );
  }

  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      "shipment.currentStatus": SHIPMENT_STATUS.CREATING,
      "shipment.nimbuspostOrderId": { $in: ["", null] },
    },
    {
      $set: {
        "shipment.nimbuspostOrderId": String(nimbuspostOrderId),
        "shipment.currentStatus": SHIPMENT_STATUS.CREATED,
        "shipment.failureReason": "",
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!updatedOrder) {
    throw new ApiError(
      500,
      "NimbusPost created the order, but its ID could not be saved. Reconcile this order before retrying."
    );
  }

  return {
    alreadyCreated: false,
    orderId: String(nimbuspostOrderId),
    response,
    order: updatedOrder,
  };
};

const bookNimbusPostShipmentForOrder = async ({ orderId }) => {
  if (!orderId) {
    throw new ApiError(400, "Order ID is required.");
  }

  const order = await Order.findById(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const shipment = order.shipment;

  if (shipment?.provider !== SHIPMENT_PROVIDER.NIMBUSPOST) {
    throw new ApiError(400, "NimbusPost is not selected for this order.");
  }

  if (!shipment.nimbuspostOrderId) {
    throw new ApiError(400, "NimbusPost order has not been created yet.");
  }

  const isCancelled = shipment.currentStatus === SHIPMENT_STATUS.CANCELLED;

  if (!isCancelled && (shipment.awbCode || shipment.nimbuspostAwb)) {
    throw new ApiError(409, "Shipment has already been booked.");
  }

  if (!isCancelled && shipment.currentStatus !== SHIPMENT_STATUS.CREATED) {
    throw new ApiError(409, "NimbusPost order is not ready for courier booking.");
  }

  const courierId = shipment.selectedCourierId;

  if (!courierId) {
    throw new ApiError(400, "No NimbusPost courier has been selected.");
  }

  // Atomic booking lock:
  // - CREATED: first booking, with no existing AWB.
  // - CANCELLED: rebooking, old AWB may still exist.
  const lockedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      "shipment.provider": SHIPMENT_PROVIDER.NIMBUSPOST,
      "shipment.selectionStatus": {
        $in: [PROVIDER_SELECTION_STATUS.SELECTED, PROVIDER_SELECTION_STATUS.BOOKED],
      },
      "shipment.currentStatus": {
        $in: [SHIPMENT_STATUS.CREATED, SHIPMENT_STATUS.CANCELLED],
      },
      "shipment.nimbuspostOrderId": shipment.nimbuspostOrderId,
      "shipment.selectedCourierId": courierId,
      $or: [
        {
          "shipment.currentStatus": SHIPMENT_STATUS.CANCELLED,
        },
        {
          "shipment.currentStatus": SHIPMENT_STATUS.CREATED,
          "shipment.awbCode": { $in: ["", null] },
          "shipment.nimbuspostAwb": { $in: ["", null] },
        },
      ],
    },
    {
      $set: {
        "shipment.selectionStatus": PROVIDER_SELECTION_STATUS.BOOKING_IN_PROGRESS,
        "shipment.failureReason": "",
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!lockedOrder) {
    throw new ApiError(409, "Booking is already in progress or the shipment has changed.");
  }

  let response;

  try {
    response = await nimbuspostService.bookShipment({
      orderId: shipment.nimbuspostOrderId,
      courierId,
    });
  } catch (error) {
    await Order.updateOne(
      {
        _id: orderId,
        "shipment.selectionStatus": PROVIDER_SELECTION_STATUS.BOOKING_IN_PROGRESS,
      },
      {
        $set: {
          "shipment.failureReason": error.message || "NimbusPost booking result is uncertain.",
        },
      }
    );

    throw new ApiError(
      502,
      "NimbusPost booking could not be confirmed. Check the NimbusPost dashboard before retrying."
    );
  }

  const booking = response?.data;
  const newAwb = String(booking?.awb || "").trim();

  if (!newAwb) {
    await Order.updateOne(
      {
        _id: orderId,
        "shipment.selectionStatus": PROVIDER_SELECTION_STATUS.BOOKING_IN_PROGRESS,
      },
      {
        $set: {
          "shipment.failureReason":
            "NimbusPost response did not contain an AWB. Verify booking status in NimbusPost.",
        },
      }
    );

    throw new ApiError(
      502,
      "NimbusPost did not return an AWB. Verify the booking in your NimbusPost dashboard."
    );
  }

  const rawProviderCost = booking.price?.total ?? shipment.providerCost;

  const providerCost = Number(rawProviderCost);

  if (!Number.isFinite(providerCost) || providerCost < 0) {
    await Order.updateOne(
      {
        _id: orderId,
        "shipment.selectionStatus": PROVIDER_SELECTION_STATUS.BOOKING_IN_PROGRESS,
      },
      {
        $set: {
          "shipment.failureReason":
            "NimbusPost returned an invalid booking price. Verify the booking before retrying.",
        },
      }
    );

    throw new ApiError(
      502,
      "NimbusPost returned an invalid booking price. Verify the booking in NimbusPost."
    );
  }

  // Re-read the locked document to preserve the latest data.
  const latestOrder = await Order.findOne({
    _id: orderId,
    "shipment.selectionStatus": PROVIDER_SELECTION_STATUS.BOOKING_IN_PROGRESS,
  });

  if (!latestOrder) {
    throw new ApiError(
      409,
      "Booking lock was lost. Verify the NimbusPost booking before retrying."
    );
  }

  const latestShipment = latestOrder.shipment;

  const oldAwb = String(latestShipment.awbCode || latestShipment.nimbuspostAwb || "").trim();

  // Preserve old booking before replacing its current AWB.
  if (
    oldAwb &&
    oldAwb !== newAwb &&
    !(latestShipment.bookingHistory || []).some((item) => item.awbCode === oldAwb)
  ) {
    latestShipment.bookingHistory.push({
      awbCode: oldAwb,
      courierName: latestShipment.courierName || "",
      courierId: latestShipment.selectedCourierId || "",
      providerCost: latestShipment.providerCost,
      status: "CANCELLED",
      cancelledAt: new Date(),
    });
  }

  // Save new booking details.
  latestShipment.nimbuspostAwb = newAwb;
  latestShipment.awbCode = newAwb;

  latestShipment.courierName = booking.courier_name || latestShipment.selectedCourierName || "";

  latestShipment.currentStatus = SHIPMENT_STATUS.AWB_ASSIGNED;

  latestShipment.selectionStatus = PROVIDER_SELECTION_STATUS.BOOKED;

  latestShipment.providerCost = providerCost;

  latestShipment.trackingUrl = booking.tracking_url || booking.tracking_short_url || "";

  latestShipment.failureReason = "";

  // Reset fields that belong to the previous shipment.
  latestShipment.pickupScheduledAt = null;
  latestShipment.pickupTokenNumber = "";
  latestShipment.labelUrl = "";
  latestShipment.lastTrackedAt = null;
  latestShipment.estimatedDeliveryAt = null;

  await latestOrder.save();

  return {
    success: true,
    rebooked: Boolean(oldAwb),
    provider: SHIPMENT_PROVIDER.NIMBUSPOST,
    awbCode: newAwb,
    courierName: latestShipment.courierName,
    trackingUrl: latestShipment.trackingUrl,
    providerCost: latestShipment.providerCost,
    order: latestOrder,
    response,
  };
};

/*
 * --------------------------------
 * Get shipping quote
 * --------------------------------
 */

const getShippingQuote = async ({ deliveryAddress, itemsTotal }) => {
  if (!deliveryAddress?.postalCode) {
    throw new ApiError(400, "Delivery postcode is required.");
  }

  if (!deliveryAddress?.city || !deliveryAddress?.state) {
    throw new ApiError(400, "Delivery city and state are required.");
  }

  const orderItemsTotal = Number(itemsTotal);

  if (!Number.isFinite(orderItemsTotal) || orderItemsTotal < 0) {
    throw new ApiError(400, "Invalid order items total.");
  }

  const shippingZone = getShippingZone(deliveryAddress);

  const isFreeShipping = orderItemsTotal >= 1499;

  const shippingFee = isFreeShipping ? 0 : shippingZone.fee;

  return {
    zone: shippingZone.zone,
    shippingCost: shippingFee,
    shippingFee,
    baseShippingFee: shippingZone.fee,
    isFreeShipping,
    freeShippingThreshold: 1499,
    courier: null,
    currency: "INR",
  };
};

const getNimbusPostAvailableCouriersForOrder = async ({ orderId }) => {
  const order = await Order.findById(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  if (order.shipment?.awbCode) {
    throw new ApiError(400, "Courier has already been assigned to this order.");
  }

  const products = await Product.find({
    _id: {
      $in: order.items.map((item) => item.product),
    },
  }).select("_id shipping");

  const packageDetails = calculatePackage({
    cart: {
      items: order.items.map((item) => ({
        product: item.product,
        quantity: item.quantity,
      })),
    },
    products,
  });

  if (!process.env.NIMBUSPOST_PICKUP_POSTCODE) {
    throw new ApiError(500, "NimbusPost pickup pincode is not configured.");
  }

  const response = await nimbuspostRatesService.getRates({
    pickupPincode: process.env.NIMBUSPOST_PICKUP_POSTCODE,

    deliveryPincode: order.shippingAddress.postalCode,

    paymentMode: order.paymentMethod === "COD" ? "cod" : "prepaid",

    packageDetails,

    orderValue: order.pricing.grandTotal,
  });

  return {
    provider: "NIMBUSPOST",

    couriers: response.couriers,

    excluded: response.excluded,

    package: packageDetails,

    requestId: response.requestId,
  };
};

const selectShippingProviderForOrder = async ({ orderId, provider, courierId, adminUserId }) => {
  const normalizedProvider = String(provider || "")
    .trim()
    .toUpperCase();

  const allowedProviders = [SHIPMENT_PROVIDER.NIMBUSPOST, SHIPMENT_PROVIDER.PORTER];

  if (!allowedProviders.includes(normalizedProvider)) {
    throw new ApiError(400, "Invalid shipping provider.");
  }

  const order = await Order.findById(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const shipment = order.shipment;

  // Prevent changing provider after a shipment has been booked.
  if (
    shipment?.awbCode ||
    shipment?.nimbuspostAwb ||
    shipment?.currentStatus === SHIPMENT_STATUS.PICKED_UP ||
    shipment?.currentStatus === SHIPMENT_STATUS.SHIPPED ||
    shipment?.currentStatus === SHIPMENT_STATUS.IN_TRANSIT ||
    shipment?.currentStatus === SHIPMENT_STATUS.OUT_FOR_DELIVERY ||
    shipment?.currentStatus === SHIPMENT_STATUS.DELIVERED
  ) {
    throw new ApiError(400, "Shipping provider cannot be changed after shipment booking.");
  }

  const selectionStatus = shipment?.selectionStatus || PROVIDER_SELECTION_STATUS.LEGACY;

  const canSelectProvider = [
    PROVIDER_SELECTION_STATUS.LEGACY,
    PROVIDER_SELECTION_STATUS.PENDING,
    PROVIDER_SELECTION_STATUS.SELECTED,
    PROVIDER_SELECTION_STATUS.PICKUP_CANCELLED,
  ].includes(selectionStatus);

  if (!canSelectProvider) {
    throw new ApiError(409, "A shipping provider has already been selected for this order.");
  }

  let selectedCourier = null;
  let providerCost = null;
  let nextSelectionStatus = PROVIDER_SELECTION_STATUS.SELECTED;

  if (normalizedProvider === SHIPMENT_PROVIDER.PORTER) {
    if (!isAjmerLocalOrder(order.shippingAddress)) {
      throw new ApiError(400, "Porter is available only for Ajmer local deliveries.");
    }

    if (courierId) {
      throw new ApiError(400, "Courier ID is not required for manual Porter booking.");
    }

    nextSelectionStatus = PROVIDER_SELECTION_STATUS.MANUAL_BOOKING_REQUIRED;
  }

  if (normalizedProvider === SHIPMENT_PROVIDER.NIMBUSPOST) {
    if (!courierId) {
      throw new ApiError(400, "NimbusPost courier ID is required.");
    }

    const result = await getNimbusPostAvailableCouriersForOrder({ orderId });

    selectedCourier = result.couriers.find(
      (courier) => String(courier.courierId) === String(courierId)
    );

    if (!selectedCourier) {
      throw new ApiError(400, "Selected NimbusPost courier is not available for this order.");
    }

    if (
      !Number.isFinite(Number(selectedCourier.totalCharge)) ||
      Number(selectedCourier.totalCharge) < 0
    ) {
      throw new ApiError(502, "Invalid NimbusPost courier charge.");
    }

    providerCost = Number(selectedCourier.totalCharge);
  }

  /*
   * Atomic update:
   * Only one admin request can select a provider.
   */
  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      "shipment.selectionStatus": {
        $in: [
          PROVIDER_SELECTION_STATUS.LEGACY,
          PROVIDER_SELECTION_STATUS.PENDING,
          PROVIDER_SELECTION_STATUS.SELECTED,
          PROVIDER_SELECTION_STATUS.PICKUP_CANCELLED,
        ],
      },
      "shipment.awbCode": { $in: [null, ""] },
      "shipment.nimbuspostAwb": { $in: [null, ""] },
    },
    {
      $set: {
        "shipment.provider": normalizedProvider,
        "shipment.selectionStatus": nextSelectionStatus,
        "shipment.selectedAt": new Date(),
        "shipment.selectedBy": adminUserId || null,
        "shipment.selectedCourierId": selectedCourier ? String(selectedCourier.courierId) : null,
        "shipment.selectedCourierName": selectedCourier?.courierName || null,
        "shipment.providerCost": providerCost,
        "shipment.failureReason": "",
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!updatedOrder) {
    throw new ApiError(409, "Provider selection failed. The order may have already been updated.");
  }

  return {
    success: true,
    provider: normalizedProvider,
    selectionStatus: nextSelectionStatus,
    courier: selectedCourier
      ? {
          courierId: selectedCourier.courierId,
          courierName: selectedCourier.courierName,
          providerCost,
        }
      : null,
    order: updatedOrder,
  };
};

const bookSelectedShippingForOrder = async ({ orderId, provider, courierId }) => {
  if (!orderId) {
    throw new ApiError(400, "Order ID is required.");
  }

  const normalizedProvider = String(provider || "")
    .trim()
    .toUpperCase();

  if (![SHIPMENT_PROVIDER.NIMBUSPOST, SHIPMENT_PROVIDER.PORTER].includes(normalizedProvider)) {
    throw new ApiError(400, "Invalid shipping provider.");
  }

  if (normalizedProvider === SHIPMENT_PROVIDER.PORTER) {
    throw new ApiError(
      400,
      "Porter requires manual booking. Complete the booking in the Porter app and update the order manually."
    );
  }

  if (!courierId) {
    throw new ApiError(400, "Courier ID is required.");
  }

  const order = await Order.findById(orderId).populate("user");

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const shipment = order.shipment;

  if (shipment?.provider !== SHIPMENT_PROVIDER.NIMBUSPOST) {
    throw new ApiError(409, "NimbusPost is not selected for this order.");
  }

  if (String(shipment.selectedCourierId || "") !== String(courierId)) {
    throw new ApiError(409, "The selected courier does not match the courier saved on this order.");
  }

  const isCancelled = shipment.currentStatus === SHIPMENT_STATUS.CANCELLED;

  // Existing active booking should not be booked again.
  if (!isCancelled && (shipment.nimbuspostAwb || shipment.awbCode)) {
    return {
      success: true,
      alreadyBooked: true,
      provider: SHIPMENT_PROVIDER.NIMBUSPOST,
      awbCode: shipment.awbCode || shipment.nimbuspostAwb,
      courierName: shipment.courierName,
      trackingUrl: shipment.trackingUrl,
      providerCost: shipment.providerCost,
      order,
    };
  }

  // Normal booking requires SELECTED.
  // Cancelled shipment can be rebooked even if its old selection status is BOOKED.
  if (!isCancelled && shipment.selectionStatus !== PROVIDER_SELECTION_STATUS.SELECTED) {
    throw new ApiError(409, "Select a shipping provider and courier before booking.");
  }

  // Do not create a second NimbusPost order during rebooking.
  if (!shipment.nimbuspostOrderId) {
    await createNimbusPostOrderForOrder({
      order,
      user: order.user,
    });
  }

  await bookNimbusPostShipmentForOrder({ orderId });

  const bookedOrder = await Order.findById(orderId);

  if (!bookedOrder) {
    throw new ApiError(404, "Order not found after NimbusPost booking.");
  }

  return {
    success: true,
    alreadyBooked: false,
    rebooked: isCancelled,
    provider: SHIPMENT_PROVIDER.NIMBUSPOST,
    awbCode: bookedOrder.shipment.awbCode || bookedOrder.shipment.nimbuspostAwb,
    courierName: bookedOrder.shipment.courierName,
    trackingUrl: bookedOrder.shipment.trackingUrl,
    providerCost: bookedOrder.shipment.providerCost,
    order: bookedOrder,
  };
};

const shipmentStatusPriority = {
  [SHIPMENT_STATUS.CREATING]: 0,
  [SHIPMENT_STATUS.CREATED]: 10,
  [SHIPMENT_STATUS.AWB_ASSIGNED]: 20,
  [SHIPMENT_STATUS.PICKUP_SCHEDULED]: 30,
  [SHIPMENT_STATUS.PICKUP_CANCELLED]: 30,
  [SHIPMENT_STATUS.PICKED_UP]: 40,
  [SHIPMENT_STATUS.SHIPPED]: 50,
  [SHIPMENT_STATUS.IN_TRANSIT]: 60,
  [SHIPMENT_STATUS.OUT_FOR_DELIVERY]: 70,
  [SHIPMENT_STATUS.DELIVERED]: 80,
  [SHIPMENT_STATUS.RTO]: 90,
  [SHIPMENT_STATUS.CANCELLED]: 100,
};

const shouldUpdateShipmentStatus = (currentStatus, incomingStatus) => {
  if (!incomingStatus) return false;

  if (!currentStatus || currentStatus === SHIPMENT_STATUS.FAILED) {
    return true;
  }

  const terminalStatuses = [
    SHIPMENT_STATUS.DELIVERED,
    SHIPMENT_STATUS.RTO,
    SHIPMENT_STATUS.CANCELLED,
  ];

  if (terminalStatuses.includes(currentStatus)) {
    return false;
  }

  const currentPriority = shipmentStatusPriority[currentStatus] ?? 0;
  const incomingPriority = shipmentStatusPriority[incomingStatus] ?? 0;

  return incomingPriority >= currentPriority;
};

// Convert NimbusPost shipment status text into our internal statuses.
const mapNimbusPostStatus = (status = "") => {
  const normalized = String(status).toLowerCase().replace(/[_-]/g, " ").replace(/\s+/g, " ").trim();

  if (!normalized) return null;

  // RTO must be checked before delivered.
  if (
    normalized === "rto" ||
    normalized.includes("return to origin") ||
    normalized.includes("rto initiated") ||
    normalized.includes("rto delivered") ||
    normalized.includes("return initiated") ||
    normalized.includes("return delivered")
  ) {
    return SHIPMENT_STATUS.RTO;
  }

  if (normalized.includes("pickup cancelled") || normalized.includes("pickup canceled")) {
    return SHIPMENT_STATUS.PICKUP_CANCELLED;
  }

  if (normalized === "cancelled" || normalized === "canceled") {
    return SHIPMENT_STATUS.CANCELLED;
  }

  if (
    normalized.includes("pickup scheduled") ||
    normalized.includes("pickup generated") ||
    normalized.includes("pickup requested")
  ) {
    return SHIPMENT_STATUS.PICKUP_SCHEDULED;
  }

  if (
    normalized === "picked" ||
    normalized.includes("picked up") ||
    normalized.includes("shipment picked")
  ) {
    return SHIPMENT_STATUS.PICKED_UP;
  }

  if (normalized.includes("out for delivery") || normalized.includes("out for doorstep delivery")) {
    return SHIPMENT_STATUS.OUT_FOR_DELIVERY;
  }

  if (normalized.includes("delivered")) {
    return SHIPMENT_STATUS.DELIVERED;
  }

  if (normalized.includes("in transit") || normalized.includes("transit")) {
    return SHIPMENT_STATUS.IN_TRANSIT;
  }

  if (normalized === "shipped") {
    return SHIPMENT_STATUS.SHIPPED;
  }

  if (normalized === "booked" || normalized === "awb assigned" || normalized === "manifested") {
    return SHIPMENT_STATUS.AWB_ASSIGNED;
  }

  return null;
};

// Normalize the NimbusPost tracking response.
const extractNimbusPostTrackingData = (data) => {
  if (!data) {
    throw new ApiError(502, "NimbusPost returned empty tracking data.");
  }

  const scans = Array.isArray(data.scans) ? data.scans : [];

  const latest = data.latest || scans[0] || null;

  const trackingUrl = data.tracking_url || data.tracking_short_url || "";

  const estimatedDeliveryAt = parseDate(data.shipment?.edd || data.edd);

  const events = scans
    .map((scan) => {
      const status = String(scan.status || "").trim();

      const description = String(scan.remark || scan.message || scan.status || "").trim();

      const timestamp = parseDate(scan.timestamp || scan.eventTime);

      if (!status && !description) {
        return null;
      }

      return {
        status: status || description,
        description: description || status,
        location: String(scan.location || "").trim(),
        timestamp,
      };
    })
    .filter(Boolean);

  // Use latest separately if the API did not include it in scans.
  if (latest) {
    const latestTimestamp = parseDate(latest.eventTime || latest.timestamp);

    const latestEvent = {
      status: String(latest.shipStatus || latest.status || "").trim(),

      description: String(
        latest.message || latest.remark || latest.shipStatus || latest.status || ""
      ).trim(),

      location: String(latest.location || "").trim(),

      timestamp: latestTimestamp,
    };

    const latestAlreadyExists = events.some(
      (event) =>
        event.status === latestEvent.status &&
        event.location === latestEvent.location &&
        event.timestamp?.getTime?.() === latestEvent.timestamp?.getTime?.()
    );

    if ((latestEvent.status || latestEvent.description) && !latestAlreadyExists) {
      events.push(latestEvent);
    }
  }

  const statusText = latest?.shipStatus || latest?.status || "";

  return {
    status: statusText,
    shipmentStatus: mapNimbusPostStatus(statusText),
    trackingUrl,
    estimatedDeliveryAt,
    events,
  };
};

const trackOrderShipment = async ({ orderId }) => {
  if (!orderId) {
    throw new ApiError(400, "Order ID is required.");
  }

  const order = await Order.findById(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  if (order.shipment?.provider !== SHIPMENT_PROVIDER.NIMBUSPOST) {
    throw new ApiError(400, "NimbusPost is not the selected shipping provider for this order.");
  }

  const awbCode = order.shipment?.nimbuspostAwb || order.shipment?.awbCode;

  if (!awbCode) {
    throw new ApiError(400, "AWB has not been assigned to this shipment.");
  }

  // Fetch tracking directly from NimbusPost.
  const response = await nimbuspostService.trackShipment({
    awb: awbCode,
  });

  const tracking = extractNimbusPostTrackingData(response);

  if (!tracking.shipmentStatus && tracking.events.length === 0) {
    throw new ApiError(502, "NimbusPost did not return any shipment tracking information.");
  }

  // Update shipment status only when the new status is recognized.
  const shipmentStatus = tracking.shipmentStatus;

  if (shipmentStatus && shouldUpdateShipmentStatus(order.shipment.currentStatus, shipmentStatus)) {
    order.shipment.currentStatus = shipmentStatus;

    const latestEvent = tracking.events
      .filter((event) => event.timestamp)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0];

    await updateOrderStatusFromShipment({
      order,
      shipmentStatus,
      changedAt: latestEvent?.timestamp || new Date(),
    });
  }

  // Save tracking refresh time.
  order.shipment.lastTrackedAt = new Date();

  // Save tracking URL when provided by NimbusPost.
  if (tracking.trackingUrl) {
    order.shipment.trackingUrl = tracking.trackingUrl;
  }

  // Save estimated delivery when provided.
  if (tracking.estimatedDeliveryAt) {
    order.shipment.estimatedDeliveryAt = tracking.estimatedDeliveryAt;
  }

  // NimbusPost returns scans newest first.
  // Insert oldest first so the saved timeline is chronological.
  const chronologicalEvents = [...tracking.events].sort(
    (a, b) => (a.timestamp?.getTime() || 0) - (b.timestamp?.getTime() || 0)
  );

  for (const event of chronologicalEvents) {
    addTrackingEvent(order, event);
  }

  await order.save();

  return {
    success: true,
    order,
    tracking,
    response,
  };
};

const parseDate = (value) => {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const addTrackingEvent = (order, event) => {
  if (!event) return;

  if (!Array.isArray(order.shipment.trackingEvents)) {
    order.shipment.trackingEvents = [];
  }

  const exists = order.shipment.trackingEvents.some((existing) => {
    const sameStatus = existing.status === event.status;
    const sameLocation = existing.location === event.location;
    const sameDescription = existing.description === event.description;

    const existingTime = existing.timestamp ? new Date(existing.timestamp).getTime() : null;

    const incomingTime = event.timestamp ? new Date(event.timestamp).getTime() : null;

    if (existingTime !== null && incomingTime !== null) {
      return sameStatus && sameLocation && existingTime === incomingTime;
    }

    // Without timestamps, require the description to match too.
    return sameStatus && sameLocation && sameDescription && existingTime === incomingTime;
  });

  if (!exists) {
    order.shipment.trackingEvents.push(event);
  }
};

const updatePorterTrackingForOrder = async ({ orderId, updates, adminUserId }) => {
  if (!orderId) {
    throw new ApiError(400, "Order ID is required.");
  }

  if (!updates || typeof updates !== "object") {
    throw new ApiError(400, "Porter tracking details are required.");
  }

  const order = await Order.findById(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  if (order.shipment?.provider !== SHIPMENT_PROVIDER.PORTER) {
    throw new ApiError(400, "Porter is not the selected shipping provider for this order.");
  }

  const allowedStatuses = [
    SHIPMENT_STATUS.PICKUP_SCHEDULED,
    SHIPMENT_STATUS.PICKED_UP,
    SHIPMENT_STATUS.SHIPPED,
    SHIPMENT_STATUS.IN_TRANSIT,
    SHIPMENT_STATUS.OUT_FOR_DELIVERY,
    SHIPMENT_STATUS.DELIVERED,
    SHIPMENT_STATUS.RTO,
  ];

  const {
    bookingReference,
    deliveryPartnerName,
    deliveryPartnerPhone,
    vehicleNumber,
    status,
    notes,
  } = updates;

  const hasStatus = status !== undefined && status !== null && status !== "";

  const hasBookingDetails = [
    bookingReference,
    deliveryPartnerName,
    deliveryPartnerPhone,
    vehicleNumber,
    notes,
  ].some((value) => value !== undefined);

  if (!hasStatus && !hasBookingDetails) {
    throw new ApiError(400, "Provide at least one Porter tracking update.");
  }

  let normalizedStatus = null;

  if (hasStatus) {
    normalizedStatus = String(status).trim().toUpperCase();

    if (!allowedStatuses.includes(normalizedStatus)) {
      throw new ApiError(400, `Invalid Porter shipment status: ${normalizedStatus}`);
    }
  }

  const cleanString = (value, fieldName, maxLength = 200) => {
    if (value === undefined) return undefined;

    if (typeof value !== "string") {
      throw new ApiError(400, `${fieldName} must be a string.`);
    }

    const cleaned = value.trim();

    if (cleaned.length > maxLength) {
      throw new ApiError(400, `${fieldName} cannot exceed ${maxLength} characters.`);
    }

    return cleaned;
  };

  const cleanBookingReference = cleanString(bookingReference, "Booking reference");

  const cleanPartnerName = cleanString(deliveryPartnerName, "Delivery partner name");

  const cleanVehicleNumber = cleanString(vehicleNumber, "Vehicle number");

  const cleanNotes = cleanString(notes, "Notes", 1000);

  let cleanPartnerPhone;

  if (deliveryPartnerPhone !== undefined) {
    cleanPartnerPhone = String(deliveryPartnerPhone).replace(/\D/g, "");

    if (cleanPartnerPhone && !/^\d{10}$/.test(cleanPartnerPhone)) {
      throw new ApiError(400, "Delivery partner phone must be a valid 10-digit number.");
    }
  }

  // Prevent shipment status from moving backwards.
  if (
    normalizedStatus &&
    !shouldUpdateShipmentStatus(order.shipment.currentStatus, normalizedStatus)
  ) {
    throw new ApiError(
      409,
      `Shipment status cannot move from ${
        order.shipment.currentStatus || "unknown"
      } to ${normalizedStatus}.`
    );
  }

  const porterDetails = {
    ...(order.shipment.porter?.toObject?.() || order.shipment.porter || {}),
  };

  if (cleanBookingReference !== undefined) {
    porterDetails.bookingReference = cleanBookingReference;
  }

  if (cleanPartnerName !== undefined) {
    porterDetails.deliveryPartnerName = cleanPartnerName;
  }

  if (cleanPartnerPhone !== undefined) {
    porterDetails.deliveryPartnerPhone = cleanPartnerPhone;
  }

  if (cleanVehicleNumber !== undefined) {
    porterDetails.vehicleNumber = cleanVehicleNumber;
  }

  if (cleanNotes !== undefined) {
    porterDetails.notes = cleanNotes;
  }

  // Save the booking time only once.
  if (
    (cleanBookingReference || cleanPartnerName || cleanPartnerPhone || cleanVehicleNumber) &&
    !porterDetails.bookedAt
  ) {
    porterDetails.bookedAt = new Date();
  }

  order.shipment.porter = porterDetails;

  // Once manual booking details are saved, mark the provider as booked.
  if (
    order.shipment.selectionStatus === PROVIDER_SELECTION_STATUS.MANUAL_BOOKING_REQUIRED &&
    (cleanBookingReference || cleanPartnerName || cleanPartnerPhone || cleanVehicleNumber)
  ) {
    order.shipment.selectionStatus = PROVIDER_SELECTION_STATUS.BOOKED;
  }

  if (normalizedStatus) {
    order.shipment.currentStatus = normalizedStatus;

    const changedAt = new Date();

    if (normalizedStatus === SHIPMENT_STATUS.DELIVERED) {
      order.shipment.porter.deliveredAt = changedAt;
    }

    await updateOrderStatusFromShipment({
      order,
      shipmentStatus: normalizedStatus,
      changedAt,
    });

    addTrackingEvent(order, {
      status: normalizedStatus,
      description: cleanNotes || normalizedStatus.replace(/_/g, " "),
      location: "",
      timestamp: changedAt,
    });
  }

  await order.save();

  return {
    success: true,
    provider: SHIPMENT_PROVIDER.PORTER,
    currentStatus: order.shipment.currentStatus,
    porter: order.shipment.porter,
    trackingEvents: order.shipment.trackingEvents,
    order,
  };
};

const getTrackingForOrder = async ({ orderId, user }) => {
  if (!user) {
    throw new ApiError(401, "Authentication is required.");
  }

  const query = {
    _id: orderId,
  };

  if (user.role === USER_ROLES.CUSTOMER) {
    query.user = user._id;
  } else if (user.role !== USER_ROLES.ADMIN) {
    throw new ApiError(403, "You are not authorized to view this shipment.");
  }

  const order = await Order.findOne(query).select("orderNumber orderStatus shipment user").lean();

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  if (!order.shipment) {
    throw new ApiError(404, "Shipment information is not available for this order.");
  }

  return {
    orderId: order._id,
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus,

    shipment: {
      courierName: order.shipment.courierName || null,
      awbCode: order.shipment.awbCode || null,
      currentStatus: order.shipment.currentStatus || null,

      trackingUrl: order.shipment.trackingUrl || null,

      pickupScheduledAt: order.shipment.pickupScheduledAt || null,

      estimatedDeliveryAt: order.shipment.estimatedDeliveryAt || null,

      lastTrackedAt: order.shipment.lastTrackedAt || null,

      trackingEvents: order.shipment.trackingEvents || [],
    },
  };
};

const shippingService = {
  getShippingQuote,
  createNimbusPostOrderForOrder,

  bookNimbusPostShipmentForOrder,

  getNimbusPostAvailableCouriersForOrder,
  getShippingOptionsForOrder,

  selectShippingProviderForOrder,
  bookSelectedShippingForOrder,

  trackOrderShipment,
  updatePorterTrackingForOrder,
  getTrackingForOrder,

  extractNimbusPostTrackingData,
  mapNimbusPostStatus,
  addTrackingEvent,
  shouldUpdateShipmentStatus,
};

export default shippingService;
