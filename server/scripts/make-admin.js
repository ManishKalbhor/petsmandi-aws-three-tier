// Gives (or removes) admin access for an existing account.
//   npm run make-admin -- someone@example.com
//   npm run make-admin -- someone@example.com --remove
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const User = require('../models/User');
const { allowedAdminEmails, isAllowedAdminEmail } = require('../services/adminAccess');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  const remove = process.argv.includes('--remove');

  if (!email || email.startsWith('--')) {
    console.error('Usage: npm run make-admin -- <email> [--remove]');
    process.exit(1);
  }

  if (!remove && !isAllowedAdminEmail(email)) {
    const allowed = allowedAdminEmails();
    console.error(`${email} is not in ADMIN_EMAILS, so it can't be an admin.`);
    console.error(allowed.length ? `Allowed admin emails: ${allowed.join(', ')}` : 'ADMIN_EMAILS is empty in server/.env.');
    console.error('Add the email to ADMIN_EMAILS in server/.env first if you really want another admin.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  const user = await User.findOneAndUpdate(
    { email },
    { $set: { role: remove ? 'USER' : 'ADMIN' } },
    { new: true }
  );

  if (!user) {
    console.error(`No account found with email ${email}. Register it on the website first.`);
    process.exitCode = 1;
  } else {
    console.log(`${user.name} <${user.email}> is now ${user.role === 'ADMIN' ? 'an ADMIN' : 'a regular USER'}.`);
    console.log('They may need to refresh the page to see the Admin menu.');
  }

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
