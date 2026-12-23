const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, setup, teardown, registerUser, registerAdmin, postApprovedListing } = require('./helpers');
const PurchaseRequest = require('../models/PurchaseRequest');

let seller;
let buyer;
let other;
let admin;

before(async () => {
  await setup();
  seller = await registerUser('seller');
  buyer = await registerUser('buyer');
  other = await registerUser('other');
  admin = await registerAdmin();
});
after(teardown);

// Creates an order and moves it to the given state directly (payment itself
// needs Razorpay, which isn't available in tests).
async function orderIn(orderStatus) {
  const pet = await postApprovedListing(seller.token, admin.token);
  const created = await api(buyer.token).post('/api/purchase-requests').send({ petId: pet._id, amount: pet.price });
  await PurchaseRequest.updateOne({ _id: created.body._id }, {
    $set: { orderStatus, status: orderStatus === 'COMPLETED' ? 'COMPLETED' : 'PENDING' }
  });
  return created.body._id;
}

const rate = (token, purchaseRequestId, rating, comment) =>
  api(token).post('/api/reviews').send({ purchaseRequestId, rating, comment });

test('cannot rate before the order is completed', async () => {
  const id = await orderIn('PENDING_PAYMENT');
  assert.equal((await rate(buyer.token, id, 5)).status, 409);
});

test('only the buyer can rate, with 1-5 stars', async () => {
  const id = await orderIn('COMPLETED');
  assert.equal((await rate(other.token, id, 5)).status, 403);
  assert.equal((await rate(buyer.token, id, 0)).status, 400);
  assert.equal((await rate(buyer.token, id, 6)).status, 400);
});

test('buyer rates once per order and the seller average updates', async () => {
  const first = await orderIn('COMPLETED');
  const second = await orderIn('COMPLETED');

  assert.equal((await rate(buyer.token, first, 5, 'Lovely pup, as described')).status, 201);
  assert.equal((await rate(buyer.token, first, 1)).status, 409, 'no second review for the same order');
  assert.equal((await rate(buyer.token, second, 4)).status, 201);

  const summary = await api().get(`/api/reviews/seller/${seller.id}`);
  assert.equal(summary.status, 200);
  assert.equal(summary.body.count, 2);
  assert.equal(summary.body.average, 4.5);
  assert.ok(summary.body.items.some((r) => r.comment === 'Lovely pup, as described'));
  assert.ok(summary.body.items.every((r) => !r.buyerName.includes(' ')), 'only first names are shown');

  const mine = await api(buyer.token).get('/api/reviews/mine');
  assert.equal(mine.body.length, 2);

  const notes = await api(seller.token).get('/api/notifications');
  assert.ok(notes.body.items.some((n) => n.title.includes('star review')));
});
