
const express = require('express');
// DESIGN PATTERN: ADAPTER - webhook signature check is done by RazorpayAdapter.
const RazorpayAdapter = require('../services/payment/RazorpayAdapter');
const PaymentRequest = require('../models/PaymentRequest');
const PurchaseRequest = require('../models/PurchaseRequest');
const confirmPurchasePayment = require('../services/confirmPurchasePayment');

const router = express.Router();

router.post('/', async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers['x-razorpay-signature'];

    if (!webhookSecret || !signature || !Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        message: 'Invalid webhook configuration or request.'
      });
    }

    if (
      !RazorpayAdapter.verifyWebhookSignature(req.body, signature, webhookSecret)
    ) {
      return res.status(400).json({
        message: 'Webhook signature verification failed.'
      });
    }

    const event = JSON.parse(req.body.toString('utf8'));

    if (event.event === 'payment.captured') {
      const payment = event.payload?.payment?.entity;

      if (!payment?.order_id || !payment?.id) {
        return res.status(400).json({
          message: 'Payment details are missing.'
        });
      }

      const paymentRequest = await PaymentRequest.findOne({
        razorpayOrderId: payment.order_id
      });

      if (!paymentRequest) {
        return res.status(200).json({
          received: true,
          message: 'Payment record not found; event acknowledged.'
        });
      }

      if (Number(payment.amount) !== paymentRequest.amountPaise) {
        paymentRequest.paymentStatus = 'REVIEW_REQUIRED';
        paymentRequest.failureReason = 'Webhook payment amount mismatch.';
        await paymentRequest.save();

        await PurchaseRequest.findByIdAndUpdate(
          paymentRequest.purchaseRequest,
          {
            $set: {
              paymentReconciliationStatus: 'REVIEW_REQUIRED',
              paymentStatus: 'PAYMENT_NOT_VERIFIED'
            }
          }
        );

        return res.status(200).json({ received: true });
      }

      if (
        paymentRequest.razorpayPaymentId &&
        paymentRequest.razorpayPaymentId !== payment.id
      ) {
        return res.status(200).json({ received: true });
      }

      paymentRequest.razorpayPaymentId = payment.id;
      paymentRequest.paymentStatus = 'CAPTURED';
      paymentRequest.capturedAt = new Date();
      paymentRequest.verificationAudit.push({
        action: 'WEBHOOK_PAYMENT_CAPTURED',
        note: 'Captured payment webhook signature verified.'
      });

      await paymentRequest.save();

      // The webhook is signed by Razorpay, so it is enough to confirm the
      // order even if the buyer closed the tab before the browser check ran.
      const result = await confirmPurchasePayment({
        attempt: paymentRequest,
        paymentId: payment.id,
        note: 'Payment confirmed by Razorpay webhook.'
      });

      if (!result.ok) {
        console.error(
          'Webhook could not confirm purchase',
          String(paymentRequest.purchaseRequest),
          result.message
        );
      }
    }

    if (event.event === 'payment.failed') {
      const payment = event.payload?.payment?.entity;

      if (payment?.order_id) {
        const paymentRequest = await PaymentRequest.findOne({
          razorpayOrderId: payment.order_id
        });

        if (paymentRequest && paymentRequest.paymentStatus !== 'CAPTURED') {
          paymentRequest.paymentStatus = 'FAILED';
          paymentRequest.failureReason =
            payment.error_description || 'Razorpay payment failed.';

          await paymentRequest.save();
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('Razorpay webhook error:', error.message);

    return res.status(500).json({
      message: 'Webhook processing failed.'
    });
  }
});

module.exports = router;
