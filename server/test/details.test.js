const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, setup, teardown, registerUser, registerAdmin, postListing, postApprovedListing, LISTING } = require('./helpers');

let seller;
let admin;

before(async () => {
  await setup();
  seller = await registerUser('seller');
  admin = await registerAdmin();
});
after(teardown);

test('details are saved from a photo-upload (multipart) form', async () => {
  const res = await postListing(seller.token, {
    gender: 'FEMALE',
    color: 'Golden',
    vaccinated: 'YES',
    health: JSON.stringify({ dewormed: true, vetChecked: true, papers: false }),
    traits: JSON.stringify(['KID_FRIENDLY', 'PLAYFUL']),
    includes: JSON.stringify(['FOOD', 'TOYS'])
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.gender, 'FEMALE');
  assert.equal(res.body.color, 'Golden');
  assert.equal(res.body.vaccinated, 'YES');
  assert.deepEqual(res.body.health, { dewormed: true, vetChecked: true, microchipped: false, neutered: false, papers: false });
  assert.deepEqual(res.body.traits, ['KID_FRIENDLY', 'PLAYFUL']);
  assert.deepEqual(res.body.includes, ['FOOD', 'TOYS']);
});

test('details default sensibly when not given', async () => {
  const res = await postListing(seller.token);
  assert.equal(res.status, 201);
  assert.equal(res.body.gender, 'UNKNOWN');
  assert.equal(res.body.vaccinated, 'UNKNOWN');
  assert.deepEqual(res.body.traits, []);
});

test('invalid details are rejected', async () => {
  assert.equal((await postListing(seller.token, { gender: 'DRAGON' })).status, 400);
  assert.equal((await postListing(seller.token, { vaccinated: 'MAYBE' })).status, 400);
  assert.equal((await postListing(seller.token, { traits: JSON.stringify(['FLIES']) })).status, 400);
  const short = await postListing(seller.token, { description: 'Nice dog' });
  assert.equal(short.status, 400);
  assert.match(short.body.message, /at least 30 characters/);
});

test('details can be edited (JSON request)', async () => {
  const created = await postListing(seller.token);
  const edited = await api(seller.token).put(`/api/pets/${created.body._id}`).send({
    ...LISTING, gender: 'MALE', vaccinated: 'PARTIAL', health: { neutered: true }, traits: ['CALM']
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal(edited.body.gender, 'MALE');
  assert.equal(edited.body.vaccinated, 'PARTIAL');
  assert.equal(edited.body.health.neutered, true);
  assert.deepEqual(edited.body.traits, ['CALM']);
});

test('filter by gender and vaccinated', async () => {
  await postApprovedListing(seller.token, admin.token, { title: 'Filter boy', category: 'Bird', gender: 'MALE', vaccinated: 'YES' });
  await postApprovedListing(seller.token, admin.token, { title: 'Filter girl', category: 'Bird', gender: 'FEMALE', vaccinated: 'NO' });

  const boys = await api().get('/api/pets').query({ category: 'Bird', gender: 'MALE' });
  assert.deepEqual(boys.body.items.map((p) => p.title), ['Filter boy']);

  const vaccinated = await api().get('/api/pets').query({ category: 'Bird', vaccinated: 'YES' });
  assert.deepEqual(vaccinated.body.items.map((p) => p.title), ['Filter boy']);
});
