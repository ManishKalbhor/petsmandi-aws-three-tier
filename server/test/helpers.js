// Shared setup for the API tests.
// Tests use their OWN database (petsmandi_test) which is wiped before each
// test file, so real data is never touched. Requires MongoDB running locally
// (or set TEST_MONGO_URI).
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/petsmandi_test';
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.ALLOW_DEV_OTP = 'true';
process.env.DEMO_MOBILE_OTP = 'true';
process.env.ADMIN_EMAILS = 'admin@test.local';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';

if (!/_test(\?|$)/.test(process.env.MONGO_URI.split('/').pop())) {
  throw new Error('Refusing to run tests: the test database name must end with "_test".');
}

const mongoose = require('mongoose');
const request = require('supertest');
const { app, connectDB } = require('../server');
const User = require('../models/User');

const PASSWORD = 'TestPassw0rd!x';
let phoneCounter = 0;

async function setup() {
  await connectDB();
  await mongoose.connection.db.dropDatabase();
  // Unique indexes are needed by some tests (e.g. one review per order).
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
}

async function teardown() {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
}

// Registers a user through the real OTP flow and returns { token, id, email, agent helpers }.
async function registerUser(tag, { email } = {}) {
  phoneCounter += 1;
  const phone = `9${String(100000000 + process.pid % 1000 * 1000 + phoneCounter).slice(-9)}`;
  const userEmail = email || `${tag}-${phoneCounter}@test.local`;

  const otp = await request(app).post('/api/auth/send-otp').send({ email: userEmail, phone });
  if (otp.status !== 200) throw new Error(`send-otp failed: ${JSON.stringify(otp.body)}`);
  await request(app).post('/api/auth/verify-mobile-otp').send({ phone, otp: otp.body.devOtp });
  const res = await request(app).post('/api/auth/register').send({
    name: `Test ${tag}`, email: userEmail, phone, password: PASSWORD, confirmPassword: PASSWORD
  });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);

  return { token: res.body.token, id: res.body.user.id, email: userEmail, phone };
}

async function registerAdmin() {
  const admin = await registerUser('admin', { email: 'admin@test.local' });
  await User.updateOne({ _id: admin.id }, { $set: { role: 'ADMIN' } });
  return admin;
}

// Authenticated request helper: api(token).get('/api/...')
function api(token) {
  const agent = request(app);
  const wrap = (method) => (path) => {
    const req = agent[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  return { get: wrap('get'), post: wrap('post'), put: wrap('put'), patch: wrap('patch'), delete: wrap('delete') };
}

const LISTING = {
  title: 'Friendly Labrador',
  category: 'Dog',
  breed: 'Labrador',
  age: '1',
  price: '20000',
  location: 'Pune',
  description: 'Healthy, playful and fully vaccinated. Meet before you buy.'
};

// A valid 1x1 PNG, for photo upload tests.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function postListing(token, overrides = {}, { photos = 0 } = {}) {
  const req = api(token).post('/api/pets');
  Object.entries({ ...LISTING, ...overrides }).forEach(([key, value]) => req.field(key, String(value)));
  for (let i = 0; i < photos; i += 1) req.attach('images', TINY_PNG, { filename: `p${i}.png`, contentType: 'image/png' });
  return req;
}

// Posts a listing and has the admin approve it, returning the approved pet.
async function postApprovedListing(sellerToken, adminToken, overrides = {}) {
  const created = await postListing(sellerToken, overrides);
  if (created.status !== 201) throw new Error(`post failed: ${JSON.stringify(created.body)}`);
  const approved = await api(adminToken).patch(`/api/admin/pets/${created.body._id}/approve`);
  if (approved.status !== 200) throw new Error(`approve failed: ${JSON.stringify(approved.body)}`);
  return approved.body.pet;
}

module.exports = {
  app, request, api, setup, teardown, registerUser, registerAdmin,
  postListing, postApprovedListing, LISTING, TINY_PNG, PASSWORD
};
