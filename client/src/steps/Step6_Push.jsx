import React, { useState } from 'react';
import { ExternalLink, CheckCircle, XCircle, Loader, Rocket, RotateCcw, Package, ChevronDown, ChevronUp } from 'lucide-react';
import useStore from '../store/useStore.js';
import {
  createProduct,
  updateDefaultVariantPrice,
  addProductToCollections,
  fetchDefaultLocation,
  publishToAllChannels,
  adjustInventoryBulk,
  shopifyAdminUrl,
} from '../lib/shopify.js';
import { sandboxDelay, makeDemoProductId } from '../lib/sandbox.js';

// ── Build ProductSetInput from generated + group data ────────────────

function buildProductInput(group, generated) {
  const { data, variants } = group;

  const colorName   = data.variantOptionName || 'Color';
  const colorValues = variants.filter(v => v.label).map(v => v.label);

  // Only create variants for options the user manually defined — never from AI suggestions
  const productOptions = [];
  if (colorValues.length > 0) {
    productOptions.push({ name: colorName, values: colorValues.map(v => ({ name: v })) });
  }

  let variantRows = null;

  if (productOptions.length > 0) {
    variantRows = colorValues.map(color => {
      const variantDef     = variants.find(v => v.label === color);
      const effectivePrice   = variantDef?.price       || data.price;
      const effectiveCompare = variantDef?.comparePrice || data.comparePrice;
      const skuParts = [generated.handle?.substring(0, 6).toUpperCase() || 'PROD', color.substring(0, 3).toUpperCase()];

      return {
        price:           String(effectivePrice),
        compareAtPrice:  effectiveCompare ? String(effectiveCompare) : undefined,
        sku:             skuParts.join('-'),
        taxable:         true,
        inventoryPolicy: 'DENY',
        inventoryItem:   { tracked: true },
        optionValues:    [{ optionName: colorName, name: color }],
      };
    });
  }

  const gs = generated.google_shopping || {};
  const metafields = [
    { namespace: 'google', key: 'product_category', value: gs.product_category  },
    { namespace: 'google', key: 'gender',           value: gs.gender            },
    { namespace: 'google', key: 'age_group',        value: gs.age_group         },
    { namespace: 'google', key: 'condition',        value: 'new'                },
    { namespace: 'google', key: 'custom_label_0',   value: gs.custom_label_0    },
    { namespace: 'google', key: 'custom_label_1',   value: gs.custom_label_1    },
    { namespace: 'google', key: 'custom_label_2',   value: gs.custom_label_2    },
    generated.color    ? { namespace: 'custom', key: 'color',    value: generated.color    } : null,
    generated.material ? { namespace: 'custom', key: 'material', value: generated.material } : null,
  ]
    .filter(m => m && m.value)
    .map(m => ({ ...m, type: 'single_line_text_field' }));

  const input = {
    title:           generated.title,
    handle:          generated.handle,
    descriptionHtml: generated.description_html,
    vendor:          data.vendor || generated.vendor || '',
    productType:     generated.product_type || '',
    tags:            generated.tags || [],
    status:          'ACTIVE',
    seo: {
      title:       generated.seo_title       || '',
      description: generated.seo_description || '',
    },
    metafields,
    ...(productOptions.length > 0 ? { productOptions } : {}),
    ...(variantRows         ? { variants: variantRows } : {}),
  };

  return {
    input,
    defaultVariantPrice:          productOptions.length === 0 ? String(data.price) : null,
    defaultVariantCompareAtPrice: productOptions.length === 0 && data.comparePrice ? String(data.comparePrice) : null,
  };
}

// ── Core push logic (shared between current and batch) ───────────────

async function pushGroups({ groups, imagePool, shopify, selectedCollections, publications, onStatus, sandbox }) {
  const generatedGroups = groups.filter(g => g.generationStatus === 'done' && g.generated);

  // ── Sandbox: simulate the publish without touching Shopify ──
  if (sandbox) {
    for (const group of generatedGroups) {
      if (group.pushStatus === 'done') continue;
      onStatus(group.id, 'pushing');
      await sandboxDelay(560 + Math.random() * 650);
      onStatus(group.id, 'done', {
        shopifyProductId: makeDemoProductId(),
        shopifyProductUrl: `https://${shopify.store}/products/${group.generated.handle || 'demo-product'}`,
        pushError: null,
      });
    }
    return;
  }

  let locationId;
  try {
    const loc = await fetchDefaultLocation(shopify.store, shopify.token);
    locationId = loc?.id;
  } catch (e) {
    console.warn('Could not fetch location:', e.message);
  }

  const pending = generatedGroups.filter(g => g.pushStatus !== 'done');

  const pushOne = async (group) => {
    onStatus(group.id, 'pushing');

    try {
      const { input: productSetInput, defaultVariantPrice, defaultVariantCompareAtPrice } =
        buildProductInput(group, group.generated);

      const mediaList = [];
      for (const imgId of group.images) {
        const img = imagePool.find(i => i.id === imgId);
        if (img?.cdnUrl) mediaList.push({ cdnUrl: img.cdnUrl, variantLabel: null });
      }
      for (const variant of group.variants) {
        for (const imgId of variant.images) {
          const img = imagePool.find(i => i.id === imgId);
          if (img?.cdnUrl) mediaList.push({ cdnUrl: img.cdnUrl, variantLabel: variant.label });
        }
      }

      const product = await createProduct(shopify.store, shopify.token, productSetInput, mediaList);

      // Set inventory — one Shopify variant per user-defined variant (no AI size cross-product)
      try {
        const inventoryChanges = [];
        const colorOptionName = productSetInput.productOptions?.[0]?.name;

        if (group.variants.length > 0) {
          for (const { node: sv } of (product.variants?.edges || [])) {
            if (!sv.inventoryItem?.id) continue;
            const colorOpt = colorOptionName
              ? sv.selectedOptions.find(o => o.name === colorOptionName)
              : null;
            const vDef = colorOpt ? group.variants.find(v => v.label === colorOpt.value) : null;
            const qty = parseInt(vDef && vDef.qty !== '' && vDef.qty !== undefined
              ? vDef.qty
              : group.data?.qty ?? 10);
            if (!isNaN(qty)) inventoryChanges.push({ inventoryItemId: sv.inventoryItem.id, delta: qty });
          }
        } else {
          const sv = product.variants?.edges?.[0]?.node;
          if (sv?.inventoryItem?.id) {
            const qty = parseInt(group.data?.qty ?? 10);
            if (!isNaN(qty)) inventoryChanges.push({ inventoryItemId: sv.inventoryItem.id, delta: qty });
          }
        }

        if (inventoryChanges.length && locationId) {
          await adjustInventoryBulk(shopify.store, shopify.token, locationId, inventoryChanges);
        }
      } catch (e) {
        console.warn('Inventory set failed:', e.message);
      }

      if (defaultVariantPrice) {
        await updateDefaultVariantPrice(
          shopify.store, shopify.token, product.id,
          defaultVariantPrice, defaultVariantCompareAtPrice,
        );
      }

      if (publications.length > 0) {
        try {
          await publishToAllChannels(shopify.store, shopify.token, product.id, publications.map(p => p.id));
        } catch (e) {
          console.warn('Publish to channels failed (product still created):', e.message);
        }
      }

      if (selectedCollections.length > 0) {
        await addProductToCollections(shopify.store, shopify.token, product.id, selectedCollections);
      }

      onStatus(group.id, 'done', {
        shopifyProductId: product.id,
        shopifyProductUrl: product.onlineStoreUrl,
        pushError: null,
      });
    } catch (e) {
      onStatus(group.id, 'error', { pushError: e.message });
    }
  };

  // Push products with bounded concurrency (was strictly sequential) so large
  // batches aren't gated one-product-at-a-time. Capped low to respect Shopify rate limits.
  const CONCURRENCY = 3;
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, pending.length) }, async () => {
      while (cursor < pending.length) {
        await pushOne(pending[cursor++]);
      }
    })
  );
}

// ── PushRow ───────────────────────────────────────────────────────────

function PushRow({ group, imagePool, shopify }) {
  const sandbox = useStore(s => s.sandbox);
  const primaryImg = imagePool.find(i => i.id === group.images[0]) ||
    imagePool.find(i => group.variants.some(v => v.images[0] === i.id));

  const { pushStatus, pushError, shopifyProductUrl, shopifyProductId, generated } = group;

  const statusIcon = {
    idle:    <div style={{ width: 18, height: 18, borderRadius: '50%', border: '1px solid var(--border2)' }} />,
    pushing: <div className="spinner" />,
    done:    <CheckCircle size={18} color="var(--success)" />,
    error:   <XCircle size={18} color="var(--danger)" />,
  }[pushStatus];

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      padding: '10px 14px',
      background: 'var(--bg)',
      border: `1px solid ${pushStatus === 'done' ? 'rgba(63,111,74,0.4)' : pushStatus === 'error' ? 'rgba(168,50,50,0.4)' : 'var(--border)'}`,
      borderRadius: 8,
      transition: 'border-color 0.2s',
    }}>
      {primaryImg?.url ? (
        <img src={primaryImg.url} alt="" style={{ width: 40, height: 40, borderRadius: 5, objectFit: 'cover', flexShrink: 0 }} />
      ) : (
        <div style={{ width: 40, height: 40, borderRadius: 5, background: 'var(--bg3)', flexShrink: 0 }} />
      )}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="font-syne" style={{ fontWeight: 700, fontSize: 12 }}>
          {generated?.title || group.name}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 2, display: 'flex', gap: 8 }}>
          <span>₹{group.data?.price}</span>
          {generated?.product_type && <span>· {generated.product_type}</span>}
          {group.variants.length > 0 && <span>· {group.variants.length} variants</span>}
        </div>
        {pushStatus === 'error' && (
          <div style={{ fontSize: 10, color: 'var(--danger)', marginTop: 2 }}>⚠ {pushError}</div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {pushStatus === 'done' && shopifyProductId && (
          sandbox ? (
            <span className="badge badge-success" style={{ fontSize: 10 }}>✓ Simulated</span>
          ) : (
            <a
              href={shopifyAdminUrl(shopify.store, shopifyProductId)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost btn-sm"
              style={{ textDecoration: 'none', fontSize: 11 }}
            >
              View <ExternalLink size={10} />
            </a>
          )
        )}
        {statusIcon}
      </div>
    </div>
  );
}

// ── BatchSection ──────────────────────────────────────────────────────

function BatchSection({ batch, shopify, publications, selectedCollections }) {
  const { setBatchGroupPushStatus, sandbox } = useStore();
  const [running, setRunning] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const generatedGroups = batch.groups.filter(g => g.generationStatus === 'done' && g.generated);
  const doneCount  = batch.groups.filter(g => g.pushStatus === 'done').length;
  const errorCount = batch.groups.filter(g => g.pushStatus === 'error').length;
  const allPushed  = doneCount === generatedGroups.length && generatedGroups.length > 0;

  async function handlePush() {
    setRunning(true);
    await pushGroups({
      groups: generatedGroups,
      imagePool: batch.imagePool,
      shopify,
      selectedCollections,
      publications,
      sandbox,
      onStatus: (groupId, status, extra) => setBatchGroupPushStatus(batch.id, groupId, status, extra),
    });
    setRunning(false);
  }

  const timestamp = new Date(batch.timestamp).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });

  return (
    <div style={{
      border: `1px solid ${allPushed ? 'rgba(63,111,74,0.4)' : 'var(--border)'}`,
      borderRadius: 10,
      background: 'var(--bg2)',
      overflow: 'hidden',
    }}>
      {/* Batch header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        borderBottom: collapsed ? 'none' : '1px solid var(--border)',
        cursor: 'pointer',
      }} onClick={() => setCollapsed(c => !c)}>
        <Package size={16} color={allPushed ? 'var(--success)' : 'var(--accent)'} />
        <div style={{ flex: 1 }}>
          <div className="font-syne" style={{ fontWeight: 700, fontSize: 13 }}>
            {batch.name}
            {allPushed && <span style={{ color: 'var(--success)', marginLeft: 8, fontSize: 11 }}>✓ Done</span>}
          </div>
          <div style={{ fontSize: 10, color: 'var(--text3)' }}>
            {timestamp} · {generatedGroups.length} product{generatedGroups.length !== 1 ? 's' : ''}
            {doneCount > 0 && ` · ${doneCount} pushed`}
            {errorCount > 0 && <span style={{ color: 'var(--danger)' }}> · {errorCount} failed</span>}
          </div>
        </div>

        {!allPushed && !collapsed && (
          <button
            className="btn btn-accent btn-sm"
            onClick={e => { e.stopPropagation(); handlePush(); }}
            disabled={running || generatedGroups.length === 0}
            style={{ fontSize: 11 }}
          >
            {running ? (
              <><div className="spinner" style={{ width: 12, height: 12 }} /> Pushing…</>
            ) : (
              <><Rocket size={12} /> Push {generatedGroups.length - doneCount}</>
            )}
          </button>
        )}

        {collapsed ? <ChevronDown size={14} color="var(--text3)" /> : <ChevronUp size={14} color="var(--text3)" />}
      </div>

      {/* Progress bar */}
      {!collapsed && (running || doneCount > 0) && (
        <div style={{ padding: '6px 16px 0', background: 'var(--bg2)' }}>
          <div className="progress-wrap">
            <div
              className={`progress-bar ${allPushed ? 'success' : ''}`}
              style={{ width: `${(doneCount / generatedGroups.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Product rows */}
      {!collapsed && (
        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {batch.groups.map(group => (
            <PushRow key={group.id} group={group} imagePool={batch.imagePool} shopify={shopify} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main step ─────────────────────────────────────────────────────────

export default function Step6_Push() {
  const {
    productGroups, imagePool, shopify, selectedCollections, publications,
    batches, commitBatch, setGroupPushStatus, setCurrentStep, reset, sandbox,
  } = useStore();

  const [running, setRunning] = useState(false);
  const [globalError, setGlobalError] = useState('');

  const generatedGroups = productGroups.filter(g => g.generationStatus === 'done' && g.generated);
  const doneCount  = productGroups.filter(g => g.pushStatus === 'done').length;
  const errorCount = productGroups.filter(g => g.pushStatus === 'error').length;
  const allPushed  = generatedGroups.length > 0 && doneCount === generatedGroups.length;

  const hasBatches = batches.length > 0;
  const allBatchesDone = hasBatches && batches.every(b =>
    b.groups.filter(g => g.generationStatus === 'done' && g.generated)
      .every(g => g.pushStatus === 'done')
  );

  async function handlePush() {
    setRunning(true);
    setGlobalError('');
    await pushGroups({
      groups: generatedGroups,
      imagePool,
      shopify,
      selectedCollections,
      publications,
      sandbox,
      onStatus: (groupId, status, extra) => setGroupPushStatus(groupId, status, extra),
    });
    setRunning(false);
  }

  function handleSaveAsBatch() {
    commitBatch();
  }

  const hasCurrentProducts = generatedGroups.length > 0 || productGroups.length > 0;

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div className="s6-head" style={{
        padding: '20px 24px 16px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div>
          <div className="font-syne" style={{ fontWeight: 800, fontSize: 20, marginBottom: 4 }}>
            Publish to Shopify
          </div>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            {sandbox && <strong style={{ color: 'var(--accent)' }}>Sandbox — publishing is simulated. </strong>}
            Products are created as <strong style={{ color: 'var(--success)' }}>ACTIVE</strong> and published to all sales channels.
            {selectedCollections.length > 0 && ` Added to ${selectedCollections.length} collection${selectedCollections.length !== 1 ? 's' : ''}.`}
            {hasBatches && <span style={{ marginLeft: 8, color: 'var(--accent)' }}>{batches.length} batch{batches.length !== 1 ? 'es' : ''} queued</span>}
          </div>
        </div>

        {allPushed && allBatchesDone && (
          <button className="btn btn-ghost" onClick={reset} style={{ fontSize: 12 }}>
            <RotateCcw size={13} /> Start Over
          </button>
        )}
      </div>

      {/* Scrollable content */}
      <div className="s6-content" style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* ── Committed batches ── */}
        {hasBatches && (
          <div>
            <div style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', marginBottom: 8, letterSpacing: '0.05em' }}>
              QUEUED BATCHES
            </div>
            <div className="flex flex-col gap-3">
              {batches.map(batch => (
                <BatchSection
                  key={batch.id}
                  batch={batch}
                  shopify={shopify}
                  publications={publications}
                  selectedCollections={selectedCollections}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── Current products ── */}
        {hasCurrentProducts && (
          <div>
            {hasBatches && (
              <div style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', marginBottom: 8, letterSpacing: '0.05em' }}>
                CURRENT BATCH
              </div>
            )}

            {generatedGroups.length === 0 ? (
              <div className="empty-state">
                <Rocket size={32} color="var(--text3)" />
                <h3>No generated products</h3>
                <p>Go back to Step 5 and run AI generation first.</p>
                <button className="btn btn-ghost" onClick={() => setCurrentStep(5)}>← Go to Generation</button>
              </div>
            ) : (
              <div style={{
                border: '1px solid var(--border)',
                borderRadius: 10,
                background: 'var(--bg2)',
                overflow: 'hidden',
              }}>
                {/* Current batch header */}
                <div className="s6-current-head" style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--border)',
                }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>
                      {generatedGroups.length} product{generatedGroups.length !== 1 ? 's' : ''} ready
                      {doneCount > 0 && <span style={{ color: 'var(--success)', marginLeft: 8 }}>· {doneCount} pushed</span>}
                      {errorCount > 0 && <span style={{ color: 'var(--danger)', marginLeft: 8 }}>· {errorCount} failed</span>}
                    </div>
                  </div>

                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={handleSaveAsBatch}
                    disabled={running}
                    title="Save these products as a batch and start adding more products"
                    style={{ fontSize: 11 }}
                  >
                    <Package size={12} /> Save as Batch & Add More
                  </button>

                  {!allPushed && (
                    <button
                      className="btn btn-accent btn-sm"
                      onClick={handlePush}
                      disabled={running || generatedGroups.length === 0}
                      style={{ fontSize: 11 }}
                    >
                      {running ? (
                        <><div className="spinner" style={{ width: 12, height: 12 }} /> Pushing…</>
                      ) : (
                        <><Rocket size={12} /> Push {generatedGroups.length - doneCount} Products</>
                      )}
                    </button>
                  )}
                </div>

                {/* Progress bar */}
                {(running || doneCount > 0) && (
                  <div style={{ padding: '6px 16px 0' }}>
                    <div className="progress-wrap">
                      <div
                        className={`progress-bar ${allPushed ? 'success' : ''}`}
                        style={{ width: `${(doneCount / generatedGroups.length) * 100}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Success banner */}
                {allPushed && (
                  <div style={{ padding: '8px 16px', background: 'rgba(63,111,74,0.1)', borderBottom: '1px solid rgba(63,111,74,0.2)' }}>
                    <div style={{ fontSize: 12, color: 'var(--success)' }}>
                      All {doneCount} products published and live on all sales channels.
                    </div>
                  </div>
                )}

                {globalError && (
                  <div style={{ padding: '8px 16px' }}>
                    <div className="alert alert-error" style={{ fontSize: 12 }}>{globalError}</div>
                  </div>
                )}

                {/* Product rows */}
                <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {productGroups.map(group => (
                    <PushRow key={group.id} group={group} imagePool={imagePool} shopify={shopify} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Empty state — no batches and no current products */}
        {!hasBatches && !hasCurrentProducts && (
          <div className="empty-state">
            <Rocket size={32} color="var(--text3)" />
            <h3>No products yet</h3>
            <p>Go back and add products to push.</p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="step-footer" style={{
        padding: '16px 24px',
        borderTop: '1px solid var(--border)',
        background: 'var(--bg2)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div className="footer-note" style={{ fontSize: 12, color: 'var(--text2)' }}>
          {allPushed && allBatchesDone
            ? 'All products are live in your Shopify store'
            : `${generatedGroups.length} current · ${batches.length} queued batch${batches.length !== 1 ? 'es' : ''}`}
        </div>
        <button className="btn btn-ghost" onClick={() => setCurrentStep(5)}>← Back to Review</button>
      </div>
    </div>
  );
}
