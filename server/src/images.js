const HOUR = 3_600_000;
const FRESH = 24 * HOUR;
const RETRY = 60_000;
const PARALLEL = 5;
const MAX_ENTRIES = 10_000;

/**
 * Turns stored cars into image URLs. The URLs are signed and expire after seven days at the latest,
 * so each one is kept for a day and then requested again.
 */
export const createImages = ({ request, log, now = Date.now }) => {
  const cache = new Map();
  const waiting = [];
  let running = 0;

  /** Runs at most PARALLEL requests at the same time. */
  const queue = async (work) => {
    if (running < PARALLEL) running++;
    else await new Promise((resolve) => waiting.push(resolve));
    try {
      return await work();
    } finally {
      // Hand the place over to the next request, or free it.
      if (waiting.length) waiting.shift()();
      else running--;
    }
  };

  const load = async (path, options, entry) => {
    try {
      const data = await queue(() => request(path, options));
      const image = Array.isArray(data) ? data[0] : data;
      if (!image?.image_url) throw new Error('The Vehicle Imagery API returned no image.');
      Object.assign(entry, { url: image.image_url, expires: expiry(image.image_url, now()), next: now() + FRESH });
      entry.next = Math.min(entry.next, Math.max(entry.expires - HOUR, now() + RETRY));
    } catch (error) {
      entry.next = now() + RETRY;
      entry.error = error;
      log?.warn(`Vehicle Imagery: ${path.join('/')}: ${error.message}`);
      return;
    } finally {
      entry.loading = undefined;
    }
    entry.error = undefined;
  };

  /** Returns the image URL of a stored car, or throws if there is none. */
  const url = async ({ id, view, color }, { format = 'webp', width, transparent, shadow } = {}) => {
    const path = ['id', id, view];
    const options = { color: color === 'default' ? '' : color, format, width, transparency: transparent, shadow };
    const key = JSON.stringify([path, options]);

    let entry = cache.get(key);
    if (!entry) {
      if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
      entry = { next: 0 };
      cache.set(key, entry);
    }
    if (now() >= entry.next) await (entry.loading ??= load(path, options, entry));
    if (entry.url && entry.expires > now()) return entry.url;
    throw entry.error ?? new Error('The Vehicle Imagery API returned no image.');
  };

  return { url };
};

/** Reads the expiry time from the signed URL. Without one, a URL counts as valid for a day. */
const expiry = (url, now) => {
  const { searchParams } = new URL(url);
  const seconds = Number(searchParams.get('exp') ?? searchParams.get('expire'));
  return seconds > 0 ? seconds * 1000 : now + FRESH;
};
