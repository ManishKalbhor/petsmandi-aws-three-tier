// ==================================================
// DESIGN PATTERN: OBSERVER  (wiring)
// --------------------------------------------------
// One shared subject for purchase events, with both observers attached.
// Used by routes/purchaseRequests.js and services/confirmPurchasePayment.js
//
//   await purchaseEvents.notify({ userId, title, message, link });
// ==================================================
const EventSubject = require('./EventSubject');
const NotificationObserver = require('./NotificationObserver');
const PurchaseHistoryObserver = require('./PurchaseHistoryObserver');

const purchaseEvents = new EventSubject();

purchaseEvents.subscribe(new NotificationObserver());
purchaseEvents.subscribe(new PurchaseHistoryObserver());

module.exports = purchaseEvents;
