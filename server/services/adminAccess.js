const User = require('../models/User');

// Only accounts whose email is listed in ADMIN_EMAILS (comma-separated)
// AND whose role is ADMIN get admin access. If ADMIN_EMAILS is empty,
// nobody is an admin. This way a changed database role alone can never
// grant admin access.
function allowedAdminEmails() {
  return String(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function isAllowedAdminEmail(email) {
  return allowedAdminEmails().includes(String(email || '').trim().toLowerCase());
}

// True if this user record counts as an admin.
function isAdminRecord(user) {
  return Boolean(user && user.role === 'ADMIN' && isAllowedAdminEmail(user.email));
}

async function isAdminUser(userId) {
  if (!userId) return false;
  const user = await User.findById(userId).select('role email').lean();
  return isAdminRecord(user);
}

module.exports = { allowedAdminEmails, isAllowedAdminEmail, isAdminRecord, isAdminUser };
