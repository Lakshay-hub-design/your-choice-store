import crypto from "crypto";

const verifyNimbusPostWebhookSignature = ({ rawBody, signature }) => {
  if (!Buffer.isBuffer(rawBody) || !signature) {
    return false;
  }

  const secret = process.env.NIMBUSPOST_WEBHOOK_SECRET;

  if (!secret) {
    throw new Error("NIMBUSPOST_WEBHOOK_SECRET is not configured.");
  }

  const expectedSignature =
    "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  const receivedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");

  if (receivedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
};

export default verifyNimbusPostWebhookSignature;
