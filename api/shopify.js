import { proxyPost, json } from './_lib.js';

export const config = { runtime: 'edge' };

// Host allowlist — only forward to a valid *.myshopify.com Admin GraphQL API.
const STORE_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;

export default async function handler(request) {
  const store = new URL(request.url).searchParams.get('store');
  if (!store || !STORE_RE.test(store)) {
    return json({ error: 'Invalid store domain (expected your-store.myshopify.com).' }, 400);
  }
  const token = request.headers.get('x-shopify-access-token') || '';
  return proxyPost(request, `https://${store}/admin/api/2024-04/graphql.json`, {
    'X-Shopify-Access-Token': token,
  });
}
