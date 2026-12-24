import { errors } from '@strapi/utils';

import { createCatalog } from './catalog';
import { createClient, VehicleImageryError } from './client';
import { createImages } from './images';
import { clean, walk } from './value';

const PLUGIN = 'vehicleimagery';
const service = (strapi, name) => strapi.plugin(PLUGIN).service(name);

/** Checks the car images before they are saved. */
const checkInput = (getModel, uid, data) =>
  walk(getModel, uid, data, (entry, name) => {
    try {
      entry[name] = clean(entry[name]);
    } catch (error) {
      throw new errors.ValidationError(`${name}: ${error.message}`);
    }
  });

/** Adds a current `image_url` to every car image. An image that cannot be loaded never breaks the answer. */
const addUrls = async (strapi, uid, result) => {
  const work = [];
  walk(strapi.getModel.bind(strapi), uid, result, (entry, name, options) => {
    const value = entry[name];
    if (!value?.id) return;
    work.push(
      service(strapi, 'images')
        .url(value, options)
        .catch(() => null)
        .then((image_url) => {
          entry[name] = { ...value, image_url };
        }),
    );
  });
  await Promise.all(work);
};

/** Answers a request of the admin panel and turns known errors into a message for the editor. */
const answer = (work) => async (ctx) => {
  try {
    ctx.body = await work(ctx);
  } catch (error) {
    if (!(error instanceof VehicleImageryError)) throw error;
    ctx.badRequest(error.message);
  }
};

export default {
  config: {
    default: { apiKey: '' },
    validator({ apiKey }) {
      if (typeof apiKey !== 'string' && apiKey !== undefined) throw new Error('vehicleimagery: apiKey must be a string.');
    },
  },

  register({ strapi }) {
    strapi.customFields.register({ name: 'car-image', plugin: PLUGIN, type: 'json' });

    strapi.documents.use(async (context, next) => {
      const { action, params, uid } = context;
      if (['create', 'update'].includes(action) && params?.data) checkInput(strapi.getModel.bind(strapi), uid, params.data);
      const result = await next();

      // The admin panel loads its own previews, so lists of entries there cause no requests.
      const isAdmin = strapi.requestContext.get()?.state?.route?.info?.type === 'admin';
      if (!isAdmin) await addUrls(strapi, uid, Array.isArray(result?.entries) ? result.entries : result);
      return result;
    });
  },

  bootstrap({ strapi }) {
    if (!strapi.plugin(PLUGIN).config('apiKey')) {
      strapi.log.warn('Vehicle Imagery: the API key is missing. Add it to config/plugins.');
    }
  },

  services: {
    client: ({ strapi }) => ({ request: createClient({ apiKey: strapi.plugin(PLUGIN).config('apiKey') }) }),
    catalog: ({ strapi }) => createCatalog({ request: (...args) => service(strapi, 'client').request(...args) }),
    images: ({ strapi }) => createImages({ request: (...args) => service(strapi, 'client').request(...args), log: strapi.log }),
  },

  controllers: {
    admin: ({ strapi }) => ({
      options: answer((ctx) => service(strapi, 'catalog').options(ctx.query)),

      /** Sends the preview as a data URL, so that the security settings of the admin panel can stay as they are. */
      preview: answer(async (ctx) => {
        let value;
        try {
          value = clean(ctx.query);
        } catch (error) {
          throw new VehicleImageryError(error.message);
        }
        if (!value) throw new VehicleImageryError('A car image needs the id of a car.');
        try {
          const url = await service(strapi, 'images').url(value, { width: 640 });
          const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
          const type = response.headers.get('content-type') ?? '';
          if (!response.ok || !type.startsWith('image/')) throw new Error();
          return { image: `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}` };
        } catch (error) {
          throw error instanceof VehicleImageryError ? error : new VehicleImageryError('The preview could not be loaded. Try again.');
        }
      }),
    }),
  },

  routes: {
    admin: {
      type: 'admin',
      routes: ['options', 'preview'].map((name) => ({
        method: 'GET',
        path: `/${name}`,
        handler: `admin.${name}`,
        config: { policies: ['admin::isAuthenticatedAdmin'] },
      })),
    },
  },
};
