import crypto from "crypto";

const DIOTP_BASE_URL = "https://api-diotp.diorbit.com/v1";

const getHeaders = () => {
  if (!process.env.DIOTP_API_KEY) {
    throw new Error("DIOTP_API_KEY is not configured");
  }

  return {
    Authorization: `Bearer ${process.env.DIOTP_API_KEY}`,
    "Content-Type": "application/json",
  };
};

const parseResponse = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data?.error?.message || "DiOTP request failed");

    error.statusCode = response.status;
    error.providerCode = data?.error?.code;

    throw error;
  }

  return data;
};

const sendOTP = async (phone) => {
  const response = await fetch(`${DIOTP_BASE_URL}/otp/send`, {
    method: "POST",
    headers: {
      ...getHeaders(),
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({
      to: phone,
      country_code: 91,
      channel: "sms",
      purpose: "signup",
    }),
    signal: AbortSignal.timeout(10000),
  });

  return parseResponse(response);
};

const verifyOTP = async (requestId, code) => {
  const response = await fetch(`${DIOTP_BASE_URL}/otp/verify`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      request_id: requestId,
      code,
    }),
    signal: AbortSignal.timeout(10000),
  });

  return parseResponse(response);
};

export default {
  sendOTP,
  verifyOTP,
};
