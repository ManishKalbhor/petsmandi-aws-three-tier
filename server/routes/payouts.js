
const express = require('express');
const mongoose = require('mongoose');
const PurchaseRequest = require('../models/PurchaseRequest');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/seller', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.user.id)) {
      return res.status(401).json({
        message: 'Invalid user account.'
      });
    }

    const orders = await PurchaseRequest.find({
      seller: req.user.id,
      paymentStatus: {
        $in: ['PAYMENT_CONFIRMED', 'ORDER_COMPLETED']
      },
      orderStatus: {
        $in: ['SELLER_CONFIRMED', 'COMPLETED']
      }
    })
      .populate('pet', 'title images')
      .populate('buyer', 'name')
      .sort({ updatedAt: -1 })
      .lean();

    const feePercent = Number(
      process.env.MARKETPLACE_FEE_PERCENT || 2
    );

    if (
      !Number.isFinite(feePercent) ||
      feePercent < 0 ||
      feePercent > 100
    ) {
      return res.status(500).json({
        message: 'Invalid marketplace fee configuration.'
      });
    }

    const payouts = orders.map((order) => {
      const grossAmount = Number(order.amount);

      const marketplaceFee = Number(
        (grossAmount * feePercent / 100).toFixed(2)
      );

      const sellerAmount = Number(
        (grossAmount - marketplaceFee).toFixed(2)
      );

      return {
        _id: order._id,
        purchaseRequestId: order._id,
        orderId: order.orderId,
        pet: order.pet,
        buyer: order.buyer,
        grossAmount,
        marketplaceFee,
        sellerAmount,
        feePercent,
        status: 'SIMULATED',
        settlementStatus: 'NOT_TRANSFERRED',
        payoutMode: 'SIMULATION',
        message: 'Simulated payout calculation only. No bank transfer has been made.',
        createdAt: order.updatedAt
      };
    });

    return res.json(payouts);

  } catch (error) {
    console.error('Seller payout error:', error.message);

    return res.status(500).json({
      message: 'Unable to load seller payout records.'
    });
  }
});

module.exports = router;
