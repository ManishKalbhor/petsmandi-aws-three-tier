// Structured pet details (gender, health, personality, extras).
// Shared by create and edit so both validate the same way.

const GENDERS = ['MALE', 'FEMALE', 'MIXED', 'UNKNOWN'];
const VACCINATION = ['YES', 'PARTIAL', 'NO', 'UNKNOWN'];
const HEALTH_FLAGS = ['dewormed', 'vetChecked', 'microchipped', 'neutered', 'papers'];
const TRAITS = ['KID_FRIENDLY', 'PET_FRIENDLY', 'TRAINED', 'CALM', 'PLAYFUL', 'ACTIVE'];
const INCLUDES = ['FOOD', 'BED_CAGE', 'TANK', 'TOYS', 'VET_RECORDS', 'ACCESSORIES'];
const MIN_DESCRIPTION = 30;

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

const isTrue = (value) => value === true || value === 'true' || value === '1' || value === 'on';

// Arrays arrive as real arrays (JSON requests) or JSON strings (photo uploads).
function readList(value, allowed, label) {
  if (value === undefined || value === null || value === '') return [];
  let list = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value);
    } catch {
      list = value.split(',');
    }
  }
  if (!Array.isArray(list)) throw badRequest(`${label} is invalid.`);
  const clean = [...new Set(list.map((item) => String(item).trim().toUpperCase()).filter(Boolean))];
  if (clean.some((item) => !allowed.includes(item))) throw badRequest(`${label} contains an unknown option.`);
  return clean;
}

// Returns the details to save, or throws a 400 error with a friendly message.
function parsePetDetails(body = {}) {
  const gender = String(body.gender || 'UNKNOWN').toUpperCase();
  if (!GENDERS.includes(gender)) throw badRequest('Choose a valid gender.');

  const vaccinated = String(body.vaccinated || 'UNKNOWN').toUpperCase();
  if (!VACCINATION.includes(vaccinated)) throw badRequest('Choose a valid vaccination status.');

  let health = body.health;
  if (typeof health === 'string') {
    try { health = JSON.parse(health); } catch { health = {}; }
  }
  health = health && typeof health === 'object' ? health : {};

  const description = String(body.description ?? '').trim();
  if (description.length < MIN_DESCRIPTION) {
    throw badRequest(`Please write at least ${MIN_DESCRIPTION} characters in the description so buyers know your pet.`);
  }

  return {
    gender,
    color: String(body.color ?? '').trim().slice(0, 40),
    vaccinated,
    health: Object.fromEntries(HEALTH_FLAGS.map((flag) => [flag, isTrue(health[flag])])),
    traits: readList(body.traits, TRAITS, 'Personality'),
    includes: readList(body.includes, INCLUDES, 'What comes with the pet')
  };
}

module.exports = { parsePetDetails, GENDERS, VACCINATION, HEALTH_FLAGS, TRAITS, INCLUDES, MIN_DESCRIPTION };
