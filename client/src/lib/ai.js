// ── Prompt builders ─────────────────────────────────────────────────

function buildStoreContextPrompt(products) {
  const summaries = products.slice(0, 15).map(p => ({
    title: p.title,
    desc: p.description?.substring(0, 180) || '',
    tags: p.tags?.slice(0, 6),
    price: p.priceRangeV2?.minVariantPrice?.amount,
    type: p.productType,
    vendor: p.vendor,
  }));

  return `Analyze these existing Shopify products to understand this store's style.
Return ONLY valid JSON — no markdown, no explanation:

${JSON.stringify(summaries, null, 2)}

{
  "brandVoice": "one sentence describing tone (e.g. casual and warm, professional, aspirational luxury)",
  "categories": ["array of main product categories found"],
  "tagStyle": "describe tag patterns (e.g. lowercase descriptive keywords, occasion-based, colour-first)",
  "priceRange": "price tier description (e.g. budget ₹200-₹800, mid-range ₹800-₹3000, premium ₹3000+)",
  "targetAudience": "primary customer in one sentence",
  "commonVendors": ["vendor names seen"],
  "descriptionLength": "short (1-2 sentences) | medium (2-3 sentences) | long (4+ sentences)"
}`;
}

function buildProductPrompt(group, storeContext) {
  const ctx = storeContext ? `
Store brand voice: ${storeContext.brandVoice}
Common categories: ${storeContext.categories?.join(', ')}
Tag style: ${storeContext.tagStyle}
Price tier: ${storeContext.priceRange}
Target audience: ${storeContext.targetAudience}
Description length: ${storeContext.descriptionLength}` : '';

  const variants = group.variants?.filter(v => v.label).map(v => v.label) || [];
  const variantBlock = variants.length
    ? `Colour/style variants visible across images: ${variants.join(', ')}`
    : 'Single product (no colour/style variants).';

  const hint = group.data?.shortDesc
    ? `\nSeller note: "${group.data.shortDesc}"`
    : '';

  const price = group.data?.price ? `₹${group.data.price}` : 'unknown';

  return `You are a Shopify product listing expert for an Indian e-commerce store.
${ctx}

Product details:
- Price: ${price}
- ${variantBlock}${hint}

Carefully look at all provided product images. Return ONLY valid JSON — no markdown backticks, no extra text:

{
  "title": "Specific product title, 5-8 words, describes the actual item",
  "handle": "url-slug-lowercase-hyphenated",
  "description_html": "<p>Write ${storeContext?.descriptionLength || '2-3 sentence'} professional HTML description matching the store voice. Focus on material, use case, style. No emojis.</p>",
  "vendor": "Infer brand/vendor name or use generic if unclear",
  "product_type": "Specific category e.g. Kurti, Dress, T-Shirt, Mug, Poster",
  "tags": ["8-12 relevant searchable tags — colour, material, occasion, style, category"],
  "seo_title": "SEO title max 70 chars — include key product attributes",
  "seo_description": "SEO meta max 160 chars — compelling, keyword-rich",
  "google_shopping": {
    "product_category": "Full Google Shopping taxonomy e.g. Apparel & Accessories > Clothing > Dresses",
    "gender": "Female | Male | Unisex",
    "age_group": "Adult | Kids | Infant",
    "condition": "new",
    "custom_label_0": "season e.g. summer / winter / all-season",
    "custom_label_1": "occasion e.g. casual / festive / office / party",
    "custom_label_2": "style type e.g. indo-western / western / ethnic / streetwear",
    "custom_label_3": "",
    "custom_label_4": ""
  },
  "color": "Primary colour name",
  "material": "Fabric or material if inferrable from image, else empty string"
}`;
}

// ── Provider callers ─────────────────────────────────────────────────

async function callClaude(images, prompt, apiKey) {
  const content = [
    ...images.map(img => ({
      type: 'image',
      source: { type: 'base64', media_type: img.mime, data: img.b64 },
    })),
    { type: 'text', text: prompt },
  ];

  const res = await fetch('/proxy/claude', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1200,
      messages: [{ role: 'user', content }],
    }),
  });
  const d = await res.json();
  if (d.error) throw new Error(d.error.message);
  return d.content?.filter(b => b.type === 'text').map(b => b.text).join('') || '';
}

async function callGemini(images, prompt, apiKey) {
  const parts = [
    ...images.map(img => ({ inline_data: { mime_type: img.mime, data: img.b64 } })),
    { text: prompt },
  ];

  const res = await fetch('/proxy/gemini?model=gemini-2.5-flash', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 1200 },
    }),
  });
  const d = await res.json();
  if (d.error) throw new Error(d.error.message || d.error.status);
  return d.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

async function callGroq(images, prompt, apiKey) {
  // Groq supports only one image — use primary
  const content = [
    { type: 'text', text: prompt },
    ...images.slice(0, 1).map(img => ({
      type: 'image_url',
      image_url: { url: `data:${img.mime};base64,${img.b64}` },
    })),
  ];

  const res = await fetch('/proxy/groq', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'meta-llama/llama-4-scout-17b-16e-instruct',
      max_tokens: 1200,
      temperature: 0.4,
      messages: [{ role: 'user', content }],
    }),
  });
  const d = await res.json();
  if (d.error) throw new Error(typeof d.error === 'string' ? d.error : d.error?.message || 'Groq error');
  return d.choices?.[0]?.message?.content || '';
}

// Text-only call (for store context analysis)
async function callAIText(prompt, aiKeys) {
  if (aiKeys.claude) {
    const res = await fetch('/proxy/claude', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': aiKeys.claude,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 600,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const d = await res.json();
    if (d.error) throw new Error(d.error.message);
    return d.content?.filter(b => b.type === 'text').map(b => b.text).join('') || '';
  }
  if (aiKeys.gemini) {
    const res = await fetch('/proxy/gemini?model=gemini-2.5-flash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiKeys.gemini },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 600 },
      }),
    });
    const d = await res.json();
    return d.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }
  throw new Error('No AI key available');
}

function parseJSON(raw) {
  const clean = raw.replace(/```json|```/g, '').trim();
  // Find JSON object in response
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object found in AI response');
  return JSON.parse(clean.slice(start, end + 1));
}

function buildVariantPrompt(variantLabel) {
  const hint = variantLabel ? ` The user labeled this variant "${variantLabel}".` : '';
  return `Analyze this product image carefully.${hint} This is one specific color/style variant of a product.
Return ONLY valid JSON — no markdown, no explanation:

{
  "color": "Precise color name e.g. Sage Green, Cobalt Blue, Warm Beige, Rust Orange, Ivory White",
  "pattern": "Pattern or print if visible e.g. floral, geometric, striped, paisley, solid — or empty string",
  "material": "Material if identifiable e.g. Cotton, Ceramic, Brass, Glass — or empty string",
  "suggested_label": "Best 2-4 word variant label combining color and pattern e.g. Sage Green Floral, Midnight Blue, Ivory Geometric"
}`;
}

// ── Public API ───────────────────────────────────────────────────────

export async function analyzeStoreContext(products, aiKeys) {
  if (!products.length) return null;
  try {
    const prompt = buildStoreContextPrompt(products);
    const raw = await callAIText(prompt, aiKeys);
    return parseJSON(raw);
  } catch (e) {
    console.warn('Store context analysis failed:', e.message);
    return null;
  }
}

export async function generateProduct(group, imagePool, storeContext, aiKeys) {
  // Gather all images for this group (main + all variants), max 5 total
  const allImgIds = [
    ...group.images,
    ...(group.variants || []).flatMap(v => v.images),
  ].slice(0, 5);

  const images = allImgIds
    .map(id => imagePool.find(img => img.id === id))
    .filter(Boolean)
    .filter(img => img.b64);

  if (!images.length) throw new Error('No images with base64 data available');

  const prompt = buildProductPrompt(group, storeContext);
  const providers = ['claude', 'gemini', 'groq'].filter(p => aiKeys[p]);

  if (!providers.length) throw new Error('No AI provider configured');

  const errors = [];
  for (const provider of providers) {
    try {
      let raw;
      if (provider === 'claude')  raw = await callClaude(images, prompt, aiKeys.claude);
      else if (provider === 'gemini') raw = await callGemini(images, prompt, aiKeys.gemini);
      else                         raw = await callGroq(images, prompt, aiKeys.groq);

      const result = parseJSON(raw);
      result._provider = provider;
      return result;
    } catch (e) {
      errors.push(`${provider}: ${e.message}`);
      console.warn(`AI provider ${provider} failed:`, e.message);
    }
  }
  throw new Error('All AI providers failed — ' + errors.join(' | '));
}

export async function generateVariantData(variant, imagePool, aiKeys) {
  const images = variant.images
    .map(id => imagePool.find(img => img.id === id))
    .filter(img => img?.b64)
    .slice(0, 3);

  if (!images.length) return null;

  const prompt = buildVariantPrompt(variant.label);
  const providers = ['claude', 'gemini', 'groq'].filter(p => aiKeys[p]);

  for (const provider of providers) {
    try {
      let raw;
      if (provider === 'claude')       raw = await callClaude(images, prompt, aiKeys.claude);
      else if (provider === 'gemini')  raw = await callGemini(images, prompt, aiKeys.gemini);
      else                             raw = await callGroq(images, prompt, aiKeys.groq);
      const result = parseJSON(raw);
      result._provider = provider;
      return result;
    } catch (e) {
      console.warn(`Variant AI ${provider} failed:`, e.message);
    }
  }
  return null;
}

export function getActiveProvider(aiKeys) {
  if (aiKeys.claude)  return 'claude';
  if (aiKeys.gemini)  return 'gemini';
  if (aiKeys.groq)    return 'groq';
  return null;
}

// Validate the active provider's key with a minimal request.
// Resolves to the provider name on success; throws on auth/network failure.
export async function verifyAiKey(aiKeys) {
  const provider = getActiveProvider(aiKeys);
  if (!provider) return null;

  if (provider === 'claude') {
    const res = await fetch('/proxy/claude', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': aiKeys.claude, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-haiku-4-5-20251001', max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || d.error) throw new Error(d.error?.message || `HTTP ${res.status}`);
    return 'claude';
  }

  if (provider === 'gemini') {
    const res = await fetch('/proxy/gemini?model=gemini-2.5-flash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiKeys.gemini },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'hi' }] }], generationConfig: { maxOutputTokens: 1 } }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || d.error) throw new Error(d.error?.message || d.error?.status || `HTTP ${res.status}`);
    return 'gemini';
  }

  if (provider === 'groq') {
    const res = await fetch('/proxy/groq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiKeys.groq}` },
      body: JSON.stringify({ model: 'meta-llama/llama-4-scout-17b-16e-instruct', max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || d.error) throw new Error((typeof d.error === 'string' ? d.error : d.error?.message) || `HTTP ${res.status}`);
    return 'groq';
  }

  return null;
}
