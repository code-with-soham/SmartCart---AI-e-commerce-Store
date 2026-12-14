# SmartCart

SmartCart is a local shopping application built with React, Vite, Tailwind, Express and MongoDB. The seed includes 42 products across six categories. Product images and fonts are served locally.

## Run locally

Use Node.js 22.20 or newer. From this directory run:

```sh
npm ci
npm run dev
```

Open [SmartCart](http://localhost:5173). In PowerShell, use `npm.cmd` if script execution is restricted. The first installation needs internet access for dependencies and the MongoDB binary. The application starts a single-node replica set with persistent data in `.local/mongo`. Startup seeds an empty catalogue automatically. To seed separately, stop the app and run `npm run seed`.

| Local demo account | Email | Password |
| --- | --- | --- |
| Customer | customer@smartcart.local | LocalShopper!42 |
| Administrator | admin@smartcart.local | LocalAdmin!42 |

Use separate browser sessions to demonstrate customer and admin actions. The admin panel is at `/admin`. Try coupon `SMART10` on a cart worth at least ₹999. Online payments are simulated. Mark an order delivered to enable its customer review and include it in sales charts.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Serve the API and Vite on the same local port |
| `npm run build` and then `npm start` | Build and serve the production frontend locally |
| `npm test` | Exercise the API against a separate temporary MongoDB replica set |
| `npm run build` and then `npm run test:ui` | Exercise the built UI in Chromium using a fresh test database |

Browser tests use installed Chrome or Edge on Windows. On another system, set `CHROME_PATH` to a Chromium executable or run `npx playwright install chromium`. Screenshots are written under `.local/screenshots`.

## Configuration and source

Copy `.env.example` to `.env` to change the port or use an external replica set. For an external database, supply `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters and the matching `APP_ORIGIN`. Demo credentials are created only for the bundled local database. To appoint an external database administrator, register an account and set its role to `admin` through your database administration tool.

- `client/` contains storefront, account, checkout and admin screens.
- `server/models.js` defines the twelve collections and their indexes.
- `server/db.js` and `server/data/catalog.json` initialize the catalogue, price history and local accounts.
- `server/api.js` and `server/admin.js` define the REST endpoints under `/api`. Authenticated requests send a JWT as a Bearer token.
- `server/commerce.js` handles stock changes, checkout, cancellation and tracking in transactions.
- `server/logic.js` scores recommendations and searches combinations of up to three distinct products per budget.
- `tests/` contains executable API and browser checks.

Sample product photography, descriptions and initial sample reviews are drawn from DummyJSON. Prices, stock, warranties and sustainability flags are project fixtures. The product detail page distinguishes catalogue samples from customer reviews. Book covers were created for this project. DM Sans is distributed under the SIL Open Font License.


## Phase 2

Gift Finder is available at `/gifts`, personal spending at `/spending`, and admin feedback and forecasts at `/admin/insights`. Existing installations can run `npm ci` and restart the app. Use `npm run build` before launching the production frontend. Product QR codes use WEBSITE_URL, which defaults to the configured APP_ORIGIN or localhost.

The implementation notes include demonstration workflows, endpoint and schema changes, formulas, executed checks, limitations and viva questions. [Phase 2 guide](PHASE2.md)
