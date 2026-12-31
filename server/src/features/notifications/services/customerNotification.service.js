import User from "../../../models/User.js";
import { sendEmail } from "../../../services/email.service.js";

import { buildCustomerOrderEmail } from "../templates/customerOrder.template.js";

const sendCustomerNotification = async (order, type) => {
  try {
    const user = await User.findById(order.user).select("fullName email");

    if (!user) {
      console.warn("Customer notification skipped: user not found.", order.orderNumber);
      return;
    }

    if (!user.email) {
      console.log("Customer email notification skipped: no email available.", order.orderNumber);
      return;
    }

    const email = buildCustomerOrderEmail({
      order,
      customerName: order.shippingAddress?.fullName || user.fullName,
      type,
    });

    await sendEmail({
      to: user.email,
      subject: email.subject,
      html: email.html,
    });

    console.log(`Customer ${type} email sent:`, order.orderNumber);
  } catch (error) {
    console.error(`Customer ${type} email failed:`, order.orderNumber, error);
  }
};

export const sendCustomerOrderPlacedNotification = (order) => {
  return sendCustomerNotification(order, "ORDER_PLACED");
};

export const sendCustomerOrderDeliveredNotification = (order) => {
  return sendCustomerNotification(order, "ORDER_DELIVERED");
};
