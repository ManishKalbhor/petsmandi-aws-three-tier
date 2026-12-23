// ==================================================
// DESIGN PATTERN: ADAPTER  (Target interface)
// --------------------------------------------------
// This is the interface our routes expect from ANY payment gateway.
// Routes only call these methods, so they never depend on a specific
// SDK (Razorpay, Stripe, PayPal...). Each gateway gets its own adapter.
// ==================================================
class PaymentGateway {
  createOrder({ amountPaise, currency, receipt, notes }) { throw new Error('Not implemented'); }

  fetchPayment(paymentId) { throw new Error('Not implemented'); }

  capturePayment(paymentId, amountPaise, currency) { throw new Error('Not implemented'); }

  fetchOrderPayments(orderId) { throw new Error('Not implemented'); }
}

module.exports = PaymentGateway;
