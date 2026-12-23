// ==================================================
// DESIGN PATTERN: FACTORY METHOD
// --------------------------------------------------
// Creator         : PaymentGatewayFactory, declares the factory method
//                   createGateway().
// Concrete Creator: RazorpayGatewayFactory, overrides createGateway() and
//                   decides WHICH object to build (a RazorpayAdapter that
//                   wraps a configured Razorpay SDK client).
// Product         : a PaymentGateway (see PaymentGateway.js).
//
// Routes just call getPaymentGateway() and never use `new Razorpay(...)`.
// To add Stripe later: write StripeAdapter + StripeGatewayFactory and
// register it below. No route code changes.
// ==================================================
const Razorpay = require('razorpay');
const RazorpayAdapter = require('./RazorpayAdapter');

class PaymentGatewayFactory {
  // The factory method: subclasses decide which gateway to create.
  createGateway() {
    throw new Error('createGateway() must be implemented by a subclass.');
  }

  getGateway() {
    return this.createGateway();
  }
}

class RazorpayGatewayFactory extends PaymentGatewayFactory {
  createGateway() {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new Error('Razorpay is not configured.');
    }

    const client = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET
    });

    return new RazorpayAdapter(client);
  }
}

const factories = {
  razorpay: new RazorpayGatewayFactory()
};

// Helper used by routes: getPaymentGateway() -> Razorpay by default.
function getPaymentGateway(provider = 'razorpay') {
  const factory = factories[provider];

  if (!factory) {
    throw new Error(`Unsupported payment provider: ${provider}`);
  }

  return factory.getGateway();
}

module.exports = {
  PaymentGatewayFactory,
  RazorpayGatewayFactory,
  getPaymentGateway
};
