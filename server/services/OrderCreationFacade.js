// ==================================================
// DESIGN PATTERN: FACADE
// --------------------------------------------------
// Creating an order (purchase request) needs several subsystems:
//   1. Pet model             -> find the listing, check it is live/available
//   2. Price check           -> amount must equal the listing price
//   3. PurchaseRequest model -> stop duplicates, create the request
//   4. Observer (events)     -> notify the seller
//
// The route POST /api/purchase-requests only calls ONE simple method:
//   OrderCreationFacade.createPurchaseRequest({ buyerId, petId, amount })
// and sends back the { status, body } it returns. All the steps above are
// hidden behind this facade.
// ==================================================
const mongoose = require('mongoose');
const Pet = require('../models/Pet');
const PurchaseRequest = require('../models/PurchaseRequest');
const purchaseEvents = require('./observers/purchaseEvents');

const fail = (status, message) => ({ status, body: { message } });

class OrderCreationFacade {
  static async createPurchaseRequest({ buyerId, petId, amount }) {
    // Step 1: validate the listing
    if (!mongoose.Types.ObjectId.isValid(petId)) {
      return fail(400, 'Invalid pet ID.');
    }

    const pet = await Pet.findById(petId);

    if (!pet) {
      return fail(404, 'Pet listing not found.');
    }

    if (String(pet.owner) === String(buyerId)) {
      return fail(400, 'You cannot purchase your own listing.');
    }

    if (pet.moderationStatus !== 'APPROVED') {
      return fail(409, 'This ad is not live yet.');
    }

    if (pet.status !== 'AVAILABLE' || pet.isSold) {
      return fail(409, 'This listing is no longer available.');
    }

    // Step 2: validate the price
    if (
      !Number.isFinite(Number(amount)) ||
      Number(amount) !== Number(pet.price) ||
      Number(amount) <= 0
    ) {
      return fail(400, 'The purchase amount does not match the listing price.');
    }

    // Step 3: prevent duplicate active requests, then create the order
    const existing = await PurchaseRequest.findOne({
      buyer: buyerId,
      pet: petId,
      status: { $nin: ['REJECTED', 'CANCELLED'] }
    });

    if (existing) {
      return fail(409, 'You already have an active request for this listing.');
    }

    const purchaseRequest = await PurchaseRequest.create({
      buyer: buyerId,
      seller: pet.owner,
      pet: pet._id,
      amount: Number(pet.price),
      amountPaise: Math.round(Number(pet.price) * 100),
      status: 'PENDING',
      paymentStatus: 'PAYMENT_PENDING',
      orderStatus: 'PENDING_PAYMENT',
      statusHistory: [{
        status: 'PENDING',
        note: 'Buyer submitted a purchase request.',
        changedBy: buyerId
      }]
    });

    // Step 4: notify the seller (Observer pattern)
    await purchaseEvents.notify({
      userId: pet.owner,
      title: 'New purchase request',
      message: 'Someone has submitted a purchase request for your listing.',
      purchaseId: String(purchaseRequest._id),
      status: 'PENDING'
    });

    return { status: 201, body: purchaseRequest };
  }
}

module.exports = OrderCreationFacade;
