// ==================================================
// DESIGN PATTERN: OBSERVER  (Concrete Observer #1)
// --------------------------------------------------
// When a purchase event happens, store an in-app notification for the
// user (shown under the bell icon / GET /api/notifications).
// ==================================================
const Notification = require('../../models/Notification');

class NotificationObserver {
  async update({ userId, title, message, link = '/profile' }) {
    try {
      await Notification.create({
        user: userId,
        title,
        message,
        type: 'INFO',
        link
      });
    } catch (error) {
      console.error('Notification error:', error.message);
    }
  }
}

module.exports = NotificationObserver;
