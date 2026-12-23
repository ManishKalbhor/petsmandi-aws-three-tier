// ==================================================
// DESIGN PATTERN: STRATEGY  (1/4 - the Strategy interface)
// --------------------------------------------------
// Every validation strategy for a Mongoose document must implement
// validate(doc). It throws an Error with a user-friendly message when the
// document is invalid and returns true when it is valid.
// ==================================================
class ValidationStrategy {
  // eslint-disable-next-line no-unused-vars
  async validate(doc) {
    throw new Error('validate() must be implemented by a concrete strategy.');
  }
}

module.exports = ValidationStrategy;
