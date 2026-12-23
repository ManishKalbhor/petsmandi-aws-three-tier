const auth = require('./auth');
const { isAdminUser } = require('../services/adminAccess');

// Requires a logged-in user who is an allowed admin (role ADMIN and email
// listed in ADMIN_EMAILS). Checked against the database on every request,
// so removing access takes effect immediately.
module.exports = [
  auth,
  async function requireAdmin(req, res, next) {
    if (!(await isAdminUser(req.user.id))) {
      return res.status(403).json({ message: 'Admin access required.' });
    }

    return next();
  }
];
