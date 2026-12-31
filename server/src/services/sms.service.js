import logger from "../utils/logger.js";

const sendOTP = async (phone, otp) => {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("SMS provider is not configured for this environment.");
  }

  // Development only. Never log OTPs in production.
  logger.info(`[DEV OTP] Mobile: ${phone}, OTP: ${otp}`);

  return {
    success: true,
    provider: "development",
  };
};

const smsService = {
  sendOTP,
};

export default smsService;
