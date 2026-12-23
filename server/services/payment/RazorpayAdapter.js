// ==================================================
// DESIGN PATTERN: ADAPTER  (Adapter)
// --------------------------------------------------
// Adaptee : the Razorpay Node SDK (razorpay.orders.create,
//           razorpay.payments.fetch, razorpay.payments.capture, ...)
// Target  : our PaymentGateway interface (createOrder, fetchPayment, ...)
//
// RazorpayAdapter converts calls in our app's format into Razorpay SDK
// calls. It is used by the Razorpay order routes in
// routes/purchaseRequests.js and by routes/razorpayWebhook.js.
// ==================================================
const crypto = require('crypto');
const PaymentGateway = require('./PaymentGateway');

// Constant-time comparison of two hex signatures.
const hexSignaturesMatch = (receivedHex, expectedHex) => {
  const received = Buffer.from(receivedHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');

  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
};

class RazorpayAdapter extends PaymentGateway {
  constructor(razorpayClient) {
    super();
    this.client = razorpayClient; // the adaptee (Razorpay SDK instance)
  }

  // Our format { amountPaise, ... }  ->  Razorpay format { amount, ... }
  createOrder({ amountPaise, currency, receipt, notes }) {
    return this.client.orders.create({
      amount: amountPaise,
      currency,
      receipt,
      notes
    });
  }

  fetchPayment(paymentId) {
    return this.client.payments.fetch(paymentId);
  }

  capturePayment(paymentId, amountPaise, currency) {
    return this.client.payments.capture(paymentId, amountPaise, currency);
  }

  fetchOrderPayments(orderId) {
    return this.client.orders.fetchPayments(orderId);
  }

  // Checkout signature sent by the buyer's browser:
  // HMAC_SHA256(order_id + "|" + payment_id, key_secret)
  static verifyPaymentSignature({ orderId, paymentId, signature }) {
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    return hexSignaturesMatch(signature, expectedSignature);
  }

  // Webhook signature: HMAC_SHA256(raw request body, webhook_secret)
  static verifyWebhookSignature(rawBody, signature, webhookSecret) {
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    return hexSignaturesMatch(signature, expectedSignature);
  }
}

module.exports = RazorpayAdapter;
