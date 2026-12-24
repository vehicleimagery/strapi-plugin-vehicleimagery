/** What is stored: the choice of the editor, never the image or its URL, because the URL expires. */
const KEYS = ['id', 'brand', 'model', 'year', 'variant', 'trim', 'view', 'color'];

export const FIELD = 'plugin::vehicleimagery.car-image';

/** Returns the storable part of a value. Throws if it does not describe a car. */
export const clean = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const data = typeof value === 'string' ? parse(value) : value;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('A car image must be an object.');

  const id = Number(data.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('A car image needs the id of a car.');
  const view = data.view || 'front_left';
  if (typeof view !== 'string' || !/^\w+$/.test(view)) throw new Error('The view of the car image is not valid.');

  const result = { ...data, id, view, color: data.color || 'default' };
  return Object.fromEntries(
    KEYS.filter((key) => ['string', 'number'].includes(typeof result[key])).map((key) => [key, result[key]]),
  );
};

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('A car image must be an object.');
  }
};

/**
 * Visits every car image field in an entry, including those in components, dynamic zones and relations.
 * `visit` gets the object, the name of the field and the options of the field.
 */
export const walk = (getModel, uid, entry, visit) => {
  if (Array.isArray(entry)) {
    entry.forEach((item) => walk(getModel, uid, item, visit));
    return;
  }
  if (!entry || typeof entry !== 'object') return;

  for (const [name, attribute] of Object.entries(getModel(uid)?.attributes ?? {})) {
    if (!(name in entry)) continue;
    const child = entry[name];
    if (attribute.customField === FIELD) visit(entry, name, attribute.options ?? {});
    else if (attribute.type === 'component') walk(getModel, attribute.component, child, visit);
    else if (attribute.type === 'dynamiczone') [child].flat().forEach((item) => walk(getModel, item?.__component, item, visit));
    else if (attribute.type === 'relation') walk(getModel, attribute.target, child, visit);
  }
};
