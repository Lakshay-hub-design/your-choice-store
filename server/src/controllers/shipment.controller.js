import ApiError from "../utils/ApiError.js";
import shippingService from "../features/shipping/services/shipping.service.js";
import asyncHandler from "../utils/asyncHandler.js";

const getNimbusPostAvailableCouriers = asyncHandler(async (req, res) => {
  const { orderId } = req.params;

  const result = await shippingService.getNimbusPostAvailableCouriersForOrder({
    orderId,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

const trackShipment = asyncHandler(async (req, res) => {
  const { orderId } = req.params;

  const result = await shippingService.trackOrderShipment({
    orderId,
  });

  res.status(200).json({
    success: true,
    message: "Shipment tracking updated successfully.",
    data: result,
  });
});

const getTracking = asyncHandler(async (req, res) => {
  const { orderId } = req.params;

  const tracking = await shippingService.getTrackingForOrder({
    orderId,
    user: req.user,
  });

  res.status(200).json({
    success: true,
    data: tracking,
  });
});

const getShippingOptions = asyncHandler(async (req, res) => {
  const { orderId } = req.params;

  const result = await shippingService.getShippingOptionsForOrder({
    orderId,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

const selectShippingProvider = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { provider, courierId } = req.body;

  const result = await shippingService.selectShippingProviderForOrder({
    orderId,
    provider,
    courierId,
    adminUserId: req.user?._id,
  });

  res.status(200).json({
    success: true,
    message: "Shipping provider selected successfully.",
    data: result,
  });
});

const bookSelectedShipping = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { provider, courierId } = req.body;

  if (!provider) {
    throw new ApiError(400, "Shipping provider is required.");
  }

  if (provider !== "PORTER" && !courierId) {
    throw new ApiError(400, "Courier ID is required.");
  }

  const result = await shippingService.bookSelectedShippingForOrder({
    orderId,
    provider,
    courierId,
  });

  res.status(200).json({
    success: true,
    message: "Shipment booking process completed.",
    data: result,
  });
});

const bookNimbusPostShipment = asyncHandler(async (req, res) => {
  const { orderId } = req.params;

  const result = await shippingService.bookNimbusPostShipmentForOrder({
    orderId,
  });

  res.status(200).json({
    success: true,
    message: "NimbusPost shipment booked successfully.",
    data: result,
  });
});

const updatePorterTracking = asyncHandler(async (req, res) => {
  const { orderId } = req.params;

  const result = await shippingService.updatePorterTrackingForOrder({
    orderId,
    updates: req.body,
    adminUserId: req.user?._id,
  });

  res.status(200).json({
    success: true,
    message: "Porter tracking updated successfully.",
    data: result,
  });
});

export {
  getNimbusPostAvailableCouriers,
  getShippingOptions,
  trackShipment,
  getTracking,
  selectShippingProvider,
  bookSelectedShipping,
  bookNimbusPostShipment,
  updatePorterTracking,
};
