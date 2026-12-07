import axios from "axios";
import ApiError from "../../../../utils/ApiError.js";

const nimbuspostClient = axios.create({
  baseURL: process.env.NIMBUSPOST_BASE_URL || "https://api-v2.nimbuspost.com",
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

const checkCredentials = () => {
  const apiKey = process.env.NIMBUSPOST_API_KEY;
  const apiSecret = process.env.NIMBUSPOST_API_SECRET;

  if (!apiKey || !apiSecret) {
    throw new ApiError(500, "NimbusPost API credentials are not configured.");
  }

  return { apiKey, apiSecret };
};

const checkServiceability = async (payload) => {
  const { apiKey, apiSecret } = checkCredentials();

  try {
    const { data } = await nimbuspostClient.post("/v2/serviceability", payload, {
      headers: {
        "x-api-key": apiKey,
        "x-api-secret": apiSecret,
      },
    });

    if (!data?.success || !data?.data) {
      throw new ApiError(502, data?.error?.detail || "NimbusPost rate check failed.");
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    const status = error.response?.status;
    const detail =
      error.response?.data?.error?.detail || error.response?.data?.message || error.message;

    if (status === 401) {
      throw new ApiError(502, "NimbusPost authentication failed. Check your API credentials.");
    }

    if (status === 429) {
      throw new ApiError(429, "NimbusPost rate limit reached. Please try again shortly.");
    }

    if (status === 400) {
      throw new ApiError(400, detail);
    }

    console.error("NimbusPost API error:", {
      status,
      detail,
    });

    throw new ApiError(502, "Unable to fetch shipping rates from NimbusPost.");
  }
};

export default {
  checkServiceability,
};
