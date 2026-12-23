const mongoose = require('mongoose');

// A buyer's rating of a seller, allowed once per completed purchase.
const sellerReviewSchema = new mongoose.Schema({
  purchaseRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseRequest', required: true, unique: true },
  seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  pet: { type: mongoose.Schema.Types.ObjectId, ref: 'Pet' },
  petTitle: { type: String, default: '' },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, default: '', maxlength: 500 }
}, { timestamps: true });

sellerReviewSchema.index({ seller: 1, createdAt: -1 });
sellerReviewSchema.index({ buyer: 1 });

module.exports = mongoose.model('SellerReview', sellerReviewSchema);
