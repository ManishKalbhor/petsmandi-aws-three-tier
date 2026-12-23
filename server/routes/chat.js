
const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

const Message = require('../models/Message');
const auth = require('../middleware/auth');

// Get all conversations for the logged-in user
router.get('/conversations', auth, async (req, res) => {
  try {
    const userId = req.user.id;

    const messages = await Message.find({
      $or: [
        { sender: userId },
        { receiver: userId }
      ]
    })
      .sort({ createdAt: -1 })
      .populate('sender', 'name')
      .populate('receiver', 'name')
      .populate('pet', 'title images isSold status')
      .limit(2000)
      .lean();

    const conversations = new Map();

    for (const message of messages) {
      if (!message.pet || !message.sender || !message.receiver) {
        continue;
      }

      const senderId = String(message.sender._id);
      const receiverId = String(message.receiver._id);

      const otherUser =
        senderId === String(userId)
          ? message.receiver
          : message.sender;

      const petId = String(message.pet._id);
      const otherUserId = String(otherUser._id);

      const key = `${petId}_${otherUserId}`;

      // Messages are sorted newest first.
      // Keep only the latest message for each conversation.
      if (conversations.has(key)) {
        continue;
      }

      conversations.set(key, {
        petId,
        otherUserId,
        otherUserName: otherUser.name || 'User',
        petImage: message.pet.images?.[0] || '',
        petTitle: message.pet.title,
        isSold:
          message.pet.isSold ||
          message.pet.status === 'SOLD',
        lastMessage: message.content
      });
    }

    res.json(Array.from(conversations.values()));
  } catch (error) {
    console.error('Fetch conversations failed:', error);

    res.status(500).json({
      message: 'Unable to load conversations.'
    });
  }
});

// Get messages for a particular pet and another user
router.get('/:petId/:otherUserId', auth, async (req, res) => {
  try {
    const { petId, otherUserId } = req.params;

    if (
      !mongoose.isValidObjectId(petId) ||
      !mongoose.isValidObjectId(otherUserId)
    ) {
      return res.status(400).json({
        message: 'Invalid identifier.'
      });
    }

    const messages = await Message.find({
      pet: petId,
      $or: [
        { sender: req.user.id, receiver: otherUserId },
        { sender: otherUserId, receiver: req.user.id }
      ]
    }).sort({ createdAt: 1 });

    res.json(messages);
  } catch (error) {
    console.error('Fetch chat messages failed:', error);

    res.status(500).json({
      message: 'Unable to load messages.'
    });
  }
});

module.exports = router;
