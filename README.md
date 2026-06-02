# Vitrine

**Turn a folder of product photos into a fully-listed, live Shopify catalog — in minutes, not days.**

Vitrine is an AI-powered bulk product studio for Shopify. You drop in your product images, the AI writes everything a listing needs, and Vitrine publishes the finished products straight to your store — titled, described, priced, tagged, SEO-optimized, variant-mapped, and ready for Google Shopping ads.

---

## The problem it solves

Listing products on Shopify is the most tedious part of running a store. For every single item a merchant has to:

- Write a title, a handle, and a polished description
- Come up with tags, an SEO title, and a meta description
- Fill in Google Shopping fields (category, gender, age group, condition…) so the product can be advertised
- Set up variants (colour, size) and wire each one to the right image
- Upload and organize images, then create the product and assign it to collections

Doing this **by hand for dozens or hundreds of products** is hours of repetitive copy-writing and clicking — and the results are usually inconsistent, off-brand, and missing the metadata that ads and search actually need.

**Vitrine removes that work entirely.** Point it at your images, and it produces consistent, on-brand, ad-ready listings at the speed of bulk — while keeping you in control to review and edit before anything goes live.

---

## What Vitrine does

1. **Understands your store.** On connect, it reads your existing catalog and learns your brand voice, tag style, price tiers, and categories — so new listings sound like *your* store, not a generic template.
2. **Organizes your images visually.** A drag-and-drop board lets you group photos into products and variants, crop them to consistent ratios, and pick the featured shot.
3. **Generates the entire listing with AI.** From the images (and an optional one-line hint), it writes the title, URL handle, rich HTML description, vendor, product type, tags, SEO title & meta, and a complete set of Google Shopping fields.
4. **Lets you review and refine.** Every field is editable, and any product can be regenerated on its own without touching the rest of the queue.
5. **Publishes directly to Shopify.** It uploads images to your store's CDN, creates the products as live, builds variants with auto-generated SKUs and inventory, assigns them to the collections you chose, and publishes them to all your sales channels — no CSV import step required.

Everything runs **locally and privately**. Your API keys, images, and product data stay on your machine; nothing is stored on any external server.

---

## Key features

- **AI listing generation** — titles, descriptions, tags, SEO, and Google Shopping metadata from images alone.
- **Store intelligence layer** — matches the tone, tags, and pricing language of your existing catalog.
- **Visual variant board** — drag-and-drop grouping of products and colour/style variants, with built-in image cropping.
- **Direct-to-Shopify publishing** — creates real, live products via the Admin GraphQL API; no manual CSV import.
- **Google Shopping ready** — every product ships with the fields needed for Shopping ads and feeds.
- **Multi-provider AI with fallback** — works with Anthropic (Claude), Google (Gemini), or Groq; if one fails, the next takes over.
- **Batch queue** — list a set, save it as a batch, and keep adding more while earlier batches publish.
- **Sandbox mode** — explore the entire workflow with realistic demo data, no Shopify store or API keys required.

---

## Where we're going next

Today Vitrine owns the hardest part of running a Shopify store: **getting great products listed, fast.** That's the foundation.

Next, we're building an **intelligence layer** on top of it — evolving Vitrine from a bulk uploader into a **complete, AI-native Shopify store manager.** The vision is a single assistant that doesn't just create listings, but actively *runs* the store with you:

- **Catalog intelligence** — spot weak titles, thin descriptions, missing metadata, and underperforming listings, then fix them automatically.
- **Pricing & inventory guidance** — surface what to restock, what to discount, and where margins are slipping.
- **Performance-aware optimization** — learn from what sells and continuously improve listings, tags, and Shopping feeds for conversion and ad performance.
- **Conversational control** — manage products, collections, and campaigns by simply describing what you want.

The goal: your store, with built-in intelligence — proactively managed, not just manually maintained.

---

## Setup guide

### Requirements

- [Node.js](https://nodejs.org) (any recent version)
- A Shopify store with an **Admin API access token** from a custom app
- *(Optional)* At least one AI key — Anthropic (Claude), Google (Gemini), or Groq
  - No keys? Use **Sandbox mode** to explore the full app with demo data.

### 1. Install

```bash
npm run install:all
```

This installs the (zero-dependency) server and the React client.

### 2. Build & run

```bash
npm run build     # build the client
npm start         # start Vitrine
```

Then open **http://localhost:8080**. The server runs on localhost only.

> **Developing?** Run `npm run dev:server` and `npm run dev:client` in two terminals for hot-reload (client on `http://localhost:5173`, proxied to the server).

### 3. Connect your Shopify store

1. In Shopify admin: **Settings → Apps and sales channels → Develop apps → Create an app**
2. Under **Configuration → Admin API scopes**, enable: `write_products`, `write_files`, `read_shop`, `read_locations`
3. **Install** the app and copy the **Admin API access token** (`shpat_…`)
4. In Vitrine, enter your store URL (`your-store.myshopify.com`) and the token, then click **Save & Connect**

### 4. Add an AI provider

Enter one or more keys in the **AI provider** panel. Vitrine tries them in priority order and falls back automatically if one fails.

| Provider | Key format | Model |
|----------|-----------|-------|
| Anthropic (Claude) | `sk-ant-…` | `claude-sonnet-4-20250514` |
| Google (Gemini) | `AIza…` | `gemini-2.5-flash` |
| Groq | `gsk_…` | `meta-llama/llama-4-scout-17b-16e-instruct` |

**Priority:** Claude → Gemini → Groq.

### 5. List your products

Add images → organize them on the board → enter pricing → generate with AI → review → **Publish to Shopify**.

Prefer to look around first? Click **Explore in Sandbox** on the connect screen to walk through the entire workflow with demo products — no store or keys needed.
