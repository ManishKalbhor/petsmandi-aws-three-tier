const PurchaseRequest = require('../models/PurchaseRequest');
const Pet = require('../models/Pet');
const Notification = require('../models/Notification');

// An accepted request reserves the pet. If the buyer never starts payment,
// release the pet so the seller can sell to someone else.
// Requests where checkout was started (PAYMENT_IN_PROGRESS) are left alone,
// because money may already be on its way; those need the cancel check.
const RESERVATION_HOURS = Number(process.env.RESERVATION_HOURS || 48);

async function expireReservations() {
  const cutoff = new Date(Date.now() - RESERVATION_HOURS * 60 * 60 * 1000);

  const stale = await PurchaseRequest.find({
    status: 'APPROVED',
    paymentStatus: 'PAYMENT_PENDING',
    approvedAt: { $lt: cutoff }
  }).limit(100);

  for (const purchase of stale) {
    // Conditional update so a payment starting at the same moment wins.
    const updated = await PurchaseRequest.findOneAndUpdate(
      { _id: purchase._id, status: 'APPROVED', paymentStatus: 'PAYMENT_PENDING' },
      {
        $set: { status: 'CANCELLED', orderStatus: 'CANCELLED', paymentStatus: 'ORDER_CANCELLED' },
        $push: {
          statusHistory: {
            status: 'CANCELLED',
            note: `Reservation expired: no payment within ${RESERVATION_HOURS} hours.`
          }
        }
      },
      { new: true }
    );

    if (!updated) continue;

    await Pet.findOneAndUpdate(
      { _id: purchase.pet, status: 'RESERVED', isSold: false },
      { $set: { status: 'AVAILABLE' } }
    );

    await Notification.insertMany([
      {
        user: purchase.buyer,
        title: 'Reservation expired',
        message: `Your reservation expired because payment wasn't made within ${RESERVATION_HOURS} hours.`,
        link: '/profile'
      },
      {
        user: purchase.seller,
        title: 'Reservation expired',
        message: 'The buyer did not pay in time, so your pet is available again.',
        link: '/profile'
      }
    ]).catch((error) => console.error('Notification error:', error.message));
  }

  return stale.length;
}

function startReservationExpiryJob() {
  const run = () => expireReservations()
    .catch((error) => console.error('Reservation expiry failed:', error.message));

  run();
  setInterval(run, 15 * 60 * 1000).unref();
}

module.exports = { expireReservations, startReservationExpiryJob };
