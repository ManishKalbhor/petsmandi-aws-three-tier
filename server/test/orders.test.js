const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, setup, teardown, registerUser, registerAdmin, postApprovedListing } = require('./helpers');
const PurchaseRequest = require('../models/PurchaseRequest');
const Pet = require('../models/Pet');
const { expireReservations } = require('../services/expireReservations');

let seller;
let buyerA;
let buyerB;
let admin;

before(async () => {
  await setup();
  seller = await registerUser('seller');
  buyerA = await registerUser('buyera');
  buyerB = await registerUser('buyerb');
  admin = await registerAdmin();
});
after(teardown);

const request = (token, pet) => api(token).post('/api/purchase-requests').send({ petId: pet._id, amount: pet.price });

test('amount must match the listing price', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  const res = await api(buyerA.token).post('/api/purchase-requests').send({ petId: pet._id, amount: 1 });
  assert.equal(res.status, 400);
});

test('sellers cannot buy their own pet', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  assert.equal((await request(seller.token, pet)).status, 400);
});

test('accepting one buyer reserves the pet and declines the others', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  const a = await request(buyerA.token, pet);
  const b = await request(buyerB.token, pet);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);

  const approve = await api(seller.token).patch(`/api/purchase-requests/${a.body._id}/approve`);
  assert.equal(approve.status, 200);
  assert.equal((await Pet.findById(pet._id)).status, 'RESERVED');
  assert.equal((await PurchaseRequest.findById(b.body._id)).status, 'REJECTED');

  const notes = await api(buyerB.token).get('/api/notifications');
  assert.ok(notes.body.items.some((n) => n.title === 'Pet reserved for another buyer'));
});

test('seller can cancel a reservation and the pet becomes available', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  const a = await request(buyerA.token, pet);
  await api(seller.token).patch(`/api/purchase-requests/${a.body._id}/approve`);
  assert.equal((await api(seller.token).delete(`/api/pets/${pet._id}`)).status, 409, 'cannot delete while reserved');

  const cancel = await api(seller.token).patch(`/api/purchase-requests/${a.body._id}/status`).send({ action: 'CANCEL' });
  assert.equal(cancel.status, 200);
  assert.equal((await Pet.findById(pet._id)).status, 'AVAILABLE');
});

test('strangers cannot act on someone else\'s order', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  const a = await request(buyerA.token, pet);
  assert.equal((await api(buyerB.token).patch(`/api/purchase-requests/${a.body._id}/approve`)).status, 403);
  assert.equal((await api(buyerB.token).patch(`/api/purchase-requests/${a.body._id}/status`).send({ action: 'CANCEL' })).status, 403);
});

test('cancelling is blocked once a payment is under review', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  const a = await request(buyerA.token, pet);
  await api(seller.token).patch(`/api/purchase-requests/${a.body._id}/approve`);
  await PurchaseRequest.updateOne({ _id: a.body._id }, { $set: { paymentReconciliationStatus: 'REVIEW_REQUIRED' } });
  const cancel = await api(buyerA.token).patch(`/api/purchase-requests/${a.body._id}/status`).send({ action: 'CANCEL' });
  assert.equal(cancel.status, 409);
});

test('unpaid reservations expire and release the pet', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  const a = await request(buyerA.token, pet);
  await api(seller.token).patch(`/api/purchase-requests/${a.body._id}/approve`);
  await PurchaseRequest.updateOne({ _id: a.body._id }, { $set: { approvedAt: new Date(Date.now() - 49 * 3600 * 1000) } });

  await expireReservations();

  assert.equal((await PurchaseRequest.findById(a.body._id)).status, 'CANCELLED');
  assert.equal((await Pet.findById(pet._id)).status, 'AVAILABLE');
});

test('deleting an ad closes pending requests', async () => {
  const pet = await postApprovedListing(seller.token, admin.token);
  const a = await request(buyerA.token, pet);
  assert.equal((await api(seller.token).delete(`/api/pets/${pet._id}`)).status, 200);
  assert.equal((await PurchaseRequest.findById(a.body._id)).status, 'CANCELLED');
});
