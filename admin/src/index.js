import { CarImageIcon } from './components/CarImageIcon';

const PLUGIN = 'vehicleimagery';
const text = (id, defaultMessage) => ({ id: `${PLUGIN}.${id}`, defaultMessage });

export default {
  register(app) {
    app.customFields.register({
      name: 'car-image',
      pluginId: PLUGIN,
      type: 'json',
      icon: CarImageIcon,
      intlLabel: text('field.label', 'Car image'),
      intlDescription: text('field.description', 'Choose a car, a paint color and a view'),
      components: {
        Input: async () => import('./components/CarImageInput'),
      },
      options: {
        base: [
          {
            sectionTitle: text('options.title', 'Image'),
            items: [
              {
                name: 'options.format',
                type: 'select',
                intlLabel: text('options.format', 'Format'),
                description: text('options.format.description', 'The default is WebP'),
                options: ['webp', 'png', 'jpeg', 'avif'].map((format) => ({
                  key: format,
                  value: format,
                  metadatas: { intlLabel: text(`format.${format}`, format.toUpperCase()) },
                })),
              },
              {
                name: 'options.width',
                type: 'number',
                intlLabel: text('options.width', 'Width in pixels'),
                description: text('options.width.description', 'Leave it empty for the default size'),
              },
              {
                name: 'options.transparent',
                type: 'checkbox',
                intlLabel: text('options.transparent', 'Transparent background'),
                description: text('options.transparent.description', 'Not available for JPEG'),
              },
              {
                name: 'options.shadow',
                type: 'checkbox',
                intlLabel: text('options.shadow', 'Shadow'),
                description: text('options.shadow.description', 'Adds a shadow under the car'),
              },
            ],
          },
        ],
        advanced: [
          {
            sectionTitle: null,
            items: [
              {
                name: 'required',
                type: 'checkbox',
                intlLabel: text('options.required', 'Required field'),
                description: text('options.required.description', 'You cannot publish an entry if this field is empty'),
              },
            ],
          },
        ],
      },
    });

    app.registerPlugin({ id: PLUGIN, name: 'Vehicle Imagery' });
  },

  registerTrads({ locales }) {
    return Promise.all(
      locales.map(async (locale) => {
        const { default: messages } = await import(`./translations/${locale}.json`).catch(() => ({ default: {} }));
        return { locale, data: Object.fromEntries(Object.entries(messages).map(([id, message]) => [`${PLUGIN}.${id}`, message])) };
      }),
    );
  },
};
