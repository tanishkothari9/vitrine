// ════════════════════════════════════════════════════════════════
//  Sandbox / Demo mode — explore the entire app with zero API keys.
//  Everything here is self-contained (offline) and simulated.
// ════════════════════════════════════════════════════════════════

export function sandboxDelay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ── Demo product imagery (on-theme SVG data-URIs, no network) ────────

function svgDataUri(svg) {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const GLYPHS = {
  dress: '<path d="M-46 -72 L-74 -40 L-52 -22 L-52 88 L52 88 L52 -22 L74 -40 L46 -72 L26 -72 Q0 -42 -26 -72 Z"/>',
  mug:   '<rect x="-64" y="-54" width="100" height="128" rx="12"/><path d="M36 -30 q48 4 48 48 t-48 44"/>',
  frame: '<rect x="-80" y="-92" width="160" height="184" rx="6"/><path d="M-62 56 L-16 -8 L10 28 L40 -22 L62 56"/><circle cx="36" cy="-46" r="15"/>',
  tote:  '<path d="M-66 -32 L-80 90 L80 90 L66 -32 Z"/><path d="M-40 -32 v-12 a40 40 0 0 1 80 0 v12"/>',
  lamp:  '<path d="M-74 28 q74 56 148 0 Z"/><path d="M0 24 q-22 -34 0 -66 q22 32 0 66 Z"/>',
};

function productSvg({ label, sub, glyph, from, to, ink = '#f6f1e7' }) {
  return svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
        `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>` +
      `</linearGradient></defs>` +
      `<rect width="640" height="640" fill="url(#g)"/>` +
      `<g stroke="${ink}" stroke-width="1" opacity="0.10">` +
        `<line x1="0" y1="160" x2="640" y2="160"/><line x1="0" y1="320" x2="640" y2="320"/>` +
        `<line x1="0" y1="480" x2="640" y2="480"/><line x1="160" y1="0" x2="160" y2="640"/>` +
        `<line x1="320" y1="0" x2="320" y2="640"/><line x1="480" y1="0" x2="480" y2="640"/>` +
      `</g>` +
      `<g transform="translate(320 268)" stroke="${ink}" stroke-width="9" fill="none" ` +
        `stroke-linecap="round" stroke-linejoin="round" opacity="0.95">${GLYPHS[glyph]}</g>` +
      `<text x="320" y="512" text-anchor="middle" font-family="Georgia, serif" ` +
        `font-size="42" fill="${ink}" opacity="0.97">${label}</text>` +
      `<text x="320" y="548" text-anchor="middle" font-family="monospace" ` +
        `font-size="17" letter-spacing="4" fill="${ink}" opacity="0.62">${sub}</text>` +
      `<text x="42" y="58" font-family="monospace" font-size="15" letter-spacing="4" ` +
        `fill="${ink}" opacity="0.6">SAMPLE</text>` +
    `</svg>`
  );
}

// Fixed ids so groups can reference them and a reseed stays consistent.
const IMAGES = [
  { id: 'demo-img-kurti-indigo',    name: 'kurti-indigo.jpg',    svg: { label: 'Cotton Kurti', sub: 'INDIGO',     glyph: 'dress', from: '#3f5180', to: '#27314f' } },
  { id: 'demo-img-kurti-terracotta',name: 'kurti-terracotta.jpg',svg: { label: 'Cotton Kurti', sub: 'TERRACOTTA', glyph: 'dress', from: '#b56843', to: '#8a4226' } },
  { id: 'demo-img-kurti-sage',      name: 'kurti-sage.jpg',      svg: { label: 'Cotton Kurti', sub: 'SAGE',       glyph: 'dress', from: '#7d8f6b', to: '#5c6d4d' } },
  { id: 'demo-img-mug-front',       name: 'mug-front.jpg',       svg: { label: 'Stoneware Mug', sub: 'SPECKLED',  glyph: 'mug',   from: '#9d8568', to: '#796247' } },
  { id: 'demo-img-mug-angle',       name: 'mug-angle.jpg',       svg: { label: 'Stoneware Mug', sub: 'DETAIL',    glyph: 'mug',   from: '#8e7a5d', to: '#6c5840' } },
  { id: 'demo-img-poster',          name: 'botanical-print.jpg', svg: { label: 'Botanical Print', sub: 'A3 GICLÉE', glyph: 'frame', from: '#5b6c6e', to: '#3f4e51' } },
  { id: 'demo-img-tote',            name: 'jute-tote.jpg',       svg: { label: 'Jute Tote', sub: 'HANDWOVEN',     glyph: 'tote',  from: '#7c7158', to: '#5b5340' } },
  { id: 'demo-img-diya',            name: 'brass-diya.jpg',      svg: { label: 'Brass Diya', sub: 'BRASS',        glyph: 'lamp',  from: '#a5763d', to: '#754f22' } },
];

function makeDemoImages() {
  return IMAGES.map(img => {
    const url = productSvg(img.svg);
    return {
      id: img.id,
      file: null,
      url,
      b64: null,            // not needed — AI is simulated in sandbox
      mime: 'image/svg+xml',
      name: img.name,
      cdnUrl: null,
      uploadStatus: 'pending',
    };
  });
}

// ── Demo store intelligence ─────────────────────────────────────────

export const SANDBOX_SHOPIFY = { store: 'indie-atelier-demo.myshopify.com', token: 'sandbox' };

export const SANDBOX_STORE_INFO = {
  name: 'Indie Atelier (Demo)',
  currencyCode: 'INR',
  primaryDomain: { url: 'https://indie-atelier-demo.myshopify.com' },
};

const SANDBOX_COLLECTIONS = [
  { id: 'gid://shopify/Collection/9001', title: 'New Arrivals',    count: 42, isSmart: true  },
  { id: 'gid://shopify/Collection/9002', title: 'Apparel',         count: 128, isSmart: false },
  { id: 'gid://shopify/Collection/9003', title: 'Home & Living',   count: 64, isSmart: false },
  { id: 'gid://shopify/Collection/9004', title: 'Handmade',        count: 37, isSmart: false },
  { id: 'gid://shopify/Collection/9005', title: 'Bestsellers',     count: 18, isSmart: true  },
];

const SANDBOX_PUBLICATIONS = [
  { id: 'gid://shopify/Publication/1', name: 'Online Store' },
  { id: 'gid://shopify/Publication/2', name: 'Point of Sale' },
  { id: 'gid://shopify/Publication/3', name: 'Instagram & Facebook' },
];

const SANDBOX_STORE_CONTEXT = {
  brandVoice: 'Warm, earthy and editorial — slow-made goods described with quiet confidence.',
  categories: ['Apparel', 'Home & Living', 'Handmade Decor', 'Tableware'],
  tagStyle: 'lowercase descriptive keywords — material, occasion and craft led',
  priceRange: 'mid-range ₹350–₹2000, a few premium handcrafted pieces above',
  targetAudience: 'Design-conscious urban Indian shoppers who value handmade, natural materials.',
  commonVendors: ['Indie Looms', 'Clayware Co', 'Print Atelier'],
  descriptionLength: 'medium (2-3 sentences)',
};

// ── Demo product groups ─────────────────────────────────────────────

function variant(label, imageId, extra = {}) {
  return { id: `demo-var-${label.toLowerCase()}`, label, images: [imageId], qty: '', price: '', comparePrice: '', generated: null, ...extra };
}

function group(id, name, data, images, variants = []) {
  return {
    id, name, images, variants,
    data,
    generated: null,
    generationStatus: 'idle',
    generationError: null,
    pushStatus: 'idle',
    pushError: null,
    shopifyProductId: null,
    shopifyProductUrl: null,
  };
}

function makeDemoGroups() {
  return [
    group(
      'demo-grp-kurti',
      'Hand-block Cotton Kurti',
      { price: '1290', comparePrice: '1890', qty: 12, vendor: 'Indie Looms', shortDesc: 'Hand-block printed cotton kurti, relaxed fit, breathable handloom fabric for summer', variantOptionName: 'Colour', demoType: 'kurti' },
      [],
      [
        variant('Indigo',     'demo-img-kurti-indigo'),
        variant('Terracotta', 'demo-img-kurti-terracotta'),
        variant('Sage',       'demo-img-kurti-sage'),
      ],
    ),
    group(
      'demo-grp-mug',
      'Speckled Stoneware Mug',
      { price: '540', comparePrice: '720', qty: 30, vendor: 'Clayware Co', shortDesc: 'Hand-thrown speckled stoneware mug, 350ml, microwave & dishwasher safe', variantOptionName: 'Colour', demoType: 'mug' },
      ['demo-img-mug-front', 'demo-img-mug-angle'],
      [],
    ),
    group(
      'demo-grp-poster',
      'Botanical Giclée Print',
      { price: '390', comparePrice: '', qty: 50, vendor: 'Print Atelier', shortDesc: 'Botanical line study, archival giclée print on heavyweight matte paper', variantOptionName: 'Colour', demoType: 'poster' },
      ['demo-img-poster'],
      [],
    ),
  ];
}

// ── The full seed merged into the store on entry / reseed ───────────

export function buildSandboxState() {
  return {
    shopify: { ...SANDBOX_SHOPIFY },
    aiKeys: { claude: '', gemini: '', groq: '' },
    storeInfo: { ...SANDBOX_STORE_INFO },
    collections: SANDBOX_COLLECTIONS.map(c => ({ ...c })),
    selectedCollections: ['gid://shopify/Collection/9002', 'gid://shopify/Collection/9004'],
    publications: SANDBOX_PUBLICATIONS.map(p => ({ ...p })),
    storeContext: { ...SANDBOX_STORE_CONTEXT },
    imagePool: makeDemoImages(),
    productGroups: makeDemoGroups(),
    batches: [],
  };
}

// ── Simulated AI generation ─────────────────────────────────────────

const CURATED = {
  kurti: {
    title: 'Hand-Block Cotton Kurti',
    handle: 'hand-block-cotton-kurti',
    description_html: '<p>A relaxed-fit kurti in breathable handloom cotton, finished with traditional hand-block prints. Lightweight and easy to layer — made for long, warm days and effortless everyday wear.</p>',
    vendor: 'Indie Looms',
    product_type: 'Kurti',
    tags: ['cotton', 'hand-block', 'kurti', 'ethnic wear', 'summer', 'handloom', 'relaxed fit', 'indo-western', 'printed', 'breathable'],
    seo_title: 'Hand-Block Cotton Kurti — Breathable Handloom Ethnic Wear',
    seo_description: 'Relaxed-fit hand-block printed cotton kurti in indigo, terracotta & sage. Breathable handloom fabric for everyday ethnic style.',
    google_shopping: { product_category: 'Apparel & Accessories > Clothing > Shirts & Tops', gender: 'Female', age_group: 'Adult', condition: 'new', custom_label_0: 'summer', custom_label_1: 'casual', custom_label_2: 'ethnic' },
    color: 'Indigo', material: 'Cotton',
  },
  mug: {
    title: 'Speckled Stoneware Coffee Mug',
    handle: 'speckled-stoneware-coffee-mug',
    description_html: '<p>A hand-thrown stoneware mug with a tactile speckled glaze and a comfortable curved handle. Holds 350ml and is microwave and dishwasher safe — a quiet upgrade to the morning ritual.</p>',
    vendor: 'Clayware Co',
    product_type: 'Mug',
    tags: ['stoneware', 'ceramic', 'mug', 'handmade', 'coffee', 'speckled', 'kitchen', '350ml', 'glazed', 'gift'],
    seo_title: 'Speckled Stoneware Coffee Mug — Hand-Thrown Ceramic 350ml',
    seo_description: 'Hand-thrown speckled stoneware mug, 350ml, microwave & dishwasher safe. Tactile glaze and curved handle for everyday coffee.',
    google_shopping: { product_category: 'Home & Garden > Kitchen & Dining > Tableware > Drinkware > Mugs', gender: 'Unisex', age_group: 'Adult', condition: 'new', custom_label_0: 'all-season', custom_label_1: 'everyday', custom_label_2: 'handmade' },
    color: 'Oatmeal', material: 'Stoneware',
  },
  poster: {
    title: 'Botanical Giclée Art Print',
    handle: 'botanical-giclee-art-print',
    description_html: '<p>A botanical line study printed with archival giclée inks on heavyweight matte paper. Soft, gallery-grade detail that frames beautifully — ready to anchor a gallery wall or stand quietly on its own.</p>',
    vendor: 'Print Atelier',
    product_type: 'Art Print',
    tags: ['art print', 'botanical', 'giclée', 'wall art', 'home decor', 'matte', 'archival', 'minimal', 'poster', 'gift'],
    seo_title: 'Botanical Giclée Art Print — Archival Matte Wall Art',
    seo_description: 'Botanical giclée art print on archival matte paper. Gallery-grade detail, ready to frame — minimal wall art for any room.',
    google_shopping: { product_category: 'Home & Garden > Decor > Artwork > Posters, Prints & Visual Artwork', gender: 'Unisex', age_group: 'Adult', condition: 'new', custom_label_0: 'all-season', custom_label_1: 'decor', custom_label_2: 'minimal' },
    color: 'Sage', material: 'Paper',
  },
};

function slugify(s) {
  return (s || 'demo-product').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function genericGenerated(group) {
  const name = group.name || 'Curated Product';
  const vendor = group.data?.vendor || 'Demo Studio';
  const hint = group.data?.shortDesc;
  return {
    title: name,
    handle: slugify(name),
    description_html: `<p>${hint || 'A considered everyday piece, photographed and ready for your store. This is sample listing copy generated in Vitrine sandbox mode.'}</p>`,
    vendor,
    product_type: 'General',
    tags: ['sample', 'demo', 'new arrival', 'curated', 'editorial', 'handmade'],
    seo_title: `${name} — Demo Listing`,
    seo_description: 'Sample SEO description generated in Vitrine sandbox mode. Connect a real AI key for live copy.',
    google_shopping: { product_category: 'Apparel & Accessories', gender: 'Unisex', age_group: 'Adult', condition: 'new', custom_label_0: 'all-season', custom_label_1: 'demo' },
    color: '', material: '',
  };
}

export async function demoGenerateProduct(group, _imagePool) {
  await sandboxDelay(650 + Math.random() * 700);
  const curated = group.data?.demoType && CURATED[group.data.demoType];
  const base = curated ? JSON.parse(JSON.stringify(curated)) : genericGenerated(group);
  base._provider = 'sandbox';
  return base;
}

const VARIANT_COLORS = {
  indigo:     { color: 'Indigo',      pattern: 'hand-block', material: 'Cotton', suggested_label: 'Indigo Block' },
  terracotta: { color: 'Terracotta',  pattern: 'hand-block', material: 'Cotton', suggested_label: 'Terracotta Block' },
  sage:       { color: 'Sage Green',  pattern: 'hand-block', material: 'Cotton', suggested_label: 'Sage Block' },
};

export async function demoGenerateVariant(variant) {
  await sandboxDelay(350 + Math.random() * 400);
  const key = (variant.label || '').toLowerCase().split(/\s+/)[0];
  const base = VARIANT_COLORS[key] || {
    color: variant.label || 'Natural',
    pattern: 'solid',
    material: 'Mixed',
    suggested_label: variant.label || 'Variant',
  };
  return { ...base, _provider: 'sandbox' };
}

// ── Simulated Shopify push ──────────────────────────────────────────

let demoProductSeq = 7100;

export function makeDemoProductId() {
  demoProductSeq += 1;
  return `gid://shopify/Product/${demoProductSeq}`;
}
