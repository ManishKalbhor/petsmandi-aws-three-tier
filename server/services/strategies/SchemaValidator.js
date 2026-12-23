// ==================================================
// DESIGN PATTERN: STRATEGY  (4/4 - the Context)
// --------------------------------------------------
// SchemaValidator does not know any validation rules itself. It holds a
// strategy object and delegates validate() to it. The strategy can be
// chosen when the validator is created or swapped at runtime with
// setStrategy(), so new schemas get new rules without changing this class.
//
//   const v = new SchemaValidator(new PetListingValidationStrategy());
//   await v.validate(petDoc);
// ==================================================
class SchemaValidator {
  constructor(strategy) {
    this.strategy = strategy;
  }

  setStrategy(strategy) {
    this.strategy = strategy;
  }

  validate(doc) {
    return this.strategy.validate(doc);
  }
}

module.exports = SchemaValidator;
