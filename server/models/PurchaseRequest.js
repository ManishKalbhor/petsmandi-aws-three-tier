
const mongoose = require('mongoose');

const purchaseRequestSchema = new mongoose.Schema({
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

  orderId: {
    type: String,
    required: true,
    unique: true
  },

  razorpayOrderId: {
    type: String,
    default: undefined
  },

  razorpayPaymentId: {
    type: String,
    default: null
  },

  paymentReconciliationStatus: {
    type: String,
    enum: ['NOT_REQUIRED', 'PENDING', 'VERIFIED', 'REVIEW_REQUIRED'],
    default: 'NOT_REQUIRED'
  },

  paymentStatus: {
    type: String,
    enum: [
      'PAYMENT_PENDING',
      'PAYMENT_IN_PROGRESS',
      'PAYMENT_CONFIRMED',
      'PAYMENT_NOT_VERIFIED',
      'PAYMENT_REJECTED',
      'ORDER_COMPLETED',
      'ORDER_CANCELLED'
    ],
    default: 'PAYMENT_PENDING'
  },

  orderStatus: {
    type: String,
    enum: [
      'PENDING_PAYMENT',
      'AWAITING_SELLER_CONFIRMATION',
      'SELLER_CONFIRMED',
      'CONFIRMED',
      'COMPLETED',
      'CANCELLED'
    ],
    default: 'PENDING_PAYMENT'
  },

  status: {
    type: String,
    enum: [
      'PENDING',
      'APPROVED',
      'REJECTED',
      'PAYMENT_MARKED',
      'PAYMENT_CONFIRMED',
      'PAYMENT_NOT_VERIFIED',
      'COMPLETED',
      'CANCELLED'
    ],
    default: 'PENDING'
  },

  paymentSubmittedAt: Date,
  paymentConfirmedAt: Date,
  handoverConfirmedAt: Date,

  handoverConfirmedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  sellerConfirmedAt: Date,
  approvedAt: Date,
  paymentFailureReason: String,

  statusHistory: [{
    status: String,
    note: String,
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],

  auditLog: [{
    action: {
      type: String,
      required: true
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    note: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }]
}, { timestamps: true });

purchaseRequestSchema.pre('validate', function () {
  if (
    (!Number.isFinite(this.amountPaise) || this.amountPaise < 1) &&
    Number.isFinite(Number(this.amount))
  ) {
    this.amountPaise = Math.round(Number(this.amount) * 100);
  }

  if (!this.orderId) {
    this.orderId = `PMO-${new mongoose.Types.ObjectId().toString().toUpperCase()}`;
  }
});

purchaseRequestSchema.index({ buyer: 1, createdAt: -1 });
purchaseRequestSchema.index({ seller: 1, createdAt: -1 });
purchaseRequestSchema.index({ pet: 1, status: 1 });
purchaseRequestSchema.index({ status: 1, paymentStatus: 1, approvedAt: 1 });

purchaseRequestSchema.index(
  { razorpayOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayOrderId: { $type: 'string' }
    }
  }
);

purchaseRequestSchema.index(
  { pet: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: 'APPROVED'
    }
  }
);

module.exports = mongoose.model('PurchaseRequest', purchaseRequestSchema);
