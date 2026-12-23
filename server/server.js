
const path = require('path');

// Load environment variables from server/.env
require('dotenv').config({
  path: path.join(__dirname, '.env')
});

const express = require('express');
require('express-async-errors');

const http = require('http');
const { Server } = require('socket.io');

const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const Message = require('./models/Message');
const Pet = require('./models/Pet');
const auth = require('./middleware/auth');
const { startReservationExpiryJob } = require('./services/expireReservations');

// --------------------------------------------------
// ENVIRONMENT CONFIGURATION
// --------------------------------------------------

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

const requiredVariables = [
  'MONGO_URI',
  'JWT_SECRET',
  'CLIENT_URL'
];

const missingVariables = requiredVariables.filter(
  (key) => !process.env[key]
);

if (missingVariables.length > 0) {
  console.error(
    `Missing environment variables: ${missingVariables.join(', ')}`
  );
  process.exit(1);
}

if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters long.');
  process.exit(1);
}

if (isProd && process.env.ALLOW_DEV_OTP === 'true') {
  console.error('ALLOW_DEV_OTP cannot be enabled in production.');
  process.exit(1);
}

if (isProd && process.env.DEMO_MOBILE_OTP === 'true') {
  console.warn(
    'NOTE: DEMO_MOBILE_OTP is on. Sign-up codes are shown on screen instead of ' +
    'being sent by SMS, so mobile numbers are not verified. When an SMS provider ' +
    'is connected, set DEMO_MOBILE_OTP=false.'
  );
}

if (!String(process.env.ADMIN_EMAILS || '').trim()) {
  console.warn('ADMIN_EMAILS is not set: nobody has admin access, so new ads cannot be reviewed.');
}

// --------------------------------------------------
// CORS CONFIGURATION
// --------------------------------------------------

const allowedOrigins = process.env.CLIENT_URL
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
const server = http.createServer(app);

const trustProxyHops = Number(
  process.env.TRUST_PROXY_HOPS || 1
);

if (
  !Number.isInteger(trustProxyHops) ||
  trustProxyHops < 0
) {
  console.error('Invalid TRUST_PROXY_HOPS configuration.');
  process.exit(1);
}

app.set('trust proxy', trustProxyHops);
app.disable('x-powered-by');

app.use(helmet({
  crossOriginResourcePolicy: {
    policy: 'cross-origin'
  }
}));

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false
}));

// --------------------------------------------------
// RAZORPAY WEBHOOK
// Must be registered before express.json()
// --------------------------------------------------

// app.use (not app.post) so the router sees the path as "/" and its
// router.post('/') handler matches. With app.post every webhook got a 404.
app.use(
  '/api/razorpay/webhook',
  express.raw({
    type: 'application/json',
    limit: '1mb'
  }),
  require('./routes/razorpayWebhook')
);

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get('/api/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;

  res.status(dbUp ? 200 : 503).json({
    status: dbUp ? 'ok' : 'degraded',
    db: dbUp ? 'up' : 'down'
  });
});

// --------------------------------------------------
// MIDDLEWARE
// --------------------------------------------------

app.use(express.json({
  limit: '100kb'
}));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  skip: () => isTest,
  standardHeaders: 'draft-7',
  legacyHeaders: false
}));

app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  skip: () => isTest,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    message: 'Too many requests. Please try again later.'
  }
}));

// --------------------------------------------------
// API ROUTES
// --------------------------------------------------

app.use('/api/auth', require('./routes/auth'));
app.use('/api/pets', require('./routes/pets'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/purchase-requests', require('./routes/purchaseRequests'));
app.use('/api/payouts', require('./routes/payouts'));
app.use('/api/wishlist', require('./routes/wishlist'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/reviews', require('./routes/reviews'));

// API 404 handler
app.use('/api', (req, res) => {
  res.status(404).json({
    message: 'Not found.'
  });
});

// --------------------------------------------------
// CENTRAL ERROR HANDLER
// --------------------------------------------------

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      message: 'Invalid identifier.'
    });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      message: 'Some of the submitted details are invalid.'
    });
  }

  // Malformed or oversized request bodies: plain messages, no parser internals.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      message: 'The request could not be read. Please try again.'
    });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      message: 'The request is too large.'
    });
  }

  const status = Number.isInteger(err.status)
    ? err.status
    : 500;

  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({
    message:
      status >= 500 && isProd
        ? 'Something went wrong. Please try again.'
        : err.message
  });
});

// --------------------------------------------------
// SOCKET.IO CONFIGURATION
// --------------------------------------------------

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: false
  }
});

const isObjectId = (value) =>
  typeof value === 'string' &&
  /^[a-f\d]{24}$/i.test(value);

// JWT authentication for Socket.IO
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;

  if (!token) {
    return next(new Error('Authentication required'));
  }

  try {
    socket.user = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ['HS256']
      }
    );

    if (!isObjectId(socket.user.id)) {
      return next(new Error('Invalid token payload'));
    }

    if (!(await auth.isTokenStillValid(socket.user))) {
      return next(new Error('Session expired'));
    }

    return next();
  } catch {
    return next(new Error('Invalid or expired token'));
  }
});


// --------------------------------------------------
// SOCKET.IO CHAT EVENTS
// --------------------------------------------------

io.on('connection', (socket) => {
  const userId = String(socket.user.id);

  let recentSends = [];

  // Every socket joins a private room for its own user only.
  // Messages are delivered to the sender's and receiver's user rooms,
  // so a brand-new buyer receives replies live and a seller never
  // receives one buyer's messages inside another buyer's conversation
  // (the client filters by pet + other user).
  socket.join(`user_${userId}`);

  // Send chat message
  socket.on('send_message', async (data = {}) => {
    try {
      const { receiver, pet } = data;

      const content = String(data.content || '').trim();

      if (
        !isObjectId(receiver) ||
        !isObjectId(pet) ||
        !content ||
        receiver === userId
      ) {
        return;
      }

      if (content.length > 1000) {
        return socket.emit('chat_error', {
          message: 'Message is too long (maximum 1000 characters).'
        });
      }

      const now = Date.now();

      recentSends = recentSends.filter(
        (time) => now - time < 10000
      );

      if (recentSends.length >= 10) {
        return socket.emit('chat_error', {
          message: 'You are sending messages too quickly.'
        });
      }

      recentSends.push(now);

      const listing = await Pet.findById(pet)
        .select('owner isSold moderationStatus');

      if (!listing) {
        return socket.emit('chat_error', {
          message: 'This post is no longer available.'
        });
      }

      const ownerId = String(listing.owner);

      // Only the buyer and listing owner can communicate.
      if (
        userId !== ownerId &&
        receiver !== ownerId
      ) {
        return socket.emit('chat_error', {
          message: 'Messages must be between a buyer and seller.'
        });
      }

      // Buyers can only message about ads that passed review.
      if (listing.moderationStatus !== 'APPROVED' && ownerId !== userId) {
        return socket.emit('chat_error', {
          message: 'This ad is not live yet.'
        });
      }

      // A buyer cannot start a new enquiry on a sold listing.
      if (listing.isSold && ownerId !== userId) {
        return socket.emit('chat_error', {
          message: 'This post has been sold.'
        });
      }

      // A seller may reply only to an existing conversation.
      if (userId === ownerId) {
        const existingConversation = await Message.exists({
          pet,
          sender: receiver,
          receiver: userId
        });

        if (!existingConversation) {
          return socket.emit('chat_error', {
            message: 'No existing conversation found.'
          });
        }
      }

      const newMessage = await Message.create({
        sender: userId,
        receiver,
        pet,
        content
      });

      io.to(`user_${userId}`)
        .to(`user_${receiver}`)
        .emit('receive_message', newMessage);

    } catch (error) {
      console.error('send_message failed:', error.message);

      socket.emit('chat_error', {
        message: 'Unable to send your message. Please try again.'
      });
    }
  });
});

// --------------------------------------------------
// PROCESS ERROR HANDLING
// --------------------------------------------------

// --------------------------------------------------
// START SERVER AFTER DATABASE CONNECTION
// Only when run directly (node server.js). Tests import the app instead.
// --------------------------------------------------

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '127.0.0.1';

function start() {
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled rejection:', reason);
    process.exit(1);
  });

  process.on('uncaughtException', (error) => {
    console.error('Uncaught exception:', error);
    process.exit(1);
  });

  connectDB()
    .then(async () => {
      // Ads created before ad review existed are already live: mark them approved.
      await Pet.updateMany(
        { moderationStatus: { $exists: false } },
        { $set: { moderationStatus: 'APPROVED', reviewedAt: new Date() } }
      );

      startReservationExpiryJob();

      server.listen(PORT, HOST, () => {
        console.log(
          `PetsMandi Server running on ${HOST}:${PORT} (${isProd ? 'production' : 'development'})`
        );
      });
    })
    .catch((error) => {
      console.error(
        'Application startup failed:',
        error.message
      );
      process.exit(1);
    });
}

if (require.main === module) {
  start();
}

module.exports = { app, server, io, connectDB };
