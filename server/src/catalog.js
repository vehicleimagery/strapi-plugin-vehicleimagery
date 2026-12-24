const LEVELS = [
  ['brand', 'brands'],
  ['model', 'models'],
  ['year', 'years'],
  ['variant', 'variants'],
  ['trim', 'trims'],
];
const TTL = 3_600_000;

/**
 * Offers the lists for the form. The editor only has to choose the brand and the model:
 * the newest year and the first variant and trim are chosen for them.
 */
export const createCatalog = ({ request, now = Date.now }) => {
  const cache = new Map();

  const get = (path) => {
    const key = path.join('\n');
    const hit = cache.get(key);
    if (hit && hit.until > now()) return hit.data;
    const data = request(path);
    cache.set(key, { data, until: now() + TTL });
    data.catch(() => cache.delete(key));
    return data;
  };

  const list = async (path, level) => {
    const data = [await get(path.length ? path : ['brands'])].flat();
    return [...new Set(data.flatMap((part) => part[level] ?? []))];
  };

  return {
    async options(wish = {}) {
      const lists = {};
      const path = [];
      for (const [name, level] of LEVELS) {
        lists[level] = await list(path, level);
        if (level === 'years') lists[level].sort((a, b) => b - a);
        const choice =
          lists[level].find((item) => String(item) === String(wish[name] ?? '')) ??
          (['brand', 'model'].includes(name) ? undefined : lists[level][0]);
        if (choice === undefined) return { ...lists, car: null };
        path.push(choice);
      }

      const [car] = [await get([...path, 'all'])].flat();
      if (!car) return { ...lists, car: null };
      const [brand, model, year, variant, trim] = path;
      return {
        ...lists,
        views: Object.keys(car.views ?? {}).filter((view) => car.views[view]),
        colors: car.colors ?? [],
        car: { id: car.id, brand, model, year, variant, trim },
      };
    },
  };
};
