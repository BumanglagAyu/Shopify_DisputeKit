# DisputeKit

DisputeKit is a Shopify app MVP that helps merchants turn Shopify order data into a structured, copy-ready chargeback evidence draft.

## What it does

1. A merchant opens DisputeKit inside Shopify Admin.
2. They search for an order by order name or ID.
3. DisputeKit displays available payment, fulfillment, customer, shipping, and tracking details.
4. The merchant generates an evidence draft based on the Shopify record.
5. The draft can be copied into a chargeback response workflow.

The generator is status-aware: it does not claim that an unfulfilled order was shipped or delivered. If Shopify blocks protected customer fields, the app retries with a safe query and shows the remaining data instead of crashing.

## MVP features

- Embedded Shopify Admin experience
- Shopify Polaris web components
- Order lookup by order name or Shopify order ID
- Shopify Admin GraphQL API integration
- Payment and fulfillment status
- Customer, shipping, fulfillment, and tracking details when available
- Protected-data fallback query
- Evidence-safe draft generation
- Copy to clipboard

## Tech stack

- Shopify CLI
- React Router
- TypeScript
- Shopify App Bridge and Polaris web components
- Shopify Admin GraphQL API
- Prisma with SQLite for local session storage

## Local setup

### Requirements

- Node.js 20.19+ or 22.12+
- A Shopify Partner or Dev Dashboard account
- A Shopify development store

### Install

```bash
npm install
cp shopify.app.example.toml shopify.app.toml
npm run config:link
```

Link the project to a Shopify app, then start development:

```bash
npm run dev
```

Press `p` in the Shopify CLI menu to open the embedded app preview.

## Shopify access

DisputeKit requests:

```text
read_orders,read_customers
```

Customer names, email addresses, and shipping addresses are protected customer data. Enable the required fields from the Shopify Partner Dashboard under **API access requests → Protected customer data access**.

Without protected-field approval, DisputeKit automatically falls back to non-personal order, payment, fulfillment, and tracking data. Blocked values appear as unavailable and are omitted from generated evidence drafts.

## Test flow

1. Create a development-store order.
2. Mark it paid if appropriate.
3. Fulfill it and add tracking information to test fulfillment evidence.
4. Open DisputeKit and search for an order such as `#1001`.
5. Generate and copy the evidence draft.

## Quality checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Current limitations

- This is an MVP, not legal advice and not a guarantee of winning a dispute.
- Protected customer fields require Shopify approval.
- Drafts are rule-based; there is no AI integration.
- There is no billing, PDF export, analytics dashboard, or external tracking API.
- Local development uses SQLite and a temporary Shopify CLI tunnel.

## Production notes

Before installing DisputeKit on a live merchant store:

- Deploy the web app to permanent HTTPS hosting.
- Use a persistent production database such as PostgreSQL for Shopify sessions.
- Set `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, and `SCOPES` as hosting secrets.
- Update production application and OAuth redirect URLs.
- Deploy the Shopify app configuration with `npm run deploy`.
- Complete protected customer data requirements.
- Choose custom distribution for one eligible store/Plus organization, or public distribution and Shopify review for unrelated merchants.

## Security and privacy

- Do not commit `.env` files, Shopify API secrets, access tokens, database credentials, or customer/order exports.
- `shopify.app.toml` is intentionally ignored because it is linked to a specific Shopify app. Commit `shopify.app.example.toml` instead.
- `prisma/dev.sqlite` is intentionally ignored because it contains local Shopify sessions.
- DisputeKit reads order data on demand and does not intentionally persist Shopify order records.

## Project status

Development-store MVP. The core lookup, evidence generation, fallback, and copy flow are implemented and tested locally.
