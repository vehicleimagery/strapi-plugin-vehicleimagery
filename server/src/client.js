const BASE_URL = 'https://api.vehicleimagery.com/api';

/** An error with a message that an editor can act on. It never contains the API key. */
export class VehicleImageryError extends Error {}

/** Creates a function that requests /api/<path> and returns the JSON answer. */
export const createClient = ({ apiKey, timeout = 15_000 }) => {
  const key = String(apiKey ?? '').trim();

  return async (path, options = {}) => {
    if (!key) throw new VehicleImageryError('The API key is missing. Add it to config/plugins.');

    const names = path.map((part) => String(part ?? '').trim());
    if (names.some((name) => ['', '.', '..'].includes(name))) throw new VehicleImageryError('A name is not valid.');

    const url = new URL([BASE_URL, ...names.map(encodeURIComponent)].join('/'));
    for (const [name, value] of Object.entries(options)) {
      if (value) url.searchParams.set(name, String(value));
    }

    let response;
    let data;
    try {
      response = await fetch(url, { headers: { 'x-api-key': key }, redirect: 'manual', signal: AbortSignal.timeout(timeout) });
      data = await response.json().catch(() => undefined);
    } catch {
      throw new VehicleImageryError('The Vehicle Imagery API could not be reached. Try again.');
    }
    if (response.ok && data) return data;

    const reason = typeof data?.error === 'string' ? data.error.split(' — ')[0] : '';
    if (response.status === 401 || /invalid api key/i.test(reason)) {
      throw new VehicleImageryError('The API key is not valid. Check it in config/plugins.');
    }
    throw new VehicleImageryError(reason || `The Vehicle Imagery API answered with an error (${response.status}).`);
  };
};
