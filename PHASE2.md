# Phase 2 implementation notes

## Running and demonstrating the changes

Use the installation commands in README.md. Existing installations need `npm ci` and a server restart. The API initializes additive indexes when it connects. The local database and accounts carry forward.

**Customer walkthrough.** Open Gift finder in the navigation or category menu. Choose Birthday, Friend, Technology and ₹2,000. Inspect a match reason, add an item and use checkout. Try “hedphone” in the header search and “mobile under 15000” on the listing page. The assistant can find gifts, show current coupons and check the signed-in customer's latest order. Save a sold-out item to your wishlist for a restock notice. Open My spending from the profile or footer, enter a monthly limit, and revisit after an order reaches Delivered. Download the demonstration PDF from My orders or tracking after confirmation.

**Administrator walkthrough.** Open Products to edit a saved item's price or stock and download its QR. In Coupons, configure a future UTC expiry on an active coupon to display its countdown. Confirm a customer order to enable the invoice. Advance it to Delivered to update spending and revenue. Open Insights to inspect review sentiment, completed-month sales and inventory suggestions.

## Changes to storage

User adds an optional monthlyBudget in integer rupees. Coupon adds optional expiresAt. Notification adds category and eventKey. A partial unique index on user and eventKey protects monthly threshold notices. Order adds indexes for customer/status and status/creation time. SearchTerm records a normalized submitted search term with a counter. Older notifications use a display fallback. Older coupons remain valid until deactivated. Reviews are classified on read and financial analytics use historical order snapshots.

## API additions

Paths below use the existing /api prefix.

| Method and path | Access | Result |
| --- | --- | --- |
| GET /discovery?q= | Public | Corrected terms, up to five available catalogue matches including stock information, popular terms |
| POST /searches | Public, rate limited | Count a submitted term with catalogue results |
| GET /gifts?occasion=&recipient=&budget=&interest= | Public | Up to eight ranked in-stock gifts and reasons |
| GET /offers | Public | Active coupons with future expiry |
| GET /trending | Public | Up to four catalogue products ranked by 30-day non-cancelled unit orders |
| GET /spending | Signed in | Delivered spending, savings, budget and activity |
| PUT /spending/budget | Signed in | Set integer budget, zero disables it |
| GET /orders/:id/invoice | Owner or administrator | PDF for confirmed through delivered orders |
| GET /products/:id/qr | Public | Product URL encoded as a downloadable PNG |
| GET /admin/insights | Administrator | Customer feedback summary, historical sales, demand and forecasts |
| PUT /notifications/:id/seen | Owner | Mark one notification read |

GET /products also accepts positive page and size (1–60). The paginated response preserves the array format and supplies X-Total-Count. Omitting page preserves the original response. Coupon writes accept ISO expiry. The chat, review details, wishlist, order transitions and product edits use their existing routes.

## Algorithms and decisions

- Gift matching first excludes unavailable and over-budget items. Score out of 100 = 45 × interest match + 20 × occasion affinity + 15 × recipient affinity + 10 × rating/5 + 10 × price/budget. The three affinity indicators are binary. Occasion and recipient map to editable category lists in server/discovery.js. Scores describe these rules rather than a probability of customer satisfaction.
- Search normalizes English terms, applies aliases, handles partial text and finds nearby catalogue tokens using Levenshtein distance. Short terms use exact or partial matching. Longer terms allow one or two edits. Explicit price ceilings survive correction. Suggestions are debounced by 230 ms. Recent terms are browser-local. Popularity counts matching submitted searches.
- Spending sums delivered net totals and coupon discounts. Average order value divides net spend by delivered order count. Category net spend allocates the order discount proportionally to line subtotal. Top category uses unit counts. UTC delivery month determines budget usage. Remaining = budget minus current month spend. Alerts occur at 80% and 100%, once per customer, threshold and month.
- The forecast estimates a typical next month from the preceding three complete UTC months. Each must contain delivered sales. Revenue estimate = sum of monthly net revenue / 3. Growth = 100 × (latest complete month − previous month) / previous month. Demand rounds three-month mean units upward. Suggested reorder = max(0, demand − available stock).
- Sentiment counts positive and negative English words. A negator reverses the next recognized polarity within three tokens. The score sign gives the label. Percentages divide each label count by submitted reviews. Two or more negative reviews qualify as repeated feedback. Imported sample reviews are excluded.
- Back-in-stock and wishlist price reductions are detected from before/after product state inside database transactions. Retrying the same update produces no additional transition. Cancelling an order can also restore availability. The existing price-target, order and inventory notices remain in use.

## Files

New application modules are client/Advanced.jsx, server/discovery.js, server/insights.js and server/phase2.js. New regression cases are in tests/advanced-cases.js. Integration changes touch client/main.jsx, client/components.jsx, client/Storefront.jsx, client/Account.jsx, client/Admin.jsx, client/styles.css, server/api.js, server/admin.js, server/commerce.js, server/models.js, server/validation.js, server/start.js, tests/api.test.js and tests/browser.js. Package manifests add PDFKit and qrcode. Configuration and documentation changes are in .env.example, README.md and this file.

## Verification and limitations

| Executed check | Expected outcome | Observed outcome |
| --- | --- | --- |
| Baseline API and browser suite | Existing flows succeed | 16 API cases and browser workflow passed |
| Spelling, price ceilings, pagination and search counts | Correct real catalogue queries and limited pages | Passed |
| Gifts and chat | Ranked affordable gifts, honest empty results and comparison fallback | Passed |
| Customer spending and threshold retries | Delivered-only totals and one matching notification | Passed |
| Invoice permissions and binary output | Owner/admin PDF, unauthorized denial, cancelled order rejected | Passed |
| QR download | PNG returned for a real product | Passed |
| Sentiment and forecasts | Negation handled, known mean/growth reproduced, sparse history suppressed | Passed |
| Wishlist and restock retries | One notice per observed change | Passed |
| Flash expiry and trending | Expired coupons disappear and cannot discount checkout, ordered item trends | Passed |
| Viewport and browser flows | Homepage fits 360, 390, 768 and 1440 pixels; shopping, gift, budget and admin pages work | Passed in Chromium |
| Invoice layout | Sample invoice renders legibly | Rendered with Poppler and inspected |

The local demo listens on loopback. QR generation was tested locally. Physical phone scanning was untested. To demonstrate on a trusted LAN, set LISTEN_HOST, WEBSITE_URL and APP_ORIGIN to match the reachable host and port, restart the app and verify the website directly from the device. Use the phone camera after connectivity succeeds. Enable network access only when appropriate for the demo accounts.

English matching, a small review lexicon, catalogue-wide candidate loading and three-month averages are sized for this project. Missing complete sales months suppress forecasts. Coupon savings reflect discounts stored at checkout. Browser testing covered Chromium. A production deployment would require its own load testing, security review and payment integration.

## Twenty viva questions

1. **Why retain the existing product collection?** The recommendation, search, QR and cart modules can refer to the same product IDs and prices.
2. **What eliminates unaffordable gifts?** A hard budget and availability filter runs before scoring.
3. **What does the gift percentage mean?** It is a normalized weighted fit to the project's rules.
4. **Why extract a price before matching words?** A monetary ceiling is a numeric constraint, while words identify product attributes.
5. **How can samsng match Samsung?** Their normalized strings differ by one character insertion.
6. **Why debounce autocomplete?** A brief pause combines rapid keystrokes into one request.
7. **How do popular and recent searches differ?** The server counts submitted terms globally. The browser keeps a short list for that device.
8. **How does the chatbot handle missing stock?** Its product intents search available records and return a limited or empty result.
9. **What prevents access to another customer's invoice?** The signed JWT identifies the caller. The database lookup restricts ownership unless the caller is an administrator.
10. **Why use order snapshots for invoices?** Later price and product-name edits should not change historical purchase amounts.
11. **What does the invoice QR encode?** A reference derived from the order ID. It contains no address, email or payment details.
12. **Why can a localhost QR fail on a phone?** Localhost refers to the scanning device, so the URL needs a host reachable by that phone.
13. **Why use delivery dates for spend?** Fulfilment provides a stored event against which completed spending can be recognized consistently.
14. **How are coupons allocated across categories?** Each line receives the same proportional share of the order discount.
15. **How are repeated budget notifications suppressed?** A unique compound index covers the customer's monthly threshold event key.
16. **What is the effect of negation?** A nearby negator reverses a recognized polarity word, so “not bad” scores positively.
17. **Why exclude imported reviews from sentiment analytics?** The dashboard describes actual customer submissions to this installation.
18. **What is the minimum forecasting history?** Three consecutive complete calendar months containing delivered sales.
19. **Why round demand up?** Products are restocked in whole units. Available inventory is subtracted from estimated demand.
20. **How is compatibility verified?** The original tests run again, new fields are additive, pagination is optional and live records are compared to a pre-change export.

