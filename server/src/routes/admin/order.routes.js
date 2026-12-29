import express from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";

import { USER_ROLES } from "../../constants/roles.js";

import {
  getAdminOrders,
  getAdminOrderById,
  updateAdminOrderStatus,
  cancelAdminOrder,
} from "../../controllers/order.controller.js";

import {
  getNimbusPostAvailableCouriers,
  trackShipment,
  getTracking,
  getShippingOptions,
  selectShippingProvider,
  bookNimbusPostShipment,
  bookSelectedShipping,
  updatePorterTracking,
} from "../../controllers/shipment.controller.js";

const router = express.Router();

// Customer tracking
router.get("/:orderId/tracking", authenticate, getTracking);

// Admin-only routes
router.use(authenticate, authorize(USER_ROLES.ADMIN));

router.get("/", getAdminOrders);

router.get("/:id", getAdminOrderById);

router.patch("/:id/status", updateAdminOrderStatus);

router.patch("/:id/cancel", cancelAdminOrder);

// Shipping options and provider selection
router.get("/:orderId/shipping/nimbuspost/couriers", getNimbusPostAvailableCouriers);

router.get("/:orderId/shipping/options", getShippingOptions);

router.post("/:orderId/shipping/select-provider", selectShippingProvider);

// Shipment booking
router.post("/:orderId/shipping/book", bookSelectedShipping);

router.post("/:orderId/shipping/nimbuspost/book", bookNimbusPostShipment);

// Admin tracking refresh
router.post("/:orderId/tracking/refresh", trackShipment);

// Porter manual tracking update
router.patch("/:orderId/shipping/porter/tracking", updatePorterTracking);

export default router;
