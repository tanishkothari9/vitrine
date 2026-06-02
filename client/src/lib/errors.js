// ════════════════════════════════════════════════════════════════
//  User-facing error messages.
//  Raw HTTP codes, stack traces and provider jargon never reach the UI —
//  every failure is mapped to a calm, actionable sentence.
// ════════════════════════════════════════════════════════════════

function statusOf(msg) {
  return (msg.match(/HTTP\s+(\d{3})/) || [])[1] || '';
}

export function friendlyShopifyError(e) {
  const msg = (e && e.message) ? String(e.message) : '';
  const code = statusOf(msg);
  const m = msg.toLowerCase();

  if (/failed to fetch|networkerror|network request failed|load failed/.test(m)) {
    return "We couldn't reach the Vitrine server. Make sure it's running, then try again.";
  }
  if (code === '401' || /unauthorized|invalid api key|invalid access token|access denied|not authorized|invalid token/.test(m)) {
    return "We couldn't sign in to that store. Check your Admin API access token and try again.";
  }
  if (code === '403' || /forbidden|missing.*scope|requires merchant approval|permission/.test(m)) {
    return "That access token is missing permissions. Enable the write_products, write_files, read_shop and read_locations scopes, reinstall the app, and copy a fresh token.";
  }
  if (code === '402' || /payment required|plan/.test(m)) {
    return "This store can't be reached right now — its plan may not allow API access. Check it in your Shopify admin.";
  }
  if (code === '404' || code === '502' || code === '503' || /not found|enotfound|getaddrinfo|could not resolve|econnrefused|unknown store/.test(m)) {
    return "We couldn't find that store. Check the URL — it should look like your-store.myshopify.com.";
  }
  if (code === '423') {
    return "That store is temporarily locked. Please try again later.";
  }
  if (code === '429' || /rate limit|too many requests|throttled/.test(m)) {
    return "Shopify is busy right now (too many requests). Wait a moment and try again.";
  }
  if (code && /^5/.test(code)) {
    return "Shopify had a problem responding. Please try again in a moment.";
  }
  return "We couldn't connect to your store. Double-check the store URL and access token, then try again.";
}

const AI_NAMES = { claude: 'Anthropic (Claude)', gemini: 'Google (Gemini)', groq: 'Groq' };

export function friendlyAiError(e, provider) {
  const name = AI_NAMES[provider] || 'your AI provider';
  const m = ((e && e.message) ? String(e.message) : '').toLowerCase();

  if (/failed to fetch|networkerror|network request failed|load failed/.test(m)) {
    return `We couldn't reach ${name}. Check your connection and try again.`;
  }
  if (/api key|api_key|x-api-key|unauthorized|invalid.*key|authentication|permission denied|forbidden|invalid_api_key|401|403/.test(m)) {
    return `Your ${name} API key looks invalid. Double-check it and save again.`;
  }
  if (/quota|rate limit|too many requests|exceeded|billing|insufficient|credit|429/.test(m)) {
    return `Your ${name} account hit a rate or usage limit. Wait a little and try again.`;
  }
  return `We couldn't verify your ${name} key right now. You can continue and fix it before generating listings.`;
}
