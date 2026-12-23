const PurchaseRequest = require('../models/PurchaseRequest');
// DESIGN PATTERN: OBSERVER - "payment received" is published as an event.
const purchaseEvents = require('./observers/purchaseEvents');

// Marks a purchase as paid once a Razorpay payment has been verified,
// either by the buyer's browser (signature check) or by the signed webhook.
// Safe to call twice for the same payment: the second call is a no-op.
async function confirmPurchasePayment({ attempt, paymentId, changedBy, note }) {
  const purchase = await PurchaseRequest.findById(attempt.purchaseRequest);

  if (!purchase) {
    return { ok: false, status: 404, message: 'Purchase request not found.' };
  }

  if (
    ['PAYMENT_CONFIRMED', 'ORDER_COMPLETED'].includes(purchase.paymentStatus) &&
    purchase.razorpayPaymentId === paymentId
  ) {
    return { ok: true, alreadyConfirmed: true, purchase };
  }

  if (purchase.status !== 'APPROVED') {
    // Money was captured for an order that was cancelled or changed in the
    // meantime (e.g. the buyer paid from a checkout left open in another tab).
    // Never drop this silently: flag it so it can be refunded or resolved.
    console.error(
      'Captured payment for non-approved purchase; manual review required',
      String(purchase._id),
      paymentId
    );

    attempt.paymentStatus = 'REVIEW_REQUIRED';
    attempt.failureReason = `Payment captured while purchase status was ${purchase.status}. Refund or resolve manually.`;
    attempt.verificationAudit.push({
      action: 'CAPTURED_FOR_INACTIVE_PURCHASE',
      note: attempt.failureReason
    });
    await attempt.save();

    purchase.paymentReconciliationStatus = 'REVIEW_REQUIRED';
    purchase.auditLog.push({
      action: 'CAPTURED_FOR_INACTIVE_PURCHASE',
      note: `Razorpay payment ${paymentId} captured after the purchase became ${purchase.status}.`
    });
    await purchase.save();

    return {
      ok: false,
      status: 409,
      message: 'Your payment was received but this order is no longer active. It has been flagged for a refund review; please contact support.'
    };
  }

  purchase.razorpayOrderId = attempt.razorpayOrderId;
  purchase.razorpayPaymentId = paymentId;
  purchase.paymentStatus = 'PAYMENT_CONFIRMED';
  purchase.paymentReconciliationStatus = 'VERIFIED';
  purchase.status = 'PAYMENT_CONFIRMED';
  purchase.orderStatus = 'AWAITING_SELLER_CONFIRMATION';
  purchase.paymentConfirmedAt = new Date();
  purchase.statusHistory.push({
    status: 'PAYMENT_CONFIRMED',
    note,
    ...(changedBy ? { changedBy } : {})
  });

  await purchase.save();

  await purchaseEvents.notify({
    userId: purchase.seller,
    title: 'Payment received',
    message: 'The buyer has completed payment. Please confirm the order.',
    link: '/profile',
    purchaseId: String(purchase._id),
    status: 'PAYMENT_CONFIRMED'
  });

  return { ok: true, purchase };
}

module.exports = confirmPurchasePayment;
