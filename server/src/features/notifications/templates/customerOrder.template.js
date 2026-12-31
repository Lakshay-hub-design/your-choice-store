const escapeHtml = (value = "") => {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
};

const formatCurrency = (amount) => {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
};

const formatDate = (date) => {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(date || Date.now()));
};

export const buildCustomerOrderEmail = ({ order, customerName, type = "ORDER_PLACED" }) => {
  const isDelivered = type === "ORDER_DELIVERED";

  const title = isDelivered ? "Your Order Has Been Delivered! 🎉" : "Thank You for Your Order! 🛍️";

  const subtitle = isDelivered
    ? "Your order has been successfully delivered. We hope you love your purchase!"
    : "We've received your order and are getting it ready for you.";

  const itemsHtml = order.items
    .map(
      (item) => `
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #eee;">
            <strong>${escapeHtml(item.name)}</strong>
          </td>
          <td align="center" style="padding: 12px 10px; border-bottom: 1px solid #eee;">
            ${Number(item.quantity || 0)}
          </td>
          <td align="right" style="padding: 12px 0; border-bottom: 1px solid #eee;">
            ${formatCurrency(item.subtotal)}
          </td>
        </tr>
      `
    )
    .join("");

  return {
    subject: isDelivered
      ? `Your Order Has Been Delivered - #${order.orderNumber}`
      : `Order Confirmation - #${order.orderNumber}`,

    html: `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        </head>

        <body style="margin:0;padding:0;background:#fff9f5;font-family:Arial,sans-serif;color:#242424;">

          <div style="max-width:600px;margin:30px auto;background:#fff;border:1px solid #ede9e6;border-radius:16px;overflow:hidden;">

            <div style="padding:28px;background:#ff5a5f;color:white;">
              <h1 style="margin:0;font-size:23px;">
                ${title}
              </h1>
              <p style="margin:10px 0 0;font-size:14px;line-height:1.5;">
                ${subtitle}
              </p>
            </div>

            <div style="padding:28px;">

              <p style="font-size:15px;">
                Hi ${escapeHtml(customerName || "there")},
              </p>

              <p style="font-size:14px;line-height:1.6;color:#666;">
                ${
                  isDelivered
                    ? "Thank you for shopping with YC Gifts & Toys. We appreciate your trust!"
                    : "Thank you for choosing YC Gifts & Toys. Here are your order details:"
                }
              </p>

              <div style="padding:16px;background:#fff9f5;border-radius:10px;margin:22px 0;">
                <div style="font-size:12px;color:#999;">ORDER NUMBER</div>
                <div style="font-size:20px;font-weight:bold;margin-top:5px;">
                  #${escapeHtml(order.orderNumber)}
                </div>

                <div style="font-size:12px;color:#999;margin-top:14px;">ORDER DATE</div>
                <div style="font-size:14px;margin-top:5px;">
                  ${formatDate(order.createdAt)}
                </div>
              </div>

              <h3 style="font-size:16px;">Your Order Items</h3>

              <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
                <thead>
                  <tr>
                    <th align="left" style="padding-bottom:10px;color:#777;">PRODUCT</th>
                    <th style="padding-bottom:10px;color:#777;">QTY</th>
                    <th align="right" style="padding-bottom:10px;color:#777;">TOTAL</th>
                  </tr>
                </thead>

                <tbody>
                  ${itemsHtml}
                </tbody>
              </table>

              <div style="margin-top:20px;padding-top:16px;border-top:1px solid #eee;">
                <table width="100%">
                  <tr>
                    <td style="padding:6px 0;color:#777;">Items Total</td>
                    <td align="right">${formatCurrency(order.pricing.itemsTotal)}</td>
                  </tr>

                  <tr>
                    <td style="padding:6px 0;color:#777;">Shipping</td>
                    <td align="right">${formatCurrency(order.pricing.shippingFee)}</td>
                  </tr>

                  ${
                    order.pricing.discount > 0
                      ? `
                        <tr>
                          <td style="padding:6px 0;color:#16a34a;">Discount</td>
                          <td align="right" style="color:#16a34a;">
                            -${formatCurrency(order.pricing.discount)}
                          </td>
                        </tr>
                      `
                      : ""
                  }

                  <tr>
                    <td style="padding-top:14px;font-size:17px;font-weight:bold;">
                      Grand Total
                    </td>
                    <td align="right" style="padding-top:14px;font-size:17px;font-weight:bold;">
                      ${formatCurrency(order.pricing.grandTotal)}
                    </td>
                  </tr>
                </table>
              </div>

              <div style="margin-top:24px;padding:16px;border:1px solid #ede9e6;border-radius:10px;">
                <div style="font-size:12px;color:#999;">PAYMENT METHOD</div>
                <div style="font-weight:bold;margin-top:6px;">
                  ${escapeHtml(order.paymentMethod)}
                </div>
                <div style="font-size:13px;color:#666;margin-top:5px;">
                  Payment Status: ${escapeHtml(order.paymentStatus)}
                </div>
              </div>

              <div style="margin-top:24px;">
                <h3 style="font-size:15px;">Shipping Address</h3>
                <p style="font-size:14px;color:#666;line-height:1.6;">
                  ${escapeHtml(order.shippingAddress?.fullName || customerName)}<br/>
                  ${escapeHtml(order.shippingAddress?.houseNumber)}<br/>
                  ${order.shippingAddress?.landmark ? `${escapeHtml(order.shippingAddress.landmark)}<br/>` : ""}
                  ${escapeHtml(order.shippingAddress?.formattedAddress)}<br/>
                  ${escapeHtml(order.shippingAddress?.city)},
                  ${escapeHtml(order.shippingAddress?.state)} -
                  ${escapeHtml(order.shippingAddress?.postalCode)}<br/>
                  ${escapeHtml(order.shippingAddress?.country)}
                </p>
              </div>

              <p style="margin-top:28px;font-size:14px;line-height:1.6;color:#666;">
                ${
                  isDelivered
                    ? "We hope to see you shop with us again!"
                    : "We'll keep you updated when your order is delivered."
                }
              </p>

            </div>

            <div style="padding:20px;background:#fafafa;border-top:1px solid #eee;text-align:center;font-size:12px;color:#999;">
              YC Gifts & Toys
            </div>

          </div>
        </body>
      </html>
    `,
  };
};
