import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { beforeEach, describe, it } from 'node:test';

const { default: plugin } = createRequire(import.meta.url)('../dist/server/index.js');
const FIELD = { type: 'json', customField: 'plugin::vehicleimagery.car-image' };
const KEY = 'test-key';
const DAY = 86_400_000;

const MODELS = {
  'api::listing.listing': {
    attributes: {
      title: { type: 'string' },
      other: { type: 'json' },
      image: { ...FIELD, options: { format: 'png', width: 800, transparent: true } },
      box: { type: 'component', component: 'shared.box' },
      boxes: { type: 'component', component: 'shared.box', repeatable: true },
      zone: { type: 'dynamiczone', components: ['shared.box'] },
      dealer: { type: 'relation', target: 'api::dealer.dealer' },
    },
  },
  'api::dealer.dealer': { attributes: { photo: FIELD, listings: { type: 'relation', target: 'api::listing.listing' } } },
  'shared.box': { attributes: { photo: FIELD } },
};
const car = (id = 1) => ({ id, brand: 'BMW', model: 'X5', year: 2018, variant: 'SUV', trim: 'base', view: 'front', color: 'Alpine White' });

let calls;
let answer;
let requestType;
let logs;

/** The parts of Strapi that the plugin uses. */
const start = (config = { apiKey: KEY }) => {
  const services = {};
  const middlewares = [];
  logs = [];
  const strapi = {
    log: { warn: (message) => logs.push(message) },
    customFields: { register: (field) => assert.deepEqual(field, { name: 'car-image', plugin: 'vehicleimagery', type: 'json' }) },
    documents: { use: (middleware) => middlewares.push(middleware) },
    getModel: (uid) => MODELS[uid],
    requestContext: { get: () => ({ state: { route: { info: { type: requestType } } } }) },
    plugin: () => ({
      config: (name) => config[name],
      service: (name) => (services[name] ??= plugin.services[name]({ strapi })),
    }),
  };
  plugin.register({ strapi });
  plugin.bootstrap({ strapi });
  const run = (action, params, result, uid = 'api::listing.listing') => middlewares[0]({ action, params, uid }, async () => result);
  const admin = async (name, query) => {
    const ctx = { query, badRequest: (message) => Object.assign(ctx, { status: 400, message }) };
    await plugin.controllers.admin({ strapi })[name](ctx);
    return ctx;
  };
  return { run, admin };
};

const image = (expires = Date.now() + 7 * DAY) => [
  200,
  [{ image_url: `https://api.vehicleimagery.com/x?exp=${Math.floor(expires / 1000)}&sig=a`, view: 'front' }],
];

beforeEach(() => {
  calls = [];
  requestType = 'content-api';
  answer = () => image();
  globalThis.fetch = async (url, options) => {
    calls.push({ url: new URL(url), options });
    const reply = await answer(new URL(url));
    if (reply instanceof Error) throw reply;
    if (reply instanceof Response) return reply;
    const [status, body] = reply;
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
});

describe('reading entries', () => {
  it('adds the image URL with the options of the field and leaves the rest alone', async () => {
    const result = await start().run('findOne', {}, { title: 'A', other: { id: 5 }, image: car(160719855) });
    assert.match(result.image.image_url, /^https:\/\/api\.vehicleimagery\.com\/x/);
    assert.deepEqual({ ...result.image, image_url: 0 }, { ...car(160719855), image_url: 0 });
    assert.deepEqual(result.other, { id: 5 });
    assert.equal(calls[0].url.pathname, '/api/id/160719855/front');
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { color: 'Alpine White', format: 'png', width: '800', transparency: 'true' });
    assert.equal(calls[0].options.headers['x-api-key'], KEY);
  });

  it('finds images in lists, components, dynamic zones and relations', async () => {
    const entry = () => ({
      image: car(1),
      box: { photo: car(2) },
      boxes: [{ photo: car(3) }, { photo: null }],
      zone: [{ __component: 'shared.box', photo: car(4) }, { __component: 'gone.away', photo: car(9) }],
      dealer: { photo: car(5), listings: [{ image: car(1) }] },
    });
    const [first] = await start().run('findMany', {}, [entry(), entry()]);
    const urls = [first.image, first.box.photo, first.boxes[0].photo, first.zone[0].photo, first.dealer.photo, first.dealer.listings[0].image];
    assert.ok(urls.every((value) => value.image_url));
    assert.equal(first.zone[1].photo.image_url, undefined);
    assert.equal(calls.length, 5, 'the same image is requested once');
  });

  it('sends at most five requests at the same time', async () => {
    let running = 0;
    let most = 0;
    answer = async () => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 2));
      running--;
      return image();
    };
    const result = await start().run('findMany', {}, Array.from({ length: 40 }, (_, index) => ({ image: car(index + 1) })));
    assert.equal(most, 5);
    assert.equal(calls.length, 40);
    assert.ok(result.every((entry) => entry.image.image_url));
  });

  it('does not send requests for the admin panel', async () => {
    requestType = 'admin';
    const result = await start().run('findMany', {}, [{ image: car() }]);
    assert.deepEqual(result, [{ image: car() }]);
    assert.equal(calls.length, 0);
  });

  it('copes with empty results and numbers', async () => {
    const { run } = start();
    assert.equal(await run('findOne', {}, null), null);
    assert.equal(await run('count', {}, 3), 3);
    assert.deepEqual(await run('findOne', {}, { image: null }), { image: null });
    const published = await run('publish', {}, { documentId: 'a', entries: [{ image: car() }] });
    assert.ok(published.entries[0].image.image_url);
  });

  it('answers with null and one warning if the API fails, and never shows the key', async () => {
    answer = () => new TypeError(`fetch failed ${KEY}`);
    const { run } = start();
    for (let round = 0; round < 3; round++) {
      const result = await run('findOne', {}, { title: 'A', image: car() });
      assert.deepEqual(result, { title: 'A', image: { ...car(), image_url: null } });
    }
    assert.equal(calls.length, 1, 'it waits a minute before the next try');
    assert.equal(logs.length, 1);
    assert.ok(!logs[0].includes(KEY));
  });
});

describe('image URLs over time', () => {
  it('are reused for a day, renewed after that and kept while the API is down', async (test) => {
    test.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    const { run } = start();
    const read = async () => (await run('findOne', {}, { image: car() })).image.image_url;
    const first = await read();
    test.mock.timers.tick(DAY - 1000);
    assert.equal(await read(), first);
    assert.equal(calls.length, 1);

    test.mock.timers.tick(2000);
    answer = () => [500, { error: 'down' }];
    assert.equal(await read(), first, 'the old URL is still valid');
    assert.equal(calls.length, 2);

    test.mock.timers.tick(6 * DAY);
    assert.equal(await read(), null, 'an expired URL is never returned');

    test.mock.timers.tick(61_000);
    answer = () => image();
    assert.notEqual(await read(), first);
  });

  it('are renewed before a short validity ends', async (test) => {
    test.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    answer = () => image(Date.now() + 3 * 3_600_000);
    const { run } = start();
    const read = async () => (await run('findOne', {}, { image: car() })).image.image_url;
    const first = await read();
    test.mock.timers.tick(2 * 3_600_000 + 1000);
    assert.notEqual(await read(), first);
  });
});

describe('saving entries', () => {
  it('stores the choice without the URL', async () => {
    const data = { image: { ...car(), image_url: 'https://x', extra: { a: 1 } }, zone: [{ __component: 'shared.box', photo: '{"id":"7"}' }] };
    await start().run('create', { data }, null);
    assert.deepEqual(data.image, car());
    assert.deepEqual(data.zone[0].photo, { id: 7, view: 'front_left', color: 'default' });
  });

  it('accepts an empty field', async () => {
    const data = { image: null, box: null };
    await start().run('update', { data }, null);
    assert.deepEqual(data, { image: null, box: null });
  });

  for (const value of ['BMW', 5, [], {}, { id: 'x' }, { id: -1 }, { id: 1.5 }, { id: 1, view: '../me' }, { id: 1, view: {} }]) {
    it(`refuses ${JSON.stringify(value)}`, async () => {
      await assert.rejects(start().run('update', { data: { image: value } }, null), { name: 'ValidationError', message: /^image: / });
    });
  }
});

describe('admin panel', () => {
  const CATALOG = {
    '/api/brands': { brands: ['Audi', 'BMW'] },
    '/api/BMW': { models: ['3 Series', 'X5'] },
    '/api/BMW/X5': [{ years: [2013, 2018] }, { years: [2018] }],
    '/api/BMW/X5/2018': [{ variants: ['SUV'] }],
    '/api/BMW/X5/2013': [{ variants: ['SUV'] }],
    '/api/BMW/X5/2018/SUV': [{ trims: ['base', 'M'] }],
    '/api/BMW/X5/2013/SUV': [{ trims: ['base'] }],
    '/api/BMW/X5/2018/SUV/base/all': [{ id: 11, views: { front: true, rear: false }, colors: ['default', 'Alpine White'] }],
    '/api/BMW/X5/2018/SUV/M/all': [{ id: 12, views: { front: true }, colors: ['default'] }],
    '/api/BMW/X5/2013/SUV/base/all': [{ id: 13, views: { front: true }, colors: ['default'] }],
  };
  beforeEach(() => {
    answer = (url) => (CATALOG[url.pathname] ? [200, CATALOG[url.pathname]] : [404, { error: "Brand 'X' not found — check /api/brands." }]);
  });

  it('lists brands and models first', async () => {
    const { admin } = start();
    assert.deepEqual((await admin('options', {})).body, { brands: ['Audi', 'BMW'], car: null });
    assert.deepEqual((await admin('options', { brand: 'BMW' })).body, { brands: ['Audi', 'BMW'], models: ['3 Series', 'X5'], car: null });
  });

  it('chooses the newest year, the first variant and the first trim', async () => {
    const { body } = await start().admin('options', { brand: 'BMW', model: 'X5' });
    assert.deepEqual(body.car, { id: 11, brand: 'BMW', model: 'X5', year: 2018, variant: 'SUV', trim: 'base' });
    assert.deepEqual([body.years, body.trims, body.views, body.colors], [[2018, 2013], ['base', 'M'], ['front'], ['default', 'Alpine White']]);
  });

  it('keeps a choice that still exists and replaces one that does not', async () => {
    const { admin } = start();
    assert.equal((await admin('options', { brand: 'BMW', model: 'X5', year: '2018', variant: 'SUV', trim: 'M' })).body.car.id, 12);
    assert.equal((await admin('options', { brand: 'BMW', model: 'X5', year: '2013', variant: 'SUV', trim: 'M' })).body.car.id, 13);
    await admin('options', { brand: 'BMW', model: 'X5' });
    const before = calls.length;
    await admin('options', { brand: 'BMW', model: 'X5' });
    assert.equal(calls.length, before, 'the lists are cached');
  });

  it('sends the preview as a data URL', async () => {
    answer = (url) => (url.pathname === '/x' ? new Response('abc', { headers: { 'content-type': 'image/webp' } }) : image());
    const { body } = await start().admin('preview', { id: '11', view: 'front', color: 'Alpine White' });
    assert.deepEqual(body, { image: 'data:image/webp;base64,YWJj' });
    assert.equal(calls[1].options.headers, undefined, 'the key only goes to the API');
  });

  for (const [title, config, reply, pattern] of [
    ['a missing key', { apiKey: '' }, null, /API key is missing/],
    ['a wrong key', undefined, [403, { error: 'Invalid API Key' }], /API key is not valid/],
    ['an unknown error', undefined, [500, '<html>'], /\(500\)/],
    ['a lost connection', undefined, new TypeError('x'), /could not be reached/],
  ]) {
    it(`explains ${title}`, async () => {
      answer = () => reply;
      const { admin } = start(config);
      for (const name of ['options', 'preview']) {
        const ctx = await admin(name, { id: '1' });
        assert.equal(ctx.status, 400);
        assert.match(ctx.message, pattern, name);
      }
    });
  }

  it('refuses a preview without a car', async () => {
    assert.match((await start().admin('preview', {})).message, /id/);
    assert.equal(calls.length, 0);
  });

  it('protects its routes', () => {
    for (const route of plugin.routes.admin.routes) assert.deepEqual(route.config.policies, ['admin::isAuthenticatedAdmin']);
  });
});
