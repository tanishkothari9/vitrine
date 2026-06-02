const BASE = '/proxy/shopify';

export async function shopifyGQL(store, token, query, variables = {}) {
  const res = await fetch(`${BASE}?store=${encodeURIComponent(store)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json;
}

// ── Store info + collections ────────────────────────────────────────

export async function fetchStoreInfo(store, token) {
  const data = await shopifyGQL(store, token, `{
    shop { name currencyCode primaryDomain { url } }
  }`);
  return data.data.shop;
}

export async function fetchCollections(store, token) {
  const data = await shopifyGQL(store, token, `{
    collections(first: 100, sortKey: TITLE) {
      edges {
        node {
          id
          title
          productsCount { count }
          ruleSet { appliedDisjunctively }
        }
      }
    }
  }`);
  return data.data.collections.edges.map(e => ({
    id: e.node.id,
    title: e.node.title,
    count: e.node.productsCount?.count ?? 0,
    isSmart: !!e.node.ruleSet,
  }));
}

export async function convertCollectionToManual(store, token, collectionId) {
  const data = await shopifyGQL(store, token, `
    mutation collectionUpdate($input: CollectionInput!) {
      collectionUpdate(input: $input) {
        collection { id }
        userErrors { field message }
      }
    }
  `, { input: { id: collectionId, ruleSet: null } });
  const result = data.data.collectionUpdate;
  if (result.userErrors?.length) throw new Error(result.userErrors[0].message);
  return result.collection;
}

export async function fetchPublications(store, token) {
  const data = await shopifyGQL(store, token, `{
    publications(first: 20) { edges { node { id name } } }
  }`);
  return data.data.publications.edges.map(e => e.node);
}

export async function publishToAllChannels(store, token, productId, publicationIds) {
  if (!publicationIds.length) return;
  const input = publicationIds.map(id => ({ publicationId: id }));
  await shopifyGQL(store, token, `
    mutation publishablePublish($id: ID!, $input: [PublicationInput!]!) {
      publishablePublish(id: $id, input: $input) {
        userErrors { field message }
      }
    }
  `, { id: productId, input });
}

export async function fetchSampleProducts(store, token) {
  const data = await shopifyGQL(store, token, `{
    products(first: 20, sortKey: UPDATED_AT, reverse: true) {
      edges {
        node {
          title
          description
          vendor
          productType
          tags
          priceRangeV2 { minVariantPrice { amount currencyCode } }
        }
      }
    }
  }`);
  return data.data.products.edges.map(e => e.node);
}

// ── CDN image upload ────────────────────────────────────────────────

export async function stagedUploadsCreate(store, token, files) {
  const input = files.map(f => ({
    filename: f.name,
    mimeType: f.type || 'image/jpeg',
    resource: 'FILE',
    fileSize: String(f.size),
    httpMethod: 'POST',
  }));

  const data = await shopifyGQL(store, token, `
    mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
      stagedUploadsCreate(input: $input) {
        stagedTargets {
          url
          resourceUrl
          parameters { name value }
        }
        userErrors { field message }
      }
    }
  `, { input });

  const result = data.data.stagedUploadsCreate;
  if (result.userErrors?.length) throw new Error(result.userErrors[0].message);
  return result.stagedTargets;
}

export async function uploadFileToGCS(file, target) {
  const fd = new FormData();
  target.parameters.forEach(p => fd.append(p.name, p.value));
  fd.append('file', file);

  const res = await fetch(target.url, { method: 'POST', body: fd });
  if (res.status !== 200 && res.status !== 201 && res.status !== 204) {
    throw new Error(`GCS upload failed: HTTP ${res.status}`);
  }
  return target.resourceUrl;
}

export async function registerFileInShopify(store, token, resourceUrl) {
  const data = await shopifyGQL(store, token, `
    mutation fileCreate($files: [FileCreateInput!]!) {
      fileCreate(files: $files) {
        files {
          id
          fileStatus
          ... on MediaImage { image { url } }
          ... on GenericFile { url }
        }
        userErrors { field message }
      }
    }
  `, { files: [{ originalSource: resourceUrl, contentType: 'IMAGE' }] });

  const result = data.data.fileCreate;
  if (result.userErrors?.length) throw new Error(result.userErrors[0].message);
  const file = result.files[0];
  if (!file) throw new Error('No file returned from Shopify');

  // Poll until READY
  for (let i = 0; i < 12; i++) {
    await delay(1500);
    const poll = await shopifyGQL(store, token, `
      query getFile($id: ID!) {
        node(id: $id) {
          ... on MediaImage { id fileStatus image { url } }
          ... on GenericFile { id fileStatus url }
        }
      }
    `, { id: file.id });
    const node = poll.data?.node;
    if (node?.fileStatus === 'READY') {
      return node?.image?.url || node?.url || resourceUrl;
    }
    if (node?.fileStatus === 'FAILED') throw new Error('Shopify file processing failed');
  }
  return resourceUrl; // fallback if polling times out
}

// ── Product creation (productSet — 2024-04+) ────────────────────────
// mediaList: [{ cdnUrl: string, variantLabel: string|null }]
export async function createProduct(store, token, productSetInput, mediaList) {
  // 1. Create product — get back variant IDs + inventory item IDs
  const data = await shopifyGQL(store, token, `
    mutation productSet($synchronous: Boolean!, $input: ProductSetInput!) {
      productSet(synchronous: $synchronous, input: $input) {
        product {
          id title handle status onlineStoreUrl
          variants(first: 100) {
            edges {
              node {
                id
                selectedOptions { name value }
                inventoryItem { id }
              }
            }
          }
        }
        userErrors { code field message }
      }
    }
  `, { synchronous: true, input: productSetInput });

  const result = data.data.productSet;
  if (result.userErrors?.length) throw new Error(result.userErrors[0].message);
  const product = result.product;

  if (!mediaList.length) return product;

  // 2. Attach all media; preserve order so we can map indices to variants
  let createdMedia = [];
  try {
    const mediaInput = mediaList.map((m, i) => ({
      originalSource: m.cdnUrl,
      alt: `${productSetInput.title} ${i + 1}`,
      mediaContentType: 'IMAGE',
    }));
    const mediaData = await shopifyGQL(store, token, `
      mutation productCreateMedia($productId: ID!, $media: [CreateMediaInput!]!) {
        productCreateMedia(productId: $productId, media: $media) {
          media { id }
          mediaUserErrors { code field message }
        }
      }
    `, { productId: product.id, media: mediaInput });
    createdMedia = mediaData.data.productCreateMedia?.media || [];
  } catch (e) {
    console.warn('Media attach failed (product still created):', e.message);
    return product;
  }

  // 3. Link each variant's first image to that variant via mediaId
  const colorOptionName = productSetInput.productOptions?.[0]?.name;
  if (colorOptionName && createdMedia.length) {
    const variantIdByLabel = {};
    product.variants.edges.forEach(({ node }) => {
      const opt = node.selectedOptions.find(o => o.name === colorOptionName);
      if (opt) variantIdByLabel[opt.value] = node.id;
    });

    const variantUpdates = [];
    const assignedLabels = new Set();
    mediaList.forEach((m, idx) => {
      if (!m.variantLabel || assignedLabels.has(m.variantLabel)) return;
      const variantId = variantIdByLabel[m.variantLabel];
      const mediaId = createdMedia[idx]?.id;
      if (variantId && mediaId) {
        variantUpdates.push({ id: variantId, mediaId });
        assignedLabels.add(m.variantLabel);
      }
    });

    if (variantUpdates.length) {
      try {
        await shopifyGQL(store, token, `
          mutation productVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
            productVariantsBulkUpdate(productId: $productId, variants: $variants) {
              userErrors { field message }
            }
          }
        `, { productId: product.id, variants: variantUpdates });
      } catch (e) {
        console.warn('Variant image link failed:', e.message);
      }
    }
  }

  return product;
}

export async function adjustInventoryBulk(store, token, locationId, changes) {
  // changes: [{ inventoryItemId, delta }]
  if (!changes.length || !locationId) return;
  await shopifyGQL(store, token, `
    mutation inventoryAdjustQuantities($input: InventoryAdjustQuantitiesInput!) {
      inventoryAdjustQuantities(input: $input) {
        userErrors { code field message }
      }
    }
  `, {
    input: {
      reason: 'correction',
      name: 'available',
      changes: changes.map(c => ({ delta: c.delta, inventoryItemId: c.inventoryItemId, locationId })),
    },
  });
}

export async function updateDefaultVariantPrice(store, token, productId, price, compareAtPrice) {
  const d = await shopifyGQL(store, token, `
    query getProduct($id: ID!) {
      product(id: $id) { variants(first: 1) { edges { node { id } } } }
    }
  `, { id: productId });

  const variantId = d.data?.product?.variants?.edges?.[0]?.node?.id;
  if (!variantId) return;

  await shopifyGQL(store, token, `
    mutation productVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
      productVariantsBulkUpdate(productId: $productId, variants: $variants) {
        userErrors { field message }
      }
    }
  `, {
    productId,
    variants: [{
      id: variantId,
      price: String(price),
      compareAtPrice: compareAtPrice ? String(compareAtPrice) : null,
      inventoryItem: { tracked: true },
    }],
  });
}

export async function addProductToCollections(store, token, productId, collectionIds) {
  for (const collectionId of collectionIds) {
    await shopifyGQL(store, token, `
      mutation collectionAddProducts($id: ID!, $productIds: [ID!]!) {
        collectionAddProducts(id: $id, productIds: $productIds) {
          userErrors { field message }
        }
      }
    `, { id: collectionId, productIds: [productId] });
  }
}

export async function setInventory(store, token, variantId, locationId, qty) {
  // Get inventory item id from variant
  const varData = await shopifyGQL(store, token, `
    query getVariant($id: ID!) {
      productVariant(id: $id) { inventoryItem { id } }
    }
  `, { id: variantId });

  const inventoryItemId = varData.data?.productVariant?.inventoryItem?.id;
  if (!inventoryItemId) return;

  await shopifyGQL(store, token, `
    mutation inventoryAdjustQuantities($input: InventoryAdjustQuantitiesInput!) {
      inventoryAdjustQuantities(input: $input) {
        userErrors { code field message }
      }
    }
  `, {
    input: {
      reason: 'correction',
      name: 'available',
      changes: [{ delta: qty, inventoryItemId, locationId }],
    },
  });
}

export async function fetchDefaultLocation(store, token) {
  const data = await shopifyGQL(store, token, `{
    locations(first: 1) { edges { node { id name } } }
  }`);
  return data.data.locations.edges[0]?.node;
}

// ── Helpers ─────────────────────────────────────────────────────────

function delay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

export function extractNumericId(gid) {
  return gid?.split('/').pop();
}

export function shopifyAdminUrl(store, productId) {
  const numericId = extractNumericId(productId);
  return `https://${store}/admin/products/${numericId}`;
}
