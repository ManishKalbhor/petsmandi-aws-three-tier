
const mongoose = require('mongoose');

const paymentRequestSchema = new mongoose.Schema({
  purchaseRequest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PurchaseRequest',
    required: true,
    index: true
  },

  buyer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  seller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  pet: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Pet',
    required: true
  },

  amount: {
    type: Number,
    required: true,
    min: 1
  },

  amountPaise: {
    type: Number,
    required: true,
    min: 1
  },

  razorpayOrderId: {
    type: String,
    required: true,
    unique: true
  },

  razorpayPaymentId: {
    type: String,
    default: undefined
  },

  paymentStatus: {
    type: String,
    enum: [
      'CREATED',
      'AUTHORIZED',
      'CAPTURED',
      'FAILED',
      'REVIEW_REQUIRED'
    ],
    default: 'CREATED'
  },

  signatureVerified: {
    type: Boolean,
    default: false
  },

  capturedAt: Date,
  failureReason: String,

  verificationAudit: [{
    action: String,
    note: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }]
}, { timestamps: true });

paymentRequestSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayPaymentId: { $type: 'string' }
    }
  }
);

paymentRequestSchema.index({ buyer: 1, createdAt: -1 });

module.exports = mongoose.model('PaymentRequest', paymentRequestSchema);
