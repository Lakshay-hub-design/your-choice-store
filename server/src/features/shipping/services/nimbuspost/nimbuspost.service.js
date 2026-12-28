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

const createOrder = async (payload) => {
  const { apiKey, apiSecret } = checkCredentials();

  try {
    const { data } = await nimbuspostClient.post("/v2/orders", payload, {
      headers: {
        "x-api-key": apiKey,
        "x-api-secret": apiSecret,
      },
    });

    if (!data?.success || !data?.data?.order_id) {
      throw new ApiError(502, data?.error?.detail || "NimbusPost order creation failed.");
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

    if (status === 400 || status === 422) {
      throw new ApiError(400, detail);
    }

    console.error("NimbusPost order creation error:", {
      status,
      detail,
    });

    throw new ApiError(502, "Unable to create order with NimbusPost.");
  }
};

const bookShipment = async ({ orderId, courierId }) => {
  if (!orderId) {
    throw new Error("NimbusPost order ID is required.");
  }

  if (!courierId) {
    throw new Error("NimbusPost courier ID is required.");
  }

  const { apiKey, apiSecret } = checkCredentials();

  try {
    const { data } = await nimbuspostClient.post(
      "/v2/shipments/book",
      {
        order_id: String(orderId),
        courier_id: String(courierId),
      },
      {
        headers: {
          "x-api-key": apiKey,
          "x-api-secret": apiSecret,
        },
      }
    );

    if (!data?.success || !data?.data?.awb) {
      throw new Error(data?.error?.detail || "NimbusPost courier booking failed.");
    }

    return data;
  } catch (error) {
    const message =
      error.response?.data?.error?.detail ||
      error.response?.data?.message ||
      error.message ||
      "Unable to book NimbusPost courier.";

    throw new Error(message);
  }
};

const trackShipment = async ({ awb }) => {
  if (!awb) {
    throw new ApiError(400, "AWB is required for tracking.");
  }

  const { apiKey, apiSecret } = checkCredentials();

  try {
    const { data } = await nimbuspostClient.get(`/v2/tracking/${encodeURIComponent(awb)}`, {
      headers: {
        "x-api-key": apiKey,
        "x-api-secret": apiSecret,
      },
    });

    if (!data?.success || !data?.data) {
      throw new ApiError(502, data?.error?.detail || "Unable to fetch shipment tracking.");
    }

    return data.data;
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

    if (status === 404) {
      throw new ApiError(404, `No shipment found for AWB: ${awb}`);
    }

    if (status === 429) {
      throw new ApiError(429, "NimbusPost tracking rate limit reached. Please retry later.");
    }

    console.error("NimbusPost tracking error:", {
      status,
      detail,
      awb,
    });

    throw new ApiError(502, "Unable to fetch shipment tracking.");
  }
};

const cancelOrder = async ({ orderId, reason = "" }) => {
  if (!orderId) {
    throw new ApiError(400, "NimbusPost order ID is required.");
  }

  const { apiKey, apiSecret } = checkCredentials();

  try {
    const { data } = await nimbuspostClient.post(
      `/v2/orders/${encodeURIComponent(String(orderId))}/cancel`,
      {
        scope: "order",
        reason: reason || "Store order cancelled",
      },
      {
        headers: {
          "x-api-key": apiKey,
          "x-api-secret": apiSecret,
        },
      }
    );

    if (!data?.success || !data?.data) {
      throw new ApiError(502, data?.error?.detail || "NimbusPost order cancellation failed.");
    }

    return data.data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    const status = error.response?.status;
    const detail =
      error.response?.data?.error?.detail || error.response?.data?.message || error.message;

    console.error("NimbusPost cancellation error:", {
      status,
      detail,
      orderId,
    });

    if (status === 429) {
      throw new ApiError(429, "NimbusPost rate limit reached. Please try again shortly.");
    }

    if (status === 404) {
      throw new ApiError(404, "NimbusPost order was not found.");
    }

    throw new ApiError(
      status === 400 || status === 409 ? status : 502,
      detail || "Unable to cancel NimbusPost order."
    );
  }
};

export default {
  checkServiceability,
  createOrder,
  bookShipment,
  trackShipment,
  cancelOrder,
};
