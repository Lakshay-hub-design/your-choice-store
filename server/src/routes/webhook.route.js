import express from "express";
import { razorpayWebhook } from "../controllers/order.controller.js";
import { shiprocketTrackingWebhook } from "../controllers/shipment.controller.js";

const router = express.Router();

router.post(
  "/razorpay",
  express.raw({
    type: "application/json",
  }),
  razorpayWebhook
);

router.post(
  "/shipping-events",
  express.json({
    limit: "1mb",
  }),
  shiprocketTrackingWebhook
);

export default router;
