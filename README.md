# Vehicle Imagery for Strapi

A custom field for car images. Editors choose a car, a paint color and a view, and your website gets the image through the content API. The images come from the API of [Vehicle Imagery](https://vehicleimagery.com/).

![The car image field in the Strapi admin panel](https://raw.githubusercontent.com/vehicleimagery/strapi-plugin-vehicleimagery/main/docs/field.png)

- **Quick to fill in:** After the brand and the model, the field chooses the newest year and the first variant and trim. Editors can change every choice.
- **Preview included:** The field shows the car as soon as it is chosen.
- **No broken images:** The links to the images expire, so the field stores the choice of the editor and adds a current link each time you read the entry.

## Requirements

- Strapi 5
- An API key, which you get by [contacting Vehicle Imagery](https://vehicleimagery.com/contact)

## Installation

1. Install the plugin in your Strapi project:

   ```bash
   npm install @vehicleimagery/strapi-plugin-vehicleimagery
   ```

2. Add the API key to your `.env` file:

   ```bash
   VEHICLEIMAGERY_API_KEY=your-api-key
   ```

3. Add the plugin to `config/plugins.js` or `config/plugins.ts`:

   ```js
   export default ({ env }) => ({
     vehicleimagery: {
       enabled: true,
       config: {
         apiKey: env('VEHICLEIMAGERY_API_KEY'),
       },
     },
   });
   ```

   In a JavaScript project, write `module.exports =` instead of `export default`.

4. Build the admin panel and start Strapi:

   ```bash
   npm run build
   npm run develop
   ```

## Usage

1. Open the **Content-Type Builder** and add a field to a content type or component.
2. Open the **Custom** tab and choose **Car image**.
3. Enter a name and, if you like, the format, the width, a transparent background or a shadow.
4. Open an entry in the **Content Manager** and choose a car.

The content API returns the car with a current link:

```json
{
  "image": {
    "id": 861168897,
    "brand": "Tesla",
    "model": "Model 3",
    "year": 2023,
    "variant": "Sedan",
    "trim": "Standard",
    "view": "front_left",
    "color": "Midnight Silver Metallic",
    "image_url": "https://api.vehicleimagery.com/..."
  }
}
```

Use `image_url` in your website:

```html
<img src="{image.image_url}" alt="{image.year} {image.brand} {image.model}">
```

The field also works in components, dynamic zones and populated relations.

### Fill in the field through the API

Only `id` is required. `view` and `color` are optional.

```json
{ "data": { "image": { "id": 861168897, "view": "rear", "color": "Midnight Silver Metallic" } } }
```

## Good to know

- **Links expire.** Every link is valid for seven days at the latest, and the plugin renews it once a day. If you build a static website, build it at least once every six days. The [image licence](https://vehicleimagery.com/license) allows you to cache an image for up to seven days.
- **If the API cannot be reached,** the plugin uses the last link while it is valid. Without a valid link, `image_url` is `null` and the rest of the entry is returned as usual.
- **Where the link appears.** You get `image_url` from the REST API and the Document Service. Queries that go directly to the database return only the stored choice.
- **Your API key stays on the server.** The admin panel and your website never receive it.
- **Coverage.** Which brands, views and options you can use depends on your API key. The [coverage page](https://vehicleimagery.com/coverage) shows the catalog.

## Support

Open an [issue on GitHub](https://github.com/vehicleimagery/strapi-plugin-vehicleimagery/issues) or write to info@vehicleimagery.com.

## License

[MIT](LICENSE)
