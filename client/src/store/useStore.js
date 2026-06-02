import { create } from 'zustand';
import { buildSandboxState } from '../lib/sandbox.js';

const STORAGE_KEY = 'vitrine_v3_state';

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const s = JSON.parse(raw);
    // Strip image file objects and blob URLs (they don't survive reload)
    return {
      shopify: s.shopify,
      aiKeys: s.aiKeys,
      storeInfo: s.storeInfo,
      selectedCollections: s.selectedCollections,
      sandbox: s.sandbox,
    };
  } catch {
    return {};
  }
}

function persist(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      shopify: state.shopify,
      aiKeys: state.aiKeys,
      storeInfo: state.storeInfo,
      selectedCollections: state.selectedCollections,
      sandbox: state.sandbox,
    }));
  } catch {}
}

const initial = loadPersisted();
// In sandbox mode the demo catalog isn't persisted (data-URIs/groups are bulky),
// so re-seed it on reload to keep the experience intact.
const sandboxSeed = initial.sandbox ? buildSandboxState() : null;

const useStore = create((set, get) => ({
  // ── Sandbox / demo mode ──────────────────────────────────
  sandbox: !!initial.sandbox,

  // ── Credentials ──────────────────────────────────────────
  shopify: (sandboxSeed && sandboxSeed.shopify) || initial.shopify || { store: '', token: '' },
  aiKeys: (sandboxSeed && sandboxSeed.aiKeys) || initial.aiKeys || { claude: '', gemini: '', groq: '' },

  setShopify: (shopify) => {
    set({ shopify });
    persist({ ...get(), shopify });
  },
  setAiKeys: (aiKeys) => {
    set({ aiKeys });
    persist({ ...get(), aiKeys });
  },

  // ── Store intelligence ───────────────────────────────────
  storeInfo: (sandboxSeed && sandboxSeed.storeInfo) || initial.storeInfo || null,  // { name, currency }
  collections: (sandboxSeed && sandboxSeed.collections) || [],
  selectedCollections: (sandboxSeed && sandboxSeed.selectedCollections) || initial.selectedCollections || [],
  publications: (sandboxSeed && sandboxSeed.publications) || [],
  batches: [],  // committed push batches: [{ id, name, timestamp, imagePool, groups }]
  storeContext: (sandboxSeed && sandboxSeed.storeContext) || null,  // { brandVoice, categories, tagStyle, priceRange, ... }

  setStoreInfo: (storeInfo) => {
    set({ storeInfo });
    persist({ ...get(), storeInfo });
  },
  setCollections: (collections) => set({ collections }),
  setPublications: (publications) => set({ publications }),
  markCollectionManual: (collectionId) => set(s => ({
    collections: s.collections.map(c => c.id === collectionId ? { ...c, isSmart: false } : c),
  })),
  setSelectedCollections: (ids) => {
    set({ selectedCollections: ids });
    persist({ ...get(), selectedCollections: ids });
  },
  setStoreContext: (ctx) => set({ storeContext: ctx }),

  // ── Images ───────────────────────────────────────────────
  // imagePool: all uploaded images { id, file, url, b64, mime }
  imagePool: (sandboxSeed && sandboxSeed.imagePool) || [],

  addImages: (newImages) => set(s => ({ imagePool: [...s.imagePool, ...newImages] })),
  removeImage: (id) => set(s => {
    const imagePool = s.imagePool.filter(img => img.id !== id);
    // Also remove from product groups
    const productGroups = s.productGroups.map(g => ({
      ...g,
      images: g.images.filter(i => i !== id),
      variants: g.variants.map(v => ({
        ...v,
        images: v.images.filter(i => i !== id),
      })),
    }));
    return { imagePool, productGroups };
  }),

  // ── Product groups ───────────────────────────────────────
  // Each group: { id, name, images: [imgId], variants: [{ id, label, images: [imgId] }] }
  productGroups: (sandboxSeed && sandboxSeed.productGroups) || [],

  addProductGroup: () => set(s => {
    const id = `grp-${Date.now()}`;
    return {
      productGroups: [...s.productGroups, {
        id,
        name: `Product ${s.productGroups.length + 1}`,
        images: [],
        variants: [],
        data: { price: '', comparePrice: '', qty: 10, vendor: '', shortDesc: '', variantOptionName: 'Color' },
        generated: null,
        generationStatus: 'idle',  // idle | generating | done | error
        generationError: null,
        pushStatus: 'idle',        // idle | pushing | done | error
        pushError: null,
        shopifyProductId: null,
        shopifyProductUrl: null,
      }],
    };
  }),

  removeProductGroup: (groupId) => set(s => ({
    productGroups: s.productGroups.filter(g => g.id !== groupId),
  })),

  renameProductGroup: (groupId, name) => set(s => ({
    productGroups: s.productGroups.map(g => g.id === groupId ? { ...g, name } : g),
  })),

  // Move image into a product group (or a variant within a group)
  // Pass variantId=null to assign to the group's main images
  assignImageToGroup: (imageId, groupId, variantId) => set(s => {
    const productGroups = s.productGroups.map(g => {
      // Remove image from this group/variants first (deduplicate)
      let updated = {
        ...g,
        images: g.images.filter(i => i !== imageId),
        variants: g.variants.map(v => ({ ...v, images: v.images.filter(i => i !== imageId) })),
      };
      if (g.id === groupId) {
        if (variantId) {
          updated.variants = updated.variants.map(v =>
            v.id === variantId ? { ...v, images: [...v.images, imageId] } : v
          );
        } else {
          updated.images = [...updated.images, imageId];
        }
      }
      return updated;
    });
    return { productGroups };
  }),

  moveImageInGroup: (imageId, groupId, fromVariantId, toVariantId) => set(s => {
    const productGroups = s.productGroups.map(g => {
      if (g.id !== groupId) return g;
      // Remove from source
      let images = fromVariantId ? g.images : g.images.filter(i => i !== imageId);
      let variants = g.variants.map(v => {
        if (v.id === fromVariantId) return { ...v, images: v.images.filter(i => i !== imageId) };
        return v;
      });
      // Add to target
      if (toVariantId) {
        variants = variants.map(v =>
          v.id === toVariantId ? { ...v, images: [...v.images, imageId] } : v
        );
      } else {
        images = [...images, imageId];
      }
      return { ...g, images, variants };
    });
    return { productGroups };
  }),

  reorderGroupImages: (groupId, newOrder) => set(s => ({
    productGroups: s.productGroups.map(g =>
      g.id === groupId ? { ...g, images: newOrder } : g
    ),
  })),

  addVariantToGroup: (groupId) => set(s => ({
    productGroups: s.productGroups.map(g => {
      if (g.id !== groupId) return g;
      const id = `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return { ...g, variants: [...g.variants, { id, label: '', images: [], qty: '', price: '', comparePrice: '', generated: null }] };
    }),
  })),

  removeVariantFromGroup: (groupId, variantId) => set(s => ({
    productGroups: s.productGroups.map(g => {
      if (g.id !== groupId) return g;
      const removed = g.variants.find(v => v.id === variantId);
      // Return variant images to group main images
      const freed = removed ? removed.images : [];
      return {
        ...g,
        images: [...g.images, ...freed],
        variants: g.variants.filter(v => v.id !== variantId),
      };
    }),
  })),

  setVariantLabel: (groupId, variantId, label) => set(s => ({
    productGroups: s.productGroups.map(g => {
      if (g.id !== groupId) return g;
      return { ...g, variants: g.variants.map(v => v.id === variantId ? { ...v, label } : v) };
    }),
  })),

  setVariantQty: (groupId, variantId, qty) => set(s => ({
    productGroups: s.productGroups.map(g => {
      if (g.id !== groupId) return g;
      return { ...g, variants: g.variants.map(v => v.id === variantId ? { ...v, qty } : v) };
    }),
  })),

  setVariantPrice: (groupId, variantId, price, comparePrice) => set(s => ({
    productGroups: s.productGroups.map(g => {
      if (g.id !== groupId) return g;
      return { ...g, variants: g.variants.map(v => v.id === variantId ? { ...v, price, comparePrice } : v) };
    }),
  })),

  setVariantGenerated: (groupId, variantId, generated) => set(s => ({
    productGroups: s.productGroups.map(g => {
      if (g.id !== groupId) return g;
      return { ...g, variants: g.variants.map(v => v.id === variantId ? { ...v, generated } : v) };
    }),
  })),

  // ── Step 4: data per group ───────────────────────────────
  updateGroupData: (groupId, data) => set(s => ({
    productGroups: s.productGroups.map(g =>
      g.id === groupId ? { ...g, data: { ...g.data, ...data } } : g
    ),
  })),

  // ── Step 3: CDN URLs per image ───────────────────────────
  updateImageData: (imageId, { url, b64, file, mime }) => set(s => ({
    imagePool: s.imagePool.map(img => img.id === imageId ? { ...img, url, b64, file, mime, cdnUrl: null, uploadStatus: 'pending' } : img),
  })),

  setImageCdnUrl: (imageId, cdnUrl) => set(s => ({
    imagePool: s.imagePool.map(img => img.id === imageId ? { ...img, cdnUrl } : img),
  })),
  setImageUploadStatus: (imageId, uploadStatus) => set(s => ({
    imagePool: s.imagePool.map(img => img.id === imageId ? { ...img, uploadStatus } : img),
  })),

  // ── Step 5: generated data per group ────────────────────
  setGroupGenerated: (groupId, generated) => set(s => ({
    productGroups: s.productGroups.map(g =>
      g.id === groupId ? { ...g, generated, generationStatus: 'done', generationError: null } : g
    ),
  })),
  setGroupGenerationStatus: (groupId, status, error = null) => set(s => ({
    productGroups: s.productGroups.map(g =>
      g.id === groupId ? { ...g, generationStatus: status, generationError: error } : g
    ),
  })),
  updateGeneratedField: (groupId, field, value) => set(s => ({
    productGroups: s.productGroups.map(g =>
      g.id === groupId ? { ...g, generated: { ...g.generated, [field]: value } } : g
    ),
  })),

  // ── Step 6: push status per group ───────────────────────
  setGroupPushStatus: (groupId, status, extra = {}) => set(s => ({
    productGroups: s.productGroups.map(g =>
      g.id === groupId ? { ...g, pushStatus: status, ...extra } : g
    ),
  })),

  // ── Batch queue ──────────────────────────────────────────
  commitBatch: () => {
    const s = get();
    const batch = {
      id: `batch-${Date.now()}`,
      name: `Batch ${s.batches.length + 1}`,
      timestamp: Date.now(),
      imagePool: s.imagePool,
      groups: s.productGroups,
    };
    set({
      batches: [...s.batches, batch],
      imagePool: [],
      productGroups: [],
      currentStep: 2,
    });
  },

  setBatchGroupPushStatus: (batchId, groupId, status, extra = {}) => set(s => ({
    batches: s.batches.map(b => b.id !== batchId ? b : {
      ...b,
      groups: b.groups.map(g => g.id !== groupId ? g : { ...g, pushStatus: status, ...extra }),
    }),
  })),

  // ── Navigation ───────────────────────────────────────────
  currentStep: 1,
  setCurrentStep: (n) => set({ currentStep: n }),

  // ── Sandbox controls ─────────────────────────────────────
  enterSandbox: () => {
    const seed = buildSandboxState();
    // Stay on step 1 so the user sees the connected sandbox state and proceeds themselves
    set({ sandbox: true, ...seed, currentStep: 1 });
    persist({ ...get(), sandbox: true, ...seed });
  },
  exitSandbox: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({
      sandbox: false,
      shopify: { store: '', token: '' },
      aiKeys: { claude: '', gemini: '', groq: '' },
      storeInfo: null, collections: [], selectedCollections: [], publications: [],
      storeContext: null, imagePool: [], productGroups: [], batches: [], currentStep: 1,
    });
  },

  // ── Reset ────────────────────────────────────────────────
  reset: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({
      sandbox: false,
      storeInfo: null, collections: [], selectedCollections: [],
      storeContext: null, imagePool: [], productGroups: [], batches: [], currentStep: 1,
    });
  },
}));

export default useStore;
