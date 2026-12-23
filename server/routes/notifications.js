const express = require('express');
const auth = require('../middleware/auth');
const Notification = require('../models/Notification');

const router = express.Router();
router.use(auth);

// Latest notifications plus the unread count for the navbar bell.
router.get('/', async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    Notification.countDocuments({ user: req.user.id, read: false })
  ]);

  res.json({ items, unread });
});

router.patch('/read-all', async (req, res) => {
  await Notification.updateMany(
    { user: req.user.id, read: false },
    { $set: { read: true } }
  );

  res.json({ unread: 0 });
});

module.exports = router;
