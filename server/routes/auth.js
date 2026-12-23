
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const User = require('../models/User');
const EmailOtp = require('../models/EmailOtp');
const PhoneOtp = require('../models/PhoneOtp');
const { isAdminRecord } = require('../services/adminAccess');

const router = express.Router();

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_RESENDS = 5;

const loginAttempts = new Map();

setInterval(() => {
  const now = Date.now();

  for (const [key, value] of loginAttempts) {
    if (now >= value.until) {
      loginAttempts.delete(key);
    }
  }
}, 10 * 60 * 1000).unref();

function normalizeEmail(email = '') {
  return String(email).trim().toLowerCase();
}

function normalizePhone(phone = '') {
  return String(phone).replace(/\D/g, '').trim();
}

function devOtpAllowed() {
  return process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_DEV_OTP === 'true';
}

function demoMobileOtpEnabled() {
  return process.env.DEMO_MOBILE_OTP === 'true';
}

function createError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function isStrongPassword(password = '') {
  return typeof password === 'string' &&
    password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
}

function validateRegistration(body = {}) {
  const name = String(body.name || '').trim();
  const email = normalizeEmail(body.email);
  const phone = normalizePhone(body.phone);
  const password = body.password || '';

  if (!/^[A-Za-z\s]+$/.test(name)) {
    return 'Enter a valid full name.';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return 'Enter a valid 10-digit Indian mobile number.';
  }

  if (!isStrongPassword(password)) {
    return 'Password does not meet the security requirements.';
  }

  if (password !== body.confirmPassword) {
    return 'Passwords do not match.';
  }

  return null;
}

function otpHash(identifier, purpose, otp) {
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update(`${identifier}:${purpose}:${otp}`)
    .digest('hex');
}

function safeHashCompare(savedHash, generatedHash) {
  if (
    typeof savedHash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(savedHash)
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(savedHash, 'hex'),
    Buffer.from(generatedHash, 'hex')
  );
}

function createToken(user) {
  return jwt.sign(
    {
      v: user.tokenVersion || 0,
      id: user._id.toString(),
      name: user.name
    },
    process.env.JWT_SECRET,
    {
      expiresIn: '7d',
      algorithm: 'HS256'
    }
  );
}

async function sendOtpSms(phone, otp) {
  throw createError(
    'SMS verification is not configured yet. Please contact PetsMandi support.',
    503
  );
}

async function sendOtpEmail(email, otp, purpose) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    if (devOtpAllowed()) {
      return { delivered: false, devOtp: otp };
    }

    throw createError(
      'Email service is not configured. Please contact PetsMandi support.',
      503
    );
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: email,
    subject: purpose === 'registration'
      ? 'Verify your PetsMandi account'
      : 'Reset your PetsMandi password',
    text: `Your PetsMandi verification code is ${otp}. It expires in 5 minutes and can be used once.`,
    html: `<p>Your PetsMandi verification code is <strong>${otp}</strong>.</p><p>It expires in 5 minutes and can be used once.</p>`
  });

  return { delivered: true };
}

async function issueOtp(Model, identifierField, identifier, purpose, payload = {}) {
  const now = new Date();

  const existing = await Model.findOne({
    [identifierField]: identifier,
    purpose
  });

  if (existing && existing.resendCount >= MAX_RESENDS) {
    throw createError(
      'OTP resend limit reached. Please try again later.',
      429
    );
  }

  if (existing && existing.resendAt > now) {
    throw createError(
      'Please wait before requesting another OTP.',
      429
    );
  }

  const otp = String(
    crypto.randomInt(0, 1000000)
  ).padStart(6, '0');

  await Model.deleteOne({
    [identifierField]: identifier,
    purpose
  });

  await Model.create({
    [identifierField]: identifier,
    purpose,
    otpHash: otpHash(identifier, purpose, otp),
    payload,
    expiresAt: new Date(now.getTime() + OTP_TTL_MS),
    resendAt: new Date(now.getTime() + RESEND_COOLDOWN_MS),
    attempts: 0,
    resendCount: (existing?.resendCount || 0) + 1,
    consumed: false
  });

  return otp;
}

function handleRouteError(res, error, fallback) {
  if (error.code === 11000) {
    return res.status(409).json({
      message: 'Email or mobile number already registered.'
    });
  }

  return res.status(error.status || 500).json({
    message: error.status
      ? error.message
      : fallback
  });
}

// SEND MOBILE OTP
router.post('/send-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const phone = normalizePhone(req.body.phone);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        message: 'Enter a valid email address.'
      });
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return res.status(400).json({
        message: 'Enter a valid 10-digit Indian mobile number.'
      });
    }

    if (await User.exists({ email })) {
      return res.status(409).json({
        message: 'Email is already registered.'
      });
    }

    if (await User.exists({ phone })) {
      return res.status(409).json({
        message: 'Mobile number is already registered.'
      });
    }

    const otp = await issueOtp(
      PhoneOtp,
      'phone',
      phone,
      'registration',
      { email }
    );

    let delivery;

    if (demoMobileOtpEnabled()) {
      delivery = { delivered: false, devOtp: otp };
    } else {
      try {
        await sendOtpSms(phone, otp);
        delivery = { delivered: true };
      } catch (error) {
        await PhoneOtp.deleteOne({
          phone,
          purpose: 'registration'
        });
        throw error;
      }
    }

    return res.json({
      success: true,
      message: delivery.devOtp
        ? 'Verification code generated.'
        : 'Verification code sent to your mobile number.',
      devOtp: delivery.devOtp
    });
  } catch (error) {
    return handleRouteError(res, error, 'Unable to send OTP.');
  }
});

// VERIFY MOBILE OTP
router.post('/verify-mobile-otp', async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const otp = String(req.body.otp || '');

    const record = await PhoneOtp.findOne({
      phone,
      purpose: 'registration',
      consumed: false,
      expiresAt: { $gt: new Date() }
    });

    if (!record) {
      return res.status(400).json({
        message: 'Please request a new OTP.'
      });
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      return res.status(429).json({
        message: 'Too many incorrect OTP attempts. Please request a new OTP.'
      });
    }

    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        message: 'Invalid OTP.'
      });
    }

    const expectedHash = otpHash(
      phone,
      'registration',
      otp
    );

    if (!safeHashCompare(record.otpHash, expectedHash)) {
      record.attempts += 1;
      await record.save();

      return res.status(400).json({
        message: 'Invalid OTP.'
      });
    }

    record.consumed = true;
    await record.save();

    return res.json({
      success: true,
      message: 'Mobile number verified successfully.'
    });
  } catch (error) {
    return handleRouteError(res, error, 'Unable to verify OTP.');
  }
});

// REGISTER
router.post('/register', async (req, res) => {
  try {
    const validationError = validateRegistration(req.body);

    if (validationError) {
      return res.status(400).json({
        message: validationError
      });
    }

    const email = normalizeEmail(req.body.email);
    const phone = normalizePhone(req.body.phone);

    if (await User.exists({ email })) {
      return res.status(409).json({
        message: 'Email already registered.'
      });
    }

    if (await User.exists({ phone })) {
      return res.status(409).json({
        message: 'Mobile number already registered.'
      });
    }

    const verification = await PhoneOtp.findOne({
      phone,
      purpose: 'registration',
      consumed: true,
      expiresAt: { $gt: new Date() },
      'payload.email': email
    });

    if (!verification) {
      return res.status(403).json({
        message: 'Please verify your mobile number before creating an account.'
      });
    }

    const passwordHash = await bcrypt.hash(
      req.body.password,
      12
    );

    const user = await User.create({
      name: String(req.body.name).trim(),
      email,
      phone,
      password: passwordHash,
      emailVerified: true
    });

    await PhoneOtp.deleteOne({
      _id: verification._id
    });

    const token = createToken(user);

    return res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: isAdminRecord(user) ? 'ADMIN' : 'USER'
      }
    });
  } catch (error) {
    console.error('Registration failed:', error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        message: 'Email or mobile number already registered.'
      });
    }

    return res.status(error.name === 'ValidationError' ? 400 : 500).json({
      message: 'Unable to create your account. Please check your details and try again.'
    });
  }
});

// LOGIN
router.post('/login', async (req, res) => {
  try {
    const identifier = String(
      req.body.identifier || req.body.email || ''
    ).trim().toLowerCase();

    if (!identifier || typeof req.body.password !== 'string') {
      return res.status(400).json({
        message: 'Enter your email/mobile number and password.'
      });
    }

    // Key on IP + identifier so a stranger can't lock someone else out
    // just by typing their email wrong from another network.
    const key = `${req.ip}|${identifier}`;
    const now = Date.now();
    const attempt = loginAttempts.get(key);

    if (attempt && attempt.count >= 10 && now < attempt.until) {
      return res.status(429).json({
        message: 'Too many login attempts. Please try again later.'
      });
    }

    const user = await User.findOne({
      $or: [
        { email: identifier },
        { phone: identifier }
      ]
    });

    if (!user || !(await bcrypt.compare(req.body.password, user.password))) {
      const next = !attempt || now >= attempt.until
        ? { count: 1, until: now + 15 * 60 * 1000 }
        : { ...attempt, count: attempt.count + 1 };

      loginAttempts.set(key, next);

      return res.status(401).json({
        message: 'Invalid email/mobile or password.'
      });
    }

    if (user.emailVerified === false) {
      return res.status(403).json({
        message: 'Please verify your email before logging in.'
      });
    }

    loginAttempts.delete(key);

    const token = createToken(user);

    return res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: isAdminRecord(user) ? 'ADMIN' : 'USER'
      }
    });
  } catch (error) {
    console.error('Login failed:', error.message);

    return res.status(500).json({
      message: 'Unable to log in right now. Please try again.'
    });
  }
});

// FORGOT PASSWORD
router.post('/forgot-password', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);

    const genericMessage =
      'If this email is registered, a verification code has been sent to it.';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        message: 'Enter a valid email address.'
      });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.json({
        success: true,
        message: genericMessage
      });
    }

    const otp = await issueOtp(
      EmailOtp,
      'email',
      email,
      'password-reset'
    );

    const delivery = await sendOtpEmail(
      email,
      otp,
      'password-reset'
    );

    if (delivery.devOtp) {
      return res.json({
        success: true,
        message: 'Development mode: the OTP is shown below instead of being emailed.',
        devOtp: delivery.devOtp
      });
    }

    return res.json({
      success: true,
      message: genericMessage
    });
  } catch (error) {
    return handleRouteError(
      res,
      error,
      'Unable to process your request right now.'
    );
  }
});

// VERIFY RESET OTP
router.post('/verify-reset-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = String(req.body.otp || '');

    const record = await EmailOtp.findOne({
      email,
      purpose: 'password-reset',
      consumed: false,
      expiresAt: { $gt: new Date() }
    });

    if (!record) {
      return res.status(400).json({
        message: 'Please request a new reset OTP.'
      });
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      return res.status(429).json({
        message: 'Too many incorrect OTP attempts.'
      });
    }

    if (!/^\d{6}$/.test(otp)) {
      record.attempts += 1;
      await record.save();

      return res.status(400).json({
        message: 'Invalid OTP.'
      });
    }

    const expectedHash = otpHash(
      email,
      'password-reset',
      otp
    );

    if (!safeHashCompare(record.otpHash, expectedHash)) {
      record.attempts += 1;
      await record.save();

      return res.status(400).json({
        message: 'Invalid OTP.'
      });
    }

    record.consumed = true;
    await record.save();

    return res.json({
      success: true,
      message: 'Identity verified.'
    });
  } catch (error) {
    return handleRouteError(
      res,
      error,
      'Unable to verify reset OTP.'
    );
  }
});

// RESET PASSWORD
router.post('/reset-password', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        message: 'Password does not meet the security requirements.'
      });
    }

    if (password !== req.body.confirmPassword) {
      return res.status(400).json({
        message: 'Passwords do not match.'
      });
    }

    const verification = await EmailOtp.findOne({
      email,
      purpose: 'password-reset',
      consumed: true,
      expiresAt: { $gt: new Date() }
    });

    const user = verification
      ? await User.findOne({ email })
      : null;

    if (!verification || !user) {
      return res.status(403).json({
        message: 'Verify the reset OTP before changing your password.'
      });
    }

    user.password = await bcrypt.hash(password, 12);
    // Invalidates every login token issued before this moment.
    user.passwordChangedAt = new Date();
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await EmailOtp.deleteOne({
      _id: verification._id
    });

    return res.json({
      success: true,
      message: 'Password reset successfully.'
    });
  } catch (error) {
    return handleRouteError(
      res,
      error,
      'Unable to reset your password.'
    );
  }
});

// CURRENT USER (refreshes name/role stored in the browser)
router.get('/me', require('../middleware/auth'), async (req, res) => {
  const user = await User.findById(req.user.id).select('name email phone role').lean();

  if (!user) {
    return res.status(401).json({ message: 'Please log in to continue.' });
  }

  return res.json({
    user: { id: user._id, name: user.name, email: user.email, phone: user.phone, role: isAdminRecord(user) ? 'ADMIN' : 'USER' }
  });
});

module.exports = router;
