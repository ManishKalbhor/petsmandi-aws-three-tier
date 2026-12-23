// ==================================================
// DESIGN PATTERN: STRATEGY  (3/4 - Concrete Strategy)
// --------------------------------------------------
// Validation rules for a SellerReview (Mongoose `SellerReview` schema)
// before it is created. Used by routes/reviews.js.
// ==================================================
const ValidationStrategy = require('./ValidationStrategy');

class ReviewValidationStrategy extends ValidationStrategy {
  async validate(review) {
    const rating = review?.rating;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Choose a rating from 1 to 5 stars.');
    }

    return true;
  }
}

module.exports = ReviewValidationStrategy;
