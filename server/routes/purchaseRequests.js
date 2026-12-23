
const express = require('express');
const mongoose = require('mongoose');

const PurchaseRequest = require('../models/PurchaseRequest');
const PaymentRequest = require('../models/PaymentRequest');
const Pet = require('../models/Pet');
const User = require('../models/User');
const auth = require('../middleware/auth');
const confirmPurchasePayment = require('../services/confirmPurchasePayment');

// DESIGN PATTERNS used in this file:
//   FACADE         -> OrderCreationFacade (POST /)
//   FACTORY METHOD -> getPaymentGateway() builds the payment gateway
//   ADAPTER        -> RazorpayAdapter (Razorpay order / verify routes)
//   OBSERVER       -> purchaseEvents.notify() inside notifyUser()
const OrderCreationFacade = require('../services/OrderCreationFacade');
const { getPaymentGateway } = require('../services/payment/PaymentGatewayFactory');
const RazorpayAdapter = require('../services/payment/RazorpayAdapter');
const purchaseEvents = require('../services/observers/purchaseEvents');

const router = express.Router();

// FACTORY METHOD: returns a RazorpayAdapter (a PaymentGateway), never the raw SDK.
const getRazorpay = () => getPaymentGateway('razorpay');

// OBSERVER: publish the event; NotificationObserver + PurchaseHistoryObserver react.
const notifyUser = async (userId, title, message, link = '/profile') => {
  await purchaseEvents.notify({ userId, title, message, link });
};

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

const isBuyer = (request, userId) =>
  String(request.buyer) === String(userId);

const isSeller = (request, userId) =>
  String(request.seller) === String(userId);

// GET: All purchase requests for the logged-in buyer or seller
router.get('/', auth, async (req, res) => {
  try {
    const requests = await PurchaseRequest.find({
      $or: [
        { buyer: req.user.id },
        { seller: req.user.id }
      ]
    })
      .populate('buyer', 'name email phone')
      .populate('seller', 'name email phone')
      .populate('pet', 'title price images category status isSold')
      .sort({ createdAt: -1 });

    return res.json(requests);
  } catch (error) {
    console.error('Get purchase requests:', error.message);
    return res.status(500).json({
      message: 'Unable to load purchase requests.'
    });
  }
});

// GET: Purchase request for a particular listing
router.get('/for-listing/:petId', auth, async (req, res) => {
  try {
    if (!validId(req.params.petId)) {
      return res.status(400).json({ message: 'Invalid pet ID.' });
    }

    const request = await PurchaseRequest.findOne({
      pet: req.params.petId,
      $or: [
        { buyer: req.user.id },
        { seller: req.user.id }
      ],
      status: { $nin: ['REJECTED', 'CANCELLED'] }
    }).sort({ createdAt: -1 }).lean();

    return res.json(request || null);
  } catch (error) {
    console.error('Get listing request:', error.message);
    return res.status(500).json({
      message: 'Unable to load listing request.'
    });
  }
});

// POST: Buyer creates a purchase request
// FACADE: all order-creation steps are hidden behind one call.
router.post('/', auth, async (req, res) => {
  try {
    const { petId, amount } = req.body;

    const { status, body } = await OrderCreationFacade.createPurchaseRequest({
      buyerId: req.user.id,
      petId,
      amount
    });

    return res.status(status).json(body);
  } catch (error) {
    console.error('Create purchase request:', error.message);
    return res.status(500).json({
      message: 'Unable to create purchase request.'
    });
  }
});

// POST: Create Razorpay order
router.post('/:id/razorpay/order', auth, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    const purchase = await PurchaseRequest.findById(req.params.id);

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase request not found.' });
    }

    if (!isBuyer(purchase, req.user.id)) {
      return res.status(403).json({ message: 'Only the buyer can make payment.' });
    }

    if (purchase.status !== 'APPROVED') {
      return res.status(400).json({
        message: 'The seller must approve the request before payment.'
      });
    }

    if (purchase.paymentStatus === 'PAYMENT_CONFIRMED') {
      return res.status(409).json({
        message: 'Payment has already been confirmed.'
      });
    }

    if (
      purchase.paymentReconciliationStatus === 'REVIEW_REQUIRED' ||
      purchase.paymentStatus === 'PAYMENT_NOT_VERIFIED'
    ) {
      return res.status(409).json({
        message: 'This payment requires manual review before another attempt.'
      });
    }

    // Reuse an existing order if its payment attempt is still pending.
    if (purchase.razorpayOrderId) {
      const previousAttempt = await PaymentRequest.findOne({
        razorpayOrderId: purchase.razorpayOrderId
      });

      if (previousAttempt && previousAttempt.paymentStatus === 'CREATED') {
        const user = await User.findById(req.user.id).select('name email phone');

        return res.json({
          keyId: process.env.RAZORPAY_KEY_ID,
          amount: previousAttempt.amountPaise,
          currency: 'INR',
          name: 'PetsMandi',
          description: `Payment for ${purchase.orderId}`,
          orderId: previousAttempt.razorpayOrderId,
          prefill: {
            name: user?.name || '',
            email: user?.email || '',
            contact: user?.phone || ''
          },
          notes: {
            purchaseRequestId: String(purchase._id),
            petId: String(purchase.pet)
          }
        });
      }

      if (previousAttempt && previousAttempt.paymentStatus === 'CAPTURED') {
        // Money was already received for this order; finish confirming it
        // instead of leaving the buyer stuck.
        const result = await confirmPurchasePayment({
          attempt: previousAttempt,
          paymentId: previousAttempt.razorpayPaymentId,
          changedBy: req.user.id,
          note: 'Captured Razorpay payment confirmed on retry.'
        });

        return res.status(409).json({
          message: result.ok
            ? 'Your payment was already received. Refresh the page to see the updated order.'
            : 'A captured payment is awaiting verification. Please contact support.'
        });
      }
    }

    const pet = await Pet.findById(purchase.pet);

    if (!pet || pet.status !== 'RESERVED' || pet.isSold) {
      return res.status(409).json({
        message: 'The listing is not reserved for this purchase.'
      });
    }

    // FACTORY METHOD creates the gateway; ADAPTER translates the call to Razorpay.
    const razorpay = getRazorpay();

    const order = await razorpay.createOrder({
      amountPaise: purchase.amountPaise,
      currency: 'INR',
      receipt: purchase.orderId,
      notes: {
        purchaseRequestId: String(purchase._id),
        petId: String(purchase.pet)
      }
    });

    await PaymentRequest.create({
      purchaseRequest: purchase._id,
      buyer: purchase.buyer,
      seller: purchase.seller,
      pet: purchase.pet,
      amount: purchase.amount,
      amountPaise: purchase.amountPaise,
      razorpayOrderId: order.id,
      paymentStatus: 'CREATED'
    });

    purchase.razorpayOrderId = order.id;
    purchase.paymentStatus = 'PAYMENT_IN_PROGRESS';
    purchase.paymentReconciliationStatus = 'PENDING';
    purchase.paymentSubmittedAt = new Date();

    await purchase.save();

    const user = await User.findById(req.user.id).select('name email phone');

    return res.json({
      keyId: process.env.RAZORPAY_KEY_ID,
      amount: order.amount,
      currency: order.currency,
      name: 'PetsMandi',
      description: `Payment for ${pet.title}`,
      orderId: order.id,
      prefill: {
        name: user?.name || '',
        email: user?.email || '',
        contact: user?.phone || ''
      },
      notes: {
        purchaseRequestId: String(purchase._id),
        petId: String(pet._id)
      }
    });
  } catch (error) {
    console.error('Razorpay order error:', error.message);
    return res.status(500).json({
      message: 'Unable to create Razorpay order.'
    });
  }
});

// POST: Verify Razorpay payment
router.post('/razorpay/verify', auth, async (req, res) => {
  try {
    const {
      razorpay_payment_id: paymentId,
      razorpay_order_id: orderId,
      razorpay_signature: signature
    } = req.body;

    if (
      typeof paymentId !== 'string' ||
      typeof orderId !== 'string' ||
      typeof signature !== 'string' ||
      !paymentId || !orderId || !signature
    ) {
      return res.status(400).json({
        message: 'Payment verification details are incomplete.'
      });
    }

    const attempt = await PaymentRequest.findOne({
      razorpayOrderId: orderId
    });

    if (!attempt) {
      return res.status(404).json({
        message: 'Payment attempt not found.'
      });
    }

    if (!isBuyer(attempt, req.user.id)) {
      return res.status(403).json({
        message: 'You are not authorized to verify this payment.'
      });
    }

    // ADAPTER: Razorpay-specific signature check lives in RazorpayAdapter.
    if (
      !RazorpayAdapter.verifyPaymentSignature({ orderId, paymentId, signature })
    ) {
      attempt.paymentStatus = 'REVIEW_REQUIRED';
      attempt.failureReason = 'Payment signature verification failed.';
      await attempt.save();

      return res.status(400).json({
        message: 'Payment signature verification failed.'
      });
    }

    const razorpay = getRazorpay();
    let payment = await razorpay.fetchPayment(paymentId);

    const detailsMatch =
      payment.order_id === orderId &&
      Number(payment.amount) === attempt.amountPaise &&
      payment.currency === 'INR';

    // Right after checkout Razorpay may still report "authorized"
    // (or keep it there if auto-capture is off). Capture it ourselves
    // instead of treating a genuine payment as suspicious.
    if (detailsMatch && payment.status === 'authorized') {
      try {
        payment = await razorpay.capturePayment(
          paymentId,
          attempt.amountPaise,
          'INR'
        );
      } catch (captureError) {
        // Auto-capture may have completed in the meantime; re-check.
        console.error('Razorpay capture:', captureError?.error?.description || captureError.message);
        payment = await razorpay.fetchPayment(paymentId);
      }
    }

    if (!detailsMatch || payment.status !== 'captured') {
      attempt.paymentStatus = 'REVIEW_REQUIRED';
      attempt.failureReason = 'Payment details could not be verified.';
      attempt.verificationAudit.push({
        action: 'PAYMENT_REVIEW_REQUIRED',
        note: 'Payment order, amount, currency, or capture status did not match.'
      });

      await attempt.save();

      await PurchaseRequest.findByIdAndUpdate(attempt.purchaseRequest, {
        $set: {
          paymentStatus: 'PAYMENT_NOT_VERIFIED',
          paymentReconciliationStatus: 'REVIEW_REQUIRED'
        }
      });

      return res.status(409).json({
        message: 'Payment needs additional verification. Please contact support.'
      });
    }

    if (
      attempt.razorpayPaymentId &&
      attempt.razorpayPaymentId !== paymentId
    ) {
      return res.status(409).json({
        message: 'A different payment is already associated with this order.'
      });
    }

    attempt.razorpayPaymentId = paymentId;
    attempt.paymentStatus = 'CAPTURED';
    attempt.signatureVerified = true;
    attempt.capturedAt = new Date();
    attempt.verificationAudit.push({
      action: 'PAYMENT_VERIFIED',
      note: 'Razorpay signature and captured payment details verified.'
    });

    await attempt.save();

    const result = await confirmPurchasePayment({
      attempt,
      paymentId,
      changedBy: req.user.id,
      note: 'Payment successfully verified with Razorpay.'
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.json({
      message: result.alreadyConfirmed
        ? 'Your payment has already been verified.'
        : 'Payment successfully verified.'
    });
  } catch (error) {
    console.error('Razorpay verification error:', error.message);
    return res.status(500).json({
      message: 'Unable to verify payment. Refresh the order before retrying.'
    });
  }
});

// PATCH: Seller approves a purchase request
router.patch('/:id/approve', auth, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    const purchase = await PurchaseRequest.findById(req.params.id);

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase request not found.' });
    }

    if (!isSeller(purchase, req.user.id)) {
      return res.status(403).json({ message: 'Only the seller can approve this request.' });
    }

    if (purchase.status !== 'PENDING') {
      return res.status(409).json({
        message: 'This request can no longer be approved.'
      });
    }

    const pet = await Pet.findOneAndUpdate(
      {
        _id: purchase.pet,
        owner: req.user.id,
        status: 'AVAILABLE',
        isSold: false
      },
      { $set: { status: 'RESERVED' } },
      { new: true }
    );

    if (!pet) {
      return res.status(409).json({
        message: 'This listing is no longer available.'
      });
    }

    purchase.status = 'APPROVED';
    purchase.orderStatus = 'PENDING_PAYMENT';
    purchase.approvedAt = new Date();
    purchase.statusHistory.push({
      status: 'APPROVED',
      note: 'Seller approved the purchase request.',
      changedBy: req.user.id
    });

    await purchase.save();

    // The pet is now reserved for this buyer: close the other enquiries.
    const others = await PurchaseRequest.find({
      pet: purchase.pet,
      status: 'PENDING',
      _id: { $ne: purchase._id }
    }).select('buyer');

    if (others.length > 0) {
      await PurchaseRequest.updateMany(
        { _id: { $in: others.map((other) => other._id) } },
        {
          $set: { status: 'REJECTED', orderStatus: 'CANCELLED' },
          $push: {
            statusHistory: {
              status: 'REJECTED',
              note: 'Another buyer\'s request was accepted.',
              changedBy: req.user.id
            }
          }
        }
      );

      await Promise.all(others.map((other) => notifyUser(
        other.buyer,
        'Pet reserved for another buyer',
        `"${pet.title}" was reserved for another buyer, so your request was closed.`
      )));
    }

    await notifyUser(
      purchase.buyer,
      'Purchase request approved',
      'The seller approved your request. You can now complete payment.'
    );

    return res.json({
      message: 'Purchase request approved.',
      purchaseRequest: purchase
    });
  } catch (error) {
    console.error('Approve request:', error.message);
    return res.status(500).json({
      message: 'Unable to approve purchase request.'
    });
  }
});

// PATCH: Seller rejects a purchase request
router.patch('/:id/reject', auth, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    const purchase = await PurchaseRequest.findById(req.params.id);

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase request not found.' });
    }

    if (!isSeller(purchase, req.user.id)) {
      return res.status(403).json({ message: 'Only the seller can reject this request.' });
    }

    if (purchase.status !== 'PENDING') {
      return res.status(409).json({
        message: 'This request can no longer be rejected.'
      });
    }

    purchase.status = 'REJECTED';
    purchase.orderStatus = 'CANCELLED';
    purchase.statusHistory.push({
      status: 'REJECTED',
      note: 'Seller rejected the purchase request.',
      changedBy: req.user.id
    });

    await purchase.save();

    await notifyUser(
      purchase.buyer,
      'Purchase request rejected',
      'The seller rejected your purchase request.'
    );

    return res.json({ message: 'Purchase request rejected.' });
  } catch (error) {
    console.error('Reject request:', error.message);
    return res.status(500).json({
      message: 'Unable to reject purchase request.'
    });
  }
});

// PATCH: Seller confirms after payment
router.patch('/:id/seller-confirm', auth, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    const purchase = await PurchaseRequest.findById(req.params.id);

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase request not found.' });
    }

    if (!isSeller(purchase, req.user.id)) {
      return res.status(403).json({ message: 'Only the seller can confirm this order.' });
    }

    if (
      purchase.paymentStatus !== 'PAYMENT_CONFIRMED' ||
      !['AWAITING_SELLER_CONFIRMATION', 'CONFIRMED'].includes(purchase.orderStatus)
    ) {
      return res.status(409).json({
        message: 'The payment must be verified before confirming the order.'
      });
    }

    purchase.orderStatus = 'SELLER_CONFIRMED';
    purchase.sellerConfirmedAt = new Date();

    purchase.statusHistory.push({
      status: 'SELLER_CONFIRMED',
      note: 'Seller confirmed the order.',
      changedBy: req.user.id
    });

    await purchase.save();

    await notifyUser(
      purchase.buyer,
      'Seller confirmed your order',
      'The seller confirmed the order. Please confirm the handover after receiving the pet.'
    );

    return res.json({ message: 'Order confirmed by seller.' });
  } catch (error) {
    console.error('Seller confirmation:', error.message);
    return res.status(500).json({
      message: 'Unable to confirm order.'
    });
  }
});

// PATCH: Buyer confirms handover
router.patch('/:id/handover', auth, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    const purchase = await PurchaseRequest.findById(req.params.id);

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase request not found.' });
    }

    if (!isBuyer(purchase, req.user.id)) {
      return res.status(403).json({
        message: 'Only the buyer can confirm handover.'
      });
    }

    if (
      purchase.paymentStatus !== 'PAYMENT_CONFIRMED' ||
      purchase.orderStatus !== 'SELLER_CONFIRMED'
    ) {
      return res.status(409).json({
        message: 'The seller must confirm the order before handover.'
      });
    }

    const pet = await Pet.findOneAndUpdate(
      {
        _id: purchase.pet,
        status: 'RESERVED',
        isSold: false
      },
      { $set: { status: 'SOLD', isSold: true } },
      { new: true }
    );

    if (!pet) {
      return res.status(409).json({
        message: 'The listing status has changed. Please contact support.'
      });
    }

    purchase.orderStatus = 'COMPLETED';
    purchase.status = 'COMPLETED';
    purchase.paymentStatus = 'ORDER_COMPLETED';
    purchase.handoverConfirmedAt = new Date();
    purchase.handoverConfirmedBy = req.user.id;

    purchase.statusHistory.push({
      status: 'COMPLETED',
      note: 'Buyer confirmed pet handover.',
      changedBy: req.user.id
    });

    await purchase.save();

    await notifyUser(
      purchase.seller,
      'Order completed',
      'The buyer confirmed the handover. The order is completed.'
    );

    return res.json({ message: 'Handover confirmed. Order completed.' });
  } catch (error) {
    console.error('Handover confirmation:', error.message);
    return res.status(500).json({
      message: 'Unable to confirm handover.'
    });
  }
});

// PATCH: Buyer cancels an order before payment confirmation
router.patch('/:id/status', auth, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    if (req.body.action !== 'CANCEL') {
      return res.status(400).json({
        message: 'Unsupported order action.'
      });
    }

    const purchase = await PurchaseRequest.findById(req.params.id);

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase request not found.' });
    }

    const cancelledBySeller = isSeller(purchase, req.user.id);

    if (!isBuyer(purchase, req.user.id) && !cancelledBySeller) {
      return res.status(403).json({
        message: 'Only the buyer or seller can cancel this request.'
      });
    }

    if (
      ['PAYMENT_CONFIRMED', 'ORDER_COMPLETED'].includes(purchase.paymentStatus) ||
      ['COMPLETED', 'CANCELLED'].includes(purchase.orderStatus)
    ) {
      return res.status(409).json({
        message: 'This order cannot be cancelled at this stage.'
      });
    }

    // A payment that is under review may already have taken the buyer's money.
    if (
      purchase.paymentStatus === 'PAYMENT_NOT_VERIFIED' ||
      purchase.paymentReconciliationStatus === 'REVIEW_REQUIRED'
    ) {
      return res.status(409).json({
        message: 'This payment is under review and cannot be cancelled. Please contact support.'
      });
    }

    // If checkout was started, ask Razorpay whether money was actually taken.
    // Cancelling after a successful payment would leave the buyer charged
    // for a cancelled order.
    if (purchase.razorpayOrderId) {
      let orderPayments;

      try {
        orderPayments = await getRazorpay()
          .fetchOrderPayments(purchase.razorpayOrderId);
      } catch (error) {
        console.error('Cancel payment check:', error?.error?.description || error.message);

        return res.status(503).json({
          message: 'Unable to check your payment status right now. Please try again shortly.'
        });
      }

      const paid = (orderPayments?.items || []).some((payment) =>
        ['authorized', 'captured'].includes(payment.status)
      );

      if (paid) {
        return res.status(409).json({
          message: 'Your payment has been received and is being confirmed, so this order can no longer be cancelled. Refresh the page in a moment.'
        });
      }

      await PaymentRequest.updateMany(
        {
          razorpayOrderId: purchase.razorpayOrderId,
          paymentStatus: 'CREATED'
        },
        {
          $set: {
            paymentStatus: 'FAILED',
            failureReason: 'Purchase cancelled by buyer before payment.'
          }
        }
      );
    }

    purchase.status = 'CANCELLED';
    purchase.orderStatus = 'CANCELLED';
    purchase.paymentStatus = 'ORDER_CANCELLED';

    purchase.statusHistory.push({
      status: 'CANCELLED',
      note: cancelledBySeller
        ? 'Seller cancelled the purchase request.'
        : 'Buyer cancelled the purchase request.',
      changedBy: req.user.id
    });

    await purchase.save();

    await Pet.findOneAndUpdate(
      {
        _id: purchase.pet,
        owner: purchase.seller,
        status: 'RESERVED',
        isSold: false
      },
      { $set: { status: 'AVAILABLE' } }
    );

    await notifyUser(
      cancelledBySeller ? purchase.buyer : purchase.seller,
      'Purchase request cancelled',
      cancelledBySeller
        ? 'The seller cancelled your purchase request.'
        : 'The buyer cancelled the purchase request.'
    );

    return res.json({ message: 'Purchase request cancelled.' });
  } catch (error) {
    console.error('Cancel request:', error.message);
    return res.status(500).json({
      message: 'Unable to cancel purchase request.'
    });
  }
});

module.exports = router;
