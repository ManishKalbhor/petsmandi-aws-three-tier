const jwt = require('jsonwebtoken');
const User = require('../models/User');

const OBJECT_ID = /^[a-f\d]{24}$/i;

// Returns the decoded token payload, or null if the header is missing/invalid.
function readToken(req) {
  const authorization = req.header('Authorization') || '';
  const [scheme, token, ...extra] = authorization.trim().split(/\s+/);

  if (scheme !== 'Bearer' || !token || extra.length > 0) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256']
    });

    if (!decoded || typeof decoded.id !== 'string' || !OBJECT_ID.test(decoded.id)) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

// A token stays valid only while the account exists and its version matches
// the account's tokenVersion. A password reset increases the version, which
// logs out every session issued before it (exactly, regardless of timing).
// Tokens issued before versions existed have no "v" and count as version 0.
async function isTokenStillValid(decoded) {
  const user = await User.findById(decoded.id)
    .select('tokenVersion')
    .lean();

  if (!user) return false;

  if ((decoded.v || 0) !== (user.tokenVersion || 0)) {
    return false;
  }

  return true;
}

// Required authentication.
async function auth(req, res, next) {
  const decoded = readToken(req);

  if (!decoded) {
    return res.status(401).json({ message: 'Please log in to continue.' });
  }

  if (!(await isTokenStillValid(decoded))) {
    return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
  }

  req.user = decoded;
  return next();
}

// Optional authentication: sets req.user when a valid token is sent,
// otherwise continues as a guest.
auth.optional = async function optionalAuth(req, res, next) {
  const decoded = readToken(req);

  if (decoded && (await isTokenStillValid(decoded))) {
    req.user = decoded;
  }

  return next();
};

auth.isTokenStillValid = isTokenStillValid;

module.exports = auth;
