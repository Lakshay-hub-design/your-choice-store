import api from "@/lib/axios";

export const getAdminOrders = async (filters = {}) => {
  const response = await api.get("/admin/orders", {
    params: filters,
  });

  return response.data?.data;
};

export const getAdminOrderById = async (orderId) => {
  const response = await api.get(`/admin/orders/${orderId}`);

  return response.data?.data;
};

export const updateAdminOrderStatus = async (orderId, status) => {
  const response = await api.patch(`/admin/orders/${orderId}/status`, {
    status,
  });

  return response.data?.data;
};

export const cancelAdminOrder = async (orderId, reason) => {
  const response = await api.patch(`/admin/orders/${orderId}/cancel`, {
    reason,
  });

  return response.data?.data;
};

export const schedulePickup = async (orderId, pickupDate) => {
  const response = await api.patch(`/admin/orders/${orderId}/pickup`, {
    pickupDate: pickupDate || null,
  });

  return response.data.data;
};

export const trackShipment = async (orderId) => {
  const response = await api.post(`/admin/orders/${orderId}/tracking/refresh`);

  return response.data?.data;
};

export const updatePorterTracking = async (orderId, updates) => {
  const response = await api.patch(`/admin/orders/${orderId}/shipping/porter/tracking`, updates);

  return response.data?.data;
};

export const bookSelectedShipping = async (orderId, provider, courierId) => {
  const response = await api.post(`/admin/orders/${orderId}/shipping/book`, {
    provider,
    courierId,
  });

  return response.data?.data;
};

export const getShippingOptions = async (orderId) => {
  const response = await api.get(`/admin/orders/${orderId}/shipping/options`);

  return response.data?.data;
};

export const selectShippingProvider = async (orderId, provider, courierId = null) => {
  const response = await api.post(`/admin/orders/${orderId}/shipping/select-provider`, {
    provider,
    courierId,
  });

  return response.data?.data;
};
