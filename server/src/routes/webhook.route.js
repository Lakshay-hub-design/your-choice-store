import express from "express";

import { razorpayWebhook } from "../controllers/order.controller.js";
import { nimbuspostWebhook } from "../controllers/webhook.controller.js";

const router = express.Router();

// Razorpay webhook
router.post(
  "/razorpay",
  express.raw({
    type: "application/json",
    limit: "1mb",
  }),
  razorpayWebhook
);

// NimbusPost webhook
router.post(
  "/nimbuspost",
  express.raw({
    type: "application/json",
    limit: "1mb",
  }),
  nimbuspostWebhook
);

export default router;
