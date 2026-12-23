// ==================================================
// DESIGN PATTERN: STRATEGY  (2/4 - Concrete Strategy)
// --------------------------------------------------
// Validation rules for a Pet (Mongoose `Pet` schema document)
// before it is saved. Used by routes/pets.js when an ad is created/edited.
// ==================================================
const ValidationStrategy = require('./ValidationStrategy');

class PetListingValidationStrategy extends ValidationStrategy {
  async validate(pet) {
    if (!pet) {
      throw new Error('Pet listing details are required.');
    }

    const allowedCategories = [
      'Dog',
      'Cat',
      'Bird',
      'Fish',
      'Other'
    ];

    if (!allowedCategories.includes(pet.category)) {
      throw new Error('Please select a valid pet category.');
    }

    if (!pet.title || !pet.title.trim()) {
      throw new Error('Pet title is required.');
    }

    if (!pet.breed || !pet.breed.trim()) {
      throw new Error('Pet breed is required.');
    }

    if (!pet.location || !pet.location.trim()) {
      throw new Error('Pet location is required.');
    }

    if (!pet.description || !pet.description.trim()) {
      throw new Error('Pet description is required.');
    }

    if (!Number.isFinite(pet.age) || pet.age < 0 || pet.age > 50) {
      throw new Error('Enter a valid pet age.');
    }

    if (!Number.isFinite(pet.price) || pet.price < 1) {
      throw new Error('Enter a valid pet price.');
    }

    return true;
  }
}

module.exports = PetListingValidationStrategy;
