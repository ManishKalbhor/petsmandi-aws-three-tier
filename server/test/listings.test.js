const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, setup, teardown, registerUser, registerAdmin, postListing, postApprovedListing, LISTING, TINY_PNG } = require('./helpers');

let seller;
let buyer;
let admin;

before(async () => {
  await setup();
  seller = await registerUser('seller');
  buyer = await registerUser('buyer');
  admin = await registerAdmin();
});
after(teardown);

test('new ads wait for review and are hidden from buyers', async () => {
  const created = await postListing(seller.token, { title: 'Hidden pup' });
  assert.equal(created.status, 201);
  assert.equal(created.body.moderationStatus, 'PENDING');

  const list = await api().get('/api/pets').query({ search: 'Hidden pup' });
  assert.equal(list.body.items.length, 0);
  assert.equal((await api().get(`/api/pets/${created.body._id}`)).status, 404);
  assert.equal((await api(buyer.token).get(`/api/pets/${created.body._id}`)).status, 404);
  assert.equal((await api(seller.token).get(`/api/pets/${created.body._id}`)).status, 200);
  assert.equal((await api(buyer.token).post('/api/purchase-requests').send({ petId: created.body._id, amount: 20000 })).status, 409);
});

test('admin rejects with a reason, seller resubmits, admin approves', async () => {
  const created = await postListing(seller.token, { title: 'Review me' });
  const id = created.body._id;

  assert.equal((await api(admin.token).patch(`/api/admin/pets/${id}/reject`).send({ reason: '' })).status, 400);
  const rejected = await api(admin.token).patch(`/api/admin/pets/${id}/reject`).send({ reason: 'Photos are unclear' });
  assert.equal(rejected.body.pet.moderationStatus, 'REJECTED');

  const resubmit = await api(seller.token).put(`/api/pets/${id}`).send({ ...LISTING, title: 'Review me (fixed)' });
  assert.equal(resubmit.body.moderationStatus, 'PENDING');

  const approved = await api(admin.token).patch(`/api/admin/pets/${id}/approve`);
  assert.equal(approved.body.pet.moderationStatus, 'APPROVED');
  assert.equal((await api().get(`/api/pets/${id}`)).status, 200);
});

test('regular users cannot use the admin API', async () => {
  assert.equal((await api(seller.token).get('/api/admin/pets')).status, 403);
  assert.equal((await api().get('/api/admin/pets')).status, 401);
});

test('phone numbers only for logged-in users, never in the list', async () => {
  const pet = await postApprovedListing(seller.token, admin.token, { title: 'Phone check' });
  assert.equal((await api().get(`/api/pets/${pet._id}`)).body.owner.phone, undefined);
  assert.equal((await api(buyer.token).get(`/api/pets/${pet._id}`)).body.owner.phone, seller.phone);
  const list = await api().get('/api/pets');
  assert.ok(list.body.items.every((item) => !item.owner?.phone));
});

test('filters, sorting and pagination', async () => {
  await postApprovedListing(seller.token, admin.token, { title: 'Filter cat cheap', category: 'Cat', price: '1000', age: '0.3' });
  await postApprovedListing(seller.token, admin.token, { title: 'Filter cat mid', category: 'Cat', price: '5000', age: '2' });
  await postApprovedListing(seller.token, admin.token, { title: 'Filter cat pricey', category: 'Cat', price: '9000', age: '6' });

  const cats = await api().get('/api/pets').query({ category: 'Cat' });
  assert.equal(cats.body.total, 3);

  const range = await api().get('/api/pets').query({ category: 'Cat', minPrice: 2000, maxPrice: 9500 });
  assert.deepEqual(range.body.items.map((p) => p.title).sort(), ['Filter cat mid', 'Filter cat pricey']);

  const young = await api().get('/api/pets').query({ category: 'Cat', maxAge: 0.5 });
  assert.deepEqual(young.body.items.map((p) => p.title), ['Filter cat cheap']);

  const cheapFirst = await api().get('/api/pets').query({ category: 'Cat', sort: 'price_asc' });
  assert.deepEqual(cheapFirst.body.items.map((p) => p.price), [1000, 5000, 9000]);

  const page1 = await api().get('/api/pets').query({ category: 'Cat', sort: 'price_asc', limit: 2, page: 1 });
  const page2 = await api().get('/api/pets').query({ category: 'Cat', sort: 'price_asc', limit: 2, page: 2 });
  assert.equal(page1.body.items.length, 2);
  assert.equal(page1.body.hasMore, true);
  assert.deepEqual(page2.body.items.map((p) => p.price), [9000]);
  assert.equal(page2.body.hasMore, false);
});

test('photos: upload, then remove and add while editing', async () => {
  const created = await postListing(seller.token, { title: 'Photo pup' }, { photos: 2 });
  assert.equal(created.status, 201);
  assert.equal(created.body.images.length, 2);
  const [first, second] = created.body.images;

  const image = await api().get(first);
  assert.equal(image.status, 200);
  assert.equal(image.headers['content-type'], 'image/png');

  // Keep the second photo, drop the first, add one new photo.
  const req = api(seller.token).put(`/api/pets/${created.body._id}`);
  Object.entries({ ...LISTING, title: 'Photo pup' }).forEach(([k, v]) => req.field(k, String(v)));
  req.field('keepImages', JSON.stringify([second]));
  req.attach('images', TINY_PNG, { filename: 'new.png', contentType: 'image/png' });
  const edited = await req;
  assert.equal(edited.status, 200);
  assert.equal(edited.body.images.length, 2);
  assert.equal(edited.body.images[0], second);
  assert.equal((await api().get(first)).status, 404, 'removed photo is deleted');

  // Can't keep a photo that doesn't belong to this ad.
  const bad = api(seller.token).put(`/api/pets/${created.body._id}`);
  Object.entries(LISTING).forEach(([k, v]) => bad.field(k, String(v)));
  bad.field('keepImages', JSON.stringify(['/api/pets/images/000000000000000000000000']));
  assert.equal((await bad).status, 400);
});

test('only the owner can edit or delete', async () => {
  const pet = await postApprovedListing(seller.token, admin.token, { title: 'Owner only' });
  assert.equal((await api(buyer.token).put(`/api/pets/${pet._id}`).send(LISTING)).status, 403);
  assert.equal((await api(buyer.token).delete(`/api/pets/${pet._id}`)).status, 403);
  assert.equal((await api(seller.token).delete(`/api/pets/${pet._id}`)).status, 200);
  assert.equal((await api().get(`/api/pets/${pet._id}`)).status, 404);
});
