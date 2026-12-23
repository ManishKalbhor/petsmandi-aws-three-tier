
const express = require('express');
const crypto = require('crypto');
const { Readable } = require('stream');
const mongoose = require('mongoose');
const multer = require('multer');

const router = express.Router();

const Pet = require('../models/Pet');
const PurchaseRequest = require('../models/PurchaseRequest');
const Wishlist = require('../models/Wishlist');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { isAdminUser, isAdminRecord } = require('../services/adminAccess');
const auth = require('../middleware/auth');
// DESIGN PATTERN: STRATEGY - the context is given the Pet listing strategy.
const SchemaValidator = require('../services/strategies/SchemaValidator');
const PetListingValidationStrategy = require('../services/strategies/PetListingValidationStrategy');
const listingValidation = new SchemaValidator(new PetListingValidationStrategy());
const { parsePetDetails } = require('../services/petDetails');

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 5,
    fields: 20,
    fieldSize: 64 * 1024
  }
});

const IMAGE_CONTENT_TYPES = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

const fallbackImage =
  'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=600';

// Escape special regex characters in user search input.
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Get MongoDB GridFS bucket.
function getPetImageBucket() {
  if (!mongoose.connection.db) {
    throw new Error('MongoDB database connection is not available.');
  }

  return new mongoose.mongo.GridFSBucket(
    mongoose.connection.db,
    { bucketName: 'petImages' }
  );
}

// Detect actual image type using file signature.
function getImageExtension(buffer) {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return '.jpg';
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return '.png';
  }

  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return '.webp';
  }

  if (
    buffer.toString('ascii', 0, 6) === 'GIF87a' ||
    buffer.toString('ascii', 0, 6) === 'GIF89a'
  ) {
    return '.gif';
  }

  return null;
}

// Save image to MongoDB GridFS.
function savePetImage(file) {
  return new Promise((resolve, reject) => {
    const extension = getImageExtension(file.buffer);

    if (!extension) {
      return reject(new Error('Invalid image format.'));
    }

    const filename = `${crypto.randomUUID()}${extension}`;

    const uploadStream = getPetImageBucket().openUploadStream(
      filename,
      {
        contentType: IMAGE_CONTENT_TYPES[extension]
      }
    );

    uploadStream.once('error', reject);

    uploadStream.once('finish', () => {
      resolve(uploadStream.id);
    });

    Readable.from(file.buffer).pipe(uploadStream);
  });
}

// Delete image from MongoDB GridFS.
async function removePetImage(fileId) {
  try {
    await getPetImageBucket().delete(fileId);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}

// Handle image upload errors.
function parsePetImages(req, res, next) {
  imageUpload.array('images', 5)(req, res, (error) => {
    if (!error) {
      return next();
    }

    const message =
      error instanceof multer.MulterError &&
      error.code === 'LIMIT_FILE_SIZE'
        ? 'Each photo must be 5 MB or smaller.'
        : error instanceof multer.MulterError &&
          error.code === 'LIMIT_FILE_COUNT'
          ? 'You can upload up to 5 photos.'
          : error instanceof multer.MulterError
            ? error.message
            : 'Unable to process the selected photos.';

    return res.status(400).json({ message });
  });
}

function cleanText(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

async function isAdmin(userId) {
  return isAdminUser(userId);
}

// Puts an ad into the review queue (admins' own ads go live directly)
// and lets admins know there is something to review.
async function submitForReview(pet, userId, { edited = false } = {}) {
  if (await isAdmin(userId)) {
    pet.moderationStatus = 'APPROVED';
    pet.reviewedAt = new Date();
    pet.reviewedBy = userId;
    pet.rejectionReason = '';
    return;
  }

  pet.moderationStatus = 'PENDING';
  pet.rejectionReason = '';
  pet.submittedAt = new Date();
  pet.reviewedAt = undefined;
  pet.reviewedBy = undefined;
}

async function notifyAdmins(pet, edited) {
  try {
    const admins = (await User.find({ role: 'ADMIN' }).select('_id role email').lean()).filter(isAdminRecord);
    if (admins.length === 0) return;
    await Notification.insertMany(admins.map((admin) => ({
      user: admin._id,
      title: edited ? 'Edited ad needs review' : 'New ad needs review',
      message: `"${pet.title}" is waiting for approval.`,
      type: 'MODERATION',
      link: '/admin'
    })));
  } catch (error) {
    console.error('Admin notification error:', error.message);
  }
}

// GET ALL PETS WITH SEARCH AND FILTERS
router.get('/', async (req, res) => {
  try {
    const category =
      typeof req.query.category === 'string'
        ? req.query.category.trim()
        : '';

    const search =
      typeof req.query.search === 'string'
        ? req.query.search.trim()
        : '';

    const location =
      typeof req.query.location === 'string'
        ? req.query.location.trim()
        : '';

    // Only ads that passed review are visible to the public.
    const query = { moderationStatus: 'APPROVED' };

    if (category && category !== 'All') {
      query.category = category;
    }

    if (search) {
      const singularSearches = {
        dogs: 'dog',
        cats: 'cat',
        birds: 'bird',
        fishes: 'fish',
        others: 'other'
      };

      const normalizedSearch =
        singularSearches[search.toLowerCase()];

      const searchPattern = escapeRegex(search);

      const searchConditions = [
        { title: { $regex: searchPattern, $options: 'i' } },
        { breed: { $regex: searchPattern, $options: 'i' } },
        { category: { $regex: searchPattern, $options: 'i' } },
        { description: { $regex: searchPattern, $options: 'i' } }
      ];

      if (normalizedSearch && normalizedSearch !== search.toLowerCase()) {
        const normalizedPattern = escapeRegex(normalizedSearch);

        searchConditions.push(
          { title: { $regex: normalizedPattern, $options: 'i' } },
          { breed: { $regex: normalizedPattern, $options: 'i' } },
          { category: { $regex: normalizedPattern, $options: 'i' } },
          { description: { $regex: normalizedPattern, $options: 'i' } }
        );
      }

      query.$or = searchConditions;
    }

    if (location) {
      query.location = {
        $regex: escapeRegex(location),
        $options: 'i'
      };
    }

    // Price and age ranges (ignored when empty or not numbers).
    const range = (min, max) => {
      const condition = {};
      const low = Number(min);
      const high = Number(max);
      if (min !== undefined && min !== '' && Number.isFinite(low)) condition.$gte = low;
      if (max !== undefined && max !== '' && Number.isFinite(high)) condition.$lte = high;
      return Object.keys(condition).length ? condition : null;
    };

    const priceRange = range(req.query.minPrice, req.query.maxPrice);
    if (priceRange) query.price = priceRange;

    const ageRange = range(req.query.minAge, req.query.maxAge);
    if (ageRange) query.age = ageRange;

    if (['MALE', 'FEMALE'].includes(req.query.gender)) {
      query.gender = req.query.gender;
    }

    if (req.query.vaccinated === 'YES') {
      query.vaccinated = 'YES';
    }

    // Hide sold pets unless asked for.
    if (req.query.includeSold !== 'true') {
      query.isSold = { $ne: true };
    }

    const SORTS = {
      newest: { createdAt: -1 },
      price_asc: { price: 1, createdAt: -1 },
      price_desc: { price: -1, createdAt: -1 },
      age_asc: { age: 1, createdAt: -1 }
    };
    const sort = SORTS[req.query.sort] || SORTS.newest;

    const limit = Math.min(48, Math.max(1, parseInt(req.query.limit, 10) || 24));
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);

    // Phone numbers are never part of the public list (prevents scraping);
    // logged-in users can see them on the listing page.
    const [items, total] = await Promise.all([
      Pet.find(query)
        .populate('owner', 'name city')
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Pet.countDocuments(query)
    ]);

    return res.json({
      items,
      total,
      page,
      limit,
      hasMore: page * limit < total
    });
  } catch (error) {
    console.error('Fetching pets failed:', error.message);

    return res.status(500).json({
      message: 'Unable to fetch pet listings right now.'
    });
  }
});

// GET LOGGED-IN USER'S PETS
router.get('/my-pets', auth, async (req, res) => {
  try {
    const pets = await Pet.find({
      owner: req.user.id
    }).sort({ createdAt: -1 });

    return res.json(pets);
  } catch (error) {
    console.error('Fetching user pets failed:', error.message);

    return res.status(500).json({
      message: 'Unable to fetch your listings.'
    });
  }
});

// GET PET IMAGE FROM GRIDFS
router.get('/images/:fileId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.fileId)) {
      return res.status(404).json({
        message: 'Image not found.'
      });
    }

    const fileId = new mongoose.Types.ObjectId(
      req.params.fileId
    );

    const bucket = getPetImageBucket();

    const file = await bucket.find({
      _id: fileId
    }).next();

    if (!file) {
      return res.status(404).json({
        message: 'Image not found.'
      });
    }

    const allowedTypes = Object.values(IMAGE_CONTENT_TYPES);

    const contentType = allowedTypes.includes(file.contentType)
      ? file.contentType
      : 'application/octet-stream';

    res.set({
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable'
    });

    const downloadStream = bucket.openDownloadStream(fileId);

    downloadStream.on('error', (error) => {
      console.error('Image download failed:', error.message);

      if (!res.headersSent) {
        res.status(404).json({
          message: 'Image not found.'
        });
      } else {
        res.destroy(error);
      }
    });

    downloadStream.pipe(res);
  } catch (error) {
    console.error('Image retrieval failed:', error.message);

    if (!res.headersSent) {
      return res.status(500).json({
        message: 'Unable to retrieve image.'
      });
    }
  }
});

// GET SINGLE PET BY ID
router.get('/:id', auth.optional, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({
        message: 'Pet not found.'
      });
    }

    const pet = await Pet.findById(req.params.id)
      .populate('owner', 'name phone city createdAt');

    if (!pet) {
      return res.status(404).json({
        message: 'Pet not found.'
      });
    }

    // Ads in review (or rejected) are visible only to their owner and admins.
    if (pet.moderationStatus !== 'APPROVED') {
      const viewerIsOwner = req.user && String(pet.owner?._id) === String(req.user.id);
      if (!viewerIsOwner && !(await isAdmin(req.user?.id))) {
        return res.status(404).json({ message: 'Pet not found.' });
      }
    }

    const petObject = pet.toObject();

    // Only logged-in users see the seller's number, and never on sold ads.
    if (
      petObject.owner &&
      (!req.user || pet.isSold || pet.status === 'SOLD')
    ) {
      delete petObject.owner.phone;
    }

    return res.json(petObject);
  } catch (error) {
    console.error('Fetching pet failed:', error.message);

    return res.status(500).json({
      message: 'Unable to fetch this pet.'
    });
  }
});

// CREATE NEW PET LISTING
router.post('/', auth, parsePetImages, async (req, res) => {
  const savedImageIds = [];

  try {
    const uploadedImages = req.files || [];

    // Validate image signatures.
    if (
      uploadedImages.some(
        (file) => !getImageExtension(file.buffer)
      )
    ) {
      return res.status(400).json({
        message: 'Photos must be valid JPEG, PNG, WebP, or GIF images.'
      });
    }

    const age = Number(req.body.age);
    const price = Number(req.body.price);

    if (
      req.body.age === '' ||
      !Number.isFinite(age) ||
      age < 0 ||
      age > 50
    ) {
      return res.status(400).json({
        message: 'Enter a valid age in years.'
      });
    }

    if (
      req.body.price === '' ||
      !Number.isFinite(price) ||
      price < 1 ||
      price > 10000000
    ) {
      return res.status(400).json({
        message: 'Enter a valid price in rupees.'
      });
    }

    let details;
    try {
      details = parsePetDetails(req.body);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }

    const pet = new Pet({
      ...details,
      title: cleanText(req.body.title, 120),
      category: cleanText(req.body.category, 20),
      breed: cleanText(req.body.breed, 60),
      age,
      price,
      location: cleanText(req.body.location, 100),
      description: cleanText(req.body.description, 2000),
      images: [fallbackImage],
      owner: req.user.id
    });

    // Validate listing before uploading images.
    await listingValidation.validate(pet);

    await submitForReview(pet, req.user.id);

    if (uploadedImages.length > 0) {
      pet.images = [];

      for (const file of uploadedImages) {
        const fileId = await savePetImage(file);

        savedImageIds.push(fileId);

        pet.images.push(
          `/api/pets/images/${fileId}`
        );
      }
    }

    // Run normal Mongoose validation before saving.
    await pet.save();

    if (pet.moderationStatus === 'PENDING') {
      await notifyAdmins(pet, false);
    }

    return res.status(201).json(pet);
  } catch (error) {
    // Clean up uploaded images if pet creation fails.
    await Promise.all(
      savedImageIds.map(async (fileId) => {
        try {
          await removePetImage(fileId);
        } catch (cleanupError) {
          console.error(
            `Unable to remove incomplete pet image ${fileId}: ${cleanupError.message}`
          );
        }
      })
    );

    if (error.name === 'ValidationError') {
      return res.status(400).json({
        message: 'Please fill in all listing details correctly.'
      });
    }

    console.error('Creating listing failed:', error.message);

    return res.status(500).json({
      message: 'Unable to post your listing right now. Please try again.'
    });
  }
});

// Purchase states that mean money or a reservation is involved.
const LOCKED_REQUEST_STATUSES = ['APPROVED', 'PAYMENT_MARKED', 'PAYMENT_CONFIRMED', 'PAYMENT_NOT_VERIFIED'];

// Returns the GridFS id for an image URL we stored, or null for external URLs.
function storedImageId(url) {
  const match = /^\/api\/pets\/images\/([a-f\d]{24})$/i.exec(String(url || ''));
  return match ? new mongoose.Types.ObjectId(match[1]) : null;
}

// UPDATE LISTING
// Accepts JSON (text only) or multipart form data with:
//   keepImages: JSON array of existing photo URLs to keep, in display order
//   images:     new photo files to add
router.put('/:id', auth, parsePetImages, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Pet not found.' });
  }

  const pet = await Pet.findById(req.params.id);

  if (!pet) {
    return res.status(404).json({ message: 'Pet not found.' });
  }

  if (String(pet.owner) !== String(req.user.id)) {
    return res.status(403).json({ message: 'You can only edit your own listings.' });
  }

  if (pet.status !== 'AVAILABLE' || pet.isSold) {
    return res.status(409).json({ message: 'Reserved or sold listings cannot be edited.' });
  }

  const age = Number(req.body.age);
  const price = Number(req.body.price);

  if (req.body.age === '' || !Number.isFinite(age) || age < 0 || age > 50) {
    return res.status(400).json({ message: 'Enter a valid age in years.' });
  }

  if (req.body.price === '' || !Number.isFinite(price) || price < 1 || price > 10000000) {
    return res.status(400).json({ message: 'Enter a valid price in rupees.' });
  }

  // Changing the price would break requests made at the old price.
  if (price !== pet.price && await PurchaseRequest.exists({ pet: pet._id, status: 'PENDING' })) {
    return res.status(409).json({
      message: 'This ad has pending purchase requests, so the price cannot be changed. Respond to them first.'
    });
  }

  // Work out the new photo list before touching anything.
  const previousImages = [...(pet.images || [])];
  let keptImages = previousImages;

  if (req.body.keepImages !== undefined) {
    let requested;
    try {
      requested = JSON.parse(req.body.keepImages);
    } catch {
      requested = null;
    }

    if (!Array.isArray(requested) || requested.some((url) => typeof url !== 'string' || !previousImages.includes(url))) {
      return res.status(400).json({ message: 'The photo list is invalid. Refresh the page and try again.' });
    }

    keptImages = [...new Set(requested)];
  }

  const uploadedImages = req.files || [];

  if (uploadedImages.some((file) => !getImageExtension(file.buffer))) {
    return res.status(400).json({ message: 'Photos must be valid JPEG, PNG, WebP, or GIF images.' });
  }

  // The placeholder doesn't count as a real photo.
  const realKept = keptImages.filter((url) => url !== fallbackImage);

  if (realKept.length + uploadedImages.length > 5) {
    return res.status(400).json({ message: 'You can have up to 5 photos.' });
  }

  pet.title = cleanText(req.body.title, 120);
  pet.category = cleanText(req.body.category, 20);
  pet.breed = cleanText(req.body.breed, 60);
  pet.age = age;
  pet.price = price;
  pet.location = cleanText(req.body.location, 100);
  pet.description = cleanText(req.body.description, 2000);

  try {
    Object.assign(pet, parsePetDetails(req.body));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }

  try {
    await listingValidation.validate(pet);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }

  const savedImageIds = [];

  try {
    const newUrls = [];
    for (const file of uploadedImages) {
      const fileId = await savePetImage(file);
      savedImageIds.push(fileId);
      newUrls.push(`/api/pets/images/${fileId}`);
    }

    const finalImages = [...realKept, ...newUrls];
    pet.images = finalImages.length > 0 ? finalImages : [fallbackImage];

    // Any change is reviewed again, so an approved ad can't be swapped for
    // something else afterwards.
    await submitForReview(pet, req.user.id, { edited: true });
    await pet.save();
  } catch (error) {
    await Promise.all(savedImageIds.map((id) => removePetImage(id).catch(() => {})));
    throw error;
  }

  // Delete photos that were removed from the ad.
  const removed = previousImages.filter((url) => !pet.images.includes(url));
  for (const url of removed) {
    const fileId = storedImageId(url);
    if (fileId) {
      await removePetImage(fileId).catch((error) => console.error('Image cleanup failed:', error.message));
    }
  }

  if (pet.moderationStatus === 'PENDING') {
    await notifyAdmins(pet, true);
  }

  return res.json(pet);
});

// DELETE LISTING
router.delete('/:id', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Pet not found.' });
  }

  const pet = await Pet.findById(req.params.id);

  if (!pet) {
    return res.status(404).json({ message: 'Pet not found.' });
  }

  if (String(pet.owner) !== String(req.user.id)) {
    return res.status(403).json({ message: 'You can only delete your own listings.' });
  }

  if (await PurchaseRequest.exists({ pet: pet._id, status: { $in: LOCKED_REQUEST_STATUSES } })) {
    return res.status(409).json({
      message: 'This ad has an accepted or paid order, so it cannot be deleted. Cancel or complete the order first.'
    });
  }

  // Close any open enquiries so buyers aren't left waiting.
  const pending = await PurchaseRequest.find({ pet: pet._id, status: 'PENDING' }).select('buyer');
  await PurchaseRequest.updateMany(
    { pet: pet._id, status: 'PENDING' },
    {
      $set: { status: 'CANCELLED', orderStatus: 'CANCELLED', paymentStatus: 'ORDER_CANCELLED' },
      $push: { statusHistory: { status: 'CANCELLED', note: 'Seller removed the listing.', changedBy: req.user.id } }
    }
  );
  await Notification.insertMany(pending.map((request) => ({
    user: request.buyer,
    title: 'Listing removed',
    message: `The seller removed "${pet.title}", so your request was closed.`,
    link: '/profile'
  }))).catch((error) => console.error('Notification error:', error.message));

  await Wishlist.deleteMany({ pet: pet._id });

  for (const image of pet.images || []) {
    const match = /^\/api\/pets\/images\/([a-f\d]{24})$/i.exec(image);
    if (match) {
      await removePetImage(new mongoose.Types.ObjectId(match[1]))
        .catch((error) => console.error('Image cleanup failed:', error.message));
    }
  }

  await pet.deleteOne();
  return res.json({ message: 'Listing deleted.' });
});

module.exports = router;
