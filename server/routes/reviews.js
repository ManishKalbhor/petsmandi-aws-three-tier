const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const SellerReview = require('../models/SellerReview');
const PurchaseRequest = require('../models/PurchaseRequest');
const Notification = require('../models/Notification');
// DESIGN PATTERN: STRATEGY - the same context class, with the Review strategy.
const SchemaValidator = require('../services/strategies/SchemaValidator');
const ReviewValidationStrategy = require('../services/strategies/ReviewValidationStrategy');

const reviewValidation = new SchemaValidator(new ReviewValidationStrategy());

const router = express.Router();

// Public: rating summary and latest reviews for a seller.
router.get('/seller/:sellerId', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.sellerId)) {
    return res.status(404).json({ message: 'Seller not found.' });
  }

  const sellerId = new mongoose.Types.ObjectId(req.params.sellerId);

  const [summary] = await SellerReview.aggregate([
    { $match: { seller: sellerId } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }
  ]);

  const items = await SellerReview.find({ seller: sellerId })
    .populate('buyer', 'name')
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  return res.json({
    average: summary ? Math.round(summary.average * 10) / 10 : 0,
    count: summary ? summary.count : 0,
    items: items.map((review) => ({
      _id: review._id,
      rating: review.rating,
      comment: review.comment,
      petTitle: review.petTitle,
      buyerName: review.buyer?.name ? review.buyer.name.split(' ')[0] : 'Buyer',
      createdAt: review.createdAt
    }))
  });
});

// Purchase ids the logged-in buyer has already reviewed.
router.get('/mine', auth, async (req, res) => {
  const reviews = await SellerReview.find({ buyer: req.user.id }).select('purchaseRequest rating').lean();
  res.json(reviews.map((review) => ({ purchaseRequest: String(review.purchaseRequest), rating: review.rating })));
});

// Buyer rates the seller after a completed purchase.
router.post('/', auth, async (req, res) => {
  const { purchaseRequestId } = req.body || {};
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || '').trim().slice(0, 500);

  if (!mongoose.isValidObjectId(purchaseRequestId)) {
    return res.status(400).json({ message: 'Invalid order.' });
  }

  try {
    await reviewValidation.validate({ rating });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }

  const purchase = await PurchaseRequest.findById(purchaseRequestId).populate('pet', 'title');

  if (!purchase) {
    return res.status(404).json({ message: 'Order not found.' });
  }

  if (String(purchase.buyer) !== String(req.user.id)) {
    return res.status(403).json({ message: 'Only the buyer can rate this seller.' });
  }

  if (purchase.orderStatus !== 'COMPLETED') {
    return res.status(409).json({ message: 'You can rate the seller after the order is completed.' });
  }

  try {
    const review = await SellerReview.create({
      purchaseRequest: purchase._id,
      seller: purchase.seller,
      buyer: purchase.buyer,
      pet: purchase.pet?._id,
      petTitle: purchase.pet?.title || '',
      rating,
      comment
    });

    await Notification.create({
      user: purchase.seller,
      title: `You got a ${rating}-star review`,
      message: comment ? `"${comment.slice(0, 120)}"` : 'A buyer rated their purchase from you.',
      type: 'INFO',
      link: '/profile?tab=ads'
    }).catch((error) => console.error('Notification error:', error.message));

    return res.status(201).json(review);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'You have already rated this order.' });
    }
    throw error;
  }
});

module.exports = router;
