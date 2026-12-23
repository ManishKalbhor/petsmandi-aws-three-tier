const mongoose = require('mongoose');

const petSchema = new mongoose.Schema({
  title: { type: String, required: true },
  category: { type: String, required: true, enum: ['Dog', 'Cat', 'Bird', 'Fish', 'Other'] },
  breed: { type: String, required: true },
  age: { type: Number, required: true },
  price: { type: Number, required: true },
  location: { type: String, required: true },
  description: { type: String, required: true },
  images: [{ type: String }],
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['AVAILABLE', 'RESERVED', 'SOLD'], default: 'AVAILABLE' },
  isSold: { type: Boolean, default: false },

  // Structured details buyers ask about most.
  gender: { type: String, enum: ['MALE', 'FEMALE', 'MIXED', 'UNKNOWN'], default: 'UNKNOWN' },
  color: { type: String, default: '' },
  vaccinated: { type: String, enum: ['YES', 'PARTIAL', 'NO', 'UNKNOWN'], default: 'UNKNOWN' },
  health: {
    dewormed: { type: Boolean, default: false },
    vetChecked: { type: Boolean, default: false },
    microchipped: { type: Boolean, default: false },
    neutered: { type: Boolean, default: false },
    papers: { type: Boolean, default: false }
  },
  traits: [{ type: String }],
  includes: [{ type: String }],

  // Ad review: new and edited ads stay hidden until an admin approves them.
  moderationStatus: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  rejectionReason: { type: String, default: '' },
  submittedAt: { type: Date, default: Date.now },
  reviewedAt: Date,
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

petSchema.index({ createdAt: -1 });
petSchema.index({ moderationStatus: 1, createdAt: -1 });
petSchema.index({ moderationStatus: 1, submittedAt: 1 });
petSchema.index({ category: 1, createdAt: -1 });
petSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model('Pet', petSchema);