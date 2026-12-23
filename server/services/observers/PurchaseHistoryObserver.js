// ==================================================
// DESIGN PATTERN: OBSERVER  (Concrete Observer #2)
// --------------------------------------------------
// Listens to the same purchase events and writes a purchase-history log
// line on the server (who was told what, and when). The order's own
// history is still stored in PurchaseRequest.statusHistory as before.
// More observers (email, SMS, analytics...) can be added the same way.
// ==================================================
class PurchaseHistoryObserver {
  update({ userId, title, purchaseId, status }) {
    if (process.env.NODE_ENV === 'test') {
      return;
    }

    const parts = [
      `[PurchaseHistory] ${new Date().toISOString()}`,
      `user=${userId}`,
      purchaseId ? `purchase=${purchaseId}` : null,
      status ? `status=${status}` : null,
      `event="${title}"`
    ].filter(Boolean);

    console.log(parts.join(' '));
  }
}

module.exports = PurchaseHistoryObserver;
