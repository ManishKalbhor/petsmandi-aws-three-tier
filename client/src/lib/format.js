export const PLACEHOLDER_IMAGE =
  'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=800&q=70';

export const CATEGORIES = ['Dog', 'Cat', 'Bird', 'Fish', 'Other'];

const PLURALS = { Dog: 'Dogs', Cat: 'Cats', Bird: 'Birds', Fish: 'Fish', Other: 'Other pets' };
export function categoryPlural(category) {
  return PLURALS[category] || category;
}

export function formatPrice(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

export function formatAge(age) {
  const value = Number(age);
  if (!Number.isFinite(value)) return '';
  if (value > 0 && value < 1 / 12 + 0.001) {
    const weeks = Math.max(1, Math.round(value * 52));
    if (weeks < 5) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
  }
  if (value > 0 && value < 1) {
    const months = Math.max(1, Math.round(value * 12));
    return `${months} ${months === 1 ? 'month' : 'months'}`;
  }
  const rounded = Math.round(value * 10) / 10;
  return `${rounded} ${rounded === 1 ? 'year' : 'years'}`;
}

export function timeAgo(date) {
  const then = new Date(date).getTime();
  if (!Number.isFinite(then)) return '';
  const seconds = Math.max(0, (Date.now() - then) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function isSold(pet) {
  return Boolean(pet?.isSold || pet?.status === 'SOLD');
}

export const SERVER_DOWN_MESSAGE =
  "Can't reach the PetsMandi server right now. Please check your internet connection and try again in a moment.";

export function errorMessage(error, fallback) {
  const message = error?.response?.data?.message;
  if (message) return message;
  // No response at all (offline / server stopped), or the gateway couldn't reach the API.
  const status = error?.response?.status;
  if (!error?.response || [502, 503, 504].includes(status) || (status === 500 && !error.response.data)) {
    return SERVER_DOWN_MESSAGE;
  }
  return fallback;
}
