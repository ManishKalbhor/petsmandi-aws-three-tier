const express = require('express');
const mongoose = require('mongoose');
const requireAdmin = require('../middleware/admin');
const Pet = require('../models/Pet');
const Notification = require('../models/Notification');

const router = express.Router();
router.use(requireAdmin);

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];

// Counts for the review tabs and the navbar badge.
router.get('/stats', async (req, res) => {
  const rows = await Pet.aggregate([
    { $group: { _id: '$moderationStatus', count: { $sum: 1 } } }
  ]);
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  rows.forEach((row) => { if (row._id in counts) counts[row._id] = row.count; });
  res.json(counts);
});

// Ads by review status. Pending ads are oldest first (first come, first served).
router.get('/pets', async (req, res) => {
  const status = STATUSES.includes(req.query.status) ? req.query.status : 'PENDING';

  const pets = await Pet.find({ moderationStatus: status })
    .populate('owner', 'name email phone createdAt')
    .populate('reviewedBy', 'name')
    .sort(status === 'PENDING' ? { submittedAt: 1 } : { reviewedAt: -1 })
    .limit(100)
    .lean();

  // How many ads each seller has had rejected: helps spot repeat offenders.
  const ownerIds = [...new Set(pets.map((pet) => String(pet.owner?._id)).filter(Boolean))];
  const history = await Pet.aggregate([
    { $match: { owner: { $in: ownerIds.map((id) => new mongoose.Types.ObjectId(id)) } } },
    { $group: { _id: '$owner', total: { $sum: 1 }, rejected: { $sum: { $cond: [{ $eq: ['$moderationStatus', 'REJECTED'] }, 1, 0] } } } }
  ]);
  const byOwner = Object.fromEntries(history.map((row) => [String(row._id), { total: row.total, rejected: row.rejected }]));

  res.json(pets.map((pet) => ({ ...pet, sellerHistory: byOwner[String(pet.owner?._id)] || { total: 0, rejected: 0 } })));
});

async function review(req, res, decision) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Ad not found.' });
  }

  const reason = String(req.body?.reason || '').trim().slice(0, 300);

  if (decision === 'REJECTED' && !reason) {
    return res.status(400).json({ message: 'Please give the seller a reason for rejecting the ad.' });
  }

  // Only act on an ad that is still waiting, so two admins can't
  // review the same ad differently at the same time.
  const pet = await Pet.findOneAndUpdate(
    { _id: req.params.id, moderationStatus: 'PENDING' },
    {
      $set: {
        moderationStatus: decision,
        rejectionReason: decision === 'REJECTED' ? reason : '',
        reviewedAt: new Date(),
        reviewedBy: req.user.id
      }
    },
    { new: true }
  );

  if (!pet) {
    return res.status(409).json({ message: 'This ad was already reviewed or no longer exists.' });
  }

  await Notification.create({
    user: pet.owner,
    title: decision === 'APPROVED' ? 'Your ad is live! 🎉' : 'Your ad was not approved',
    message: decision === 'APPROVED'
      ? `"${pet.title}" passed review and is now visible to buyers.`
      : `"${pet.title}" was not approved: ${/[.!?]$/.test(reason) ? reason : `${reason}.`} Edit the ad to fix it and resubmit.`,
    type: 'MODERATION',
    link: decision === 'APPROVED' ? `/pet/${pet._id}` : '/profile?tab=ads'
  }).catch((error) => console.error('Notification error:', error.message));

  return res.json({ message: decision === 'APPROVED' ? 'Ad approved.' : 'Ad rejected.', pet });
}

router.patch('/pets/:id/approve', (req, res) => review(req, res, 'APPROVED'));
router.patch('/pets/:id/reject', (req, res) => review(req, res, 'REJECTED'));

module.exports = router;
