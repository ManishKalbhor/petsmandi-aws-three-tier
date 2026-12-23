const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, setup, teardown, registerUser, registerAdmin, PASSWORD } = require('./helpers');
const User = require('../models/User');

before(setup);
after(teardown);

test('register requires a verified mobile number', async () => {
  const res = await api().post('/api/auth/register').send({
    name: 'No Otp', email: 'nootp@test.local', phone: '9123456780', password: PASSWORD, confirmPassword: PASSWORD
  });
  assert.equal(res.status, 403);
});

test('weak passwords are rejected', async () => {
  const res = await api().post('/api/auth/register').send({
    name: 'Weak', email: 'weak@test.local', phone: '9123456781', password: 'short', confirmPassword: 'short'
  });
  assert.equal(res.status, 400);
});

test('register and log in with email or phone', async () => {
  const user = await registerUser('login');
  const byEmail = await api().post('/api/auth/login').send({ identifier: user.email, password: PASSWORD });
  assert.equal(byEmail.status, 200);
  assert.equal(byEmail.body.user.role, 'USER');
  const byPhone = await api().post('/api/auth/login').send({ identifier: user.phone, password: PASSWORD });
  assert.equal(byPhone.status, 200);
  const wrong = await api().post('/api/auth/login').send({ identifier: user.email, password: 'Wrong-Passw0rd!' });
  assert.equal(wrong.status, 401);
});

test('protected routes need a valid token', async () => {
  assert.equal((await api().get('/api/wishlist')).status, 401);
  assert.equal((await api('not-a-token').get('/api/wishlist')).status, 401);
});

test('password reset logs out old sessions', async () => {
  const user = await registerUser('reset');
  const forgot = await api().post('/api/auth/forgot-password').send({ email: user.email });
  await api().post('/api/auth/verify-reset-otp').send({ email: user.email, otp: forgot.body.devOtp });
  const reset = await api().post('/api/auth/reset-password').send({ email: user.email, password: 'NewPassw0rd!xy', confirmPassword: 'NewPassw0rd!xy' });
  assert.equal(reset.status, 200);
  assert.equal((await api(user.token).get('/api/wishlist')).status, 401);
  const login = await api().post('/api/auth/login').send({ identifier: user.email, password: 'NewPassw0rd!xy' });
  assert.equal((await api(login.body.token).get('/api/wishlist')).status, 200);
});

test('only ADMIN_EMAILS accounts can be admins', async () => {
  const admin = await registerAdmin();
  assert.equal((await api(admin.token).get('/api/admin/stats')).status, 200);
  assert.equal((await api(admin.token).get('/api/auth/me')).body.user.role, 'ADMIN');

  const intruder = await registerUser('intruder');
  await User.updateOne({ _id: intruder.id }, { $set: { role: 'ADMIN' } });
  assert.equal((await api(intruder.token).get('/api/admin/stats')).status, 403);
  assert.equal((await api(intruder.token).get('/api/auth/me')).body.user.role, 'USER');
});
