import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import useStore from '../store/useStore.js';

function ProductCard({ group, imagePool }) {
  const { updateGroupData, setVariantLabel, setVariantQty, setVariantPrice } = useStore();
  const d = group.data || {};

  const primaryImg = imagePool.find(i => i.id === group.images[0]) ||
    imagePool.find(i => group.variants.some(v => v.images[0] === i.id));

  const hasVariants = group.variants.length > 0;

  return (
    <div className="card" style={{ overflow: 'visible' }}>
      <div className="card-header">
        <div className="flex items-center gap-3">
          {primaryImg?.url ? (
            <img src={primaryImg.url} alt="" style={{ width: 44, height: 44, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }} />
          ) : (
            <div style={{ width: 44, height: 44, borderRadius: 6, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <ImageIcon size={18} color="var(--text3)" />
            </div>
          )}
          <div>
            <div className="font-syne" style={{ fontWeight: 700, fontSize: 14 }}>{group.name}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)' }}>
              {group.images.length} image{group.images.length !== 1 ? 's' : ''}
              {hasVariants ? ` · ${group.variants.length} variant${group.variants.length !== 1 ? 's' : ''}` : ''}
            </div>
          </div>
        </div>
      </div>

      <div className="card-body flex flex-col gap-3">
        {/* Pricing row */}
        <div className="grid-2">
          <div className="field">
            <label>Price (₹) *</label>
            <input
              type="number"
              placeholder="599"
              min="0"
              value={d.price || ''}
              onChange={e => updateGroupData(group.id, { price: e.target.value })}
              className={d.price ? 'valid' : ''}
            />
          </div>
          <div className="field">
            <label>Compare-at price (₹)</label>
            <input
              type="number"
              placeholder="999"
              min="0"
              value={d.comparePrice || ''}
              onChange={e => updateGroupData(group.id, { comparePrice: e.target.value })}
            />
          </div>
        </div>

        {/* Inventory + vendor row */}
        <div className="grid-2">
          <div className="field">
            <label>Inventory qty</label>
            <input
              type="number"
              placeholder="10"
              min="0"
              value={d.qty !== undefined ? d.qty : 10}
              onChange={e => updateGroupData(group.id, { qty: parseInt(e.target.value) || 0 })}
            />
          </div>
          <div className="field">
            <label>Vendor / Brand</label>
            <input
              type="text"
              placeholder="Smart Choice India"
              value={d.vendor || ''}
              onChange={e => updateGroupData(group.id, { vendor: e.target.value })}
            />
          </div>
        </div>

        {/* AI hint */}
        <div className="field">
          <label>AI context hint <span style={{ color: 'var(--text3)', fontWeight: 400 }}>(optional)</span></label>
          <textarea
            placeholder="Brief description to guide AI — e.g. 'blue cotton summer dress, floral print, size S-XL, casual wear'"
            value={d.shortDesc || ''}
            rows={2}
            onChange={e => updateGroupData(group.id, { shortDesc: e.target.value })}
          />
        </div>

        {/* Variant labels */}
        {hasVariants && (
          <div>
            <div className="slabel" style={{ marginBottom: 6 }}>Variant option name</div>
            <div className="field" style={{ marginBottom: 8 }}>
              <input
                type="text"
                placeholder="Color"
                value={d.variantOptionName || ''}
                onChange={e => updateGroupData(group.id, { variantOptionName: e.target.value })}
                style={{ fontSize: 12 }}
              />
              <span className="field-hint">The option dimension these variants represent (e.g. Color, Pattern, Style)</span>
            </div>

            <div className="slabel" style={{ marginBottom: 6 }}>Variant details</div>
            <div className="flex flex-col gap-2">
              {group.variants.map((v, idx) => {
                const vImg = imagePool.find(i => i.id === v.images[0]);
                return (
                  <div key={v.id} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {/* Row 1: thumb + label */}
                    <div className="flex items-center gap-2">
                      {vImg?.url ? (
                        <img src={vImg.url} alt="" style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 28, height: 28, borderRadius: 4, background: 'var(--bg3)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <ImageIcon size={12} color="var(--text3)" />
                        </div>
                      )}
                      <input
                        type="text"
                        placeholder={`Variant ${idx + 1} label (e.g. Red)`}
                        value={v.label || ''}
                        onChange={e => setVariantLabel(group.id, v.id, e.target.value)}
                        style={{ fontSize: 12, flex: 1 }}
                      />
                    </div>
                    {/* Row 2: price / compare / qty */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 80px', gap: 6 }}>
                      <div className="field" style={{ margin: 0 }}>
                        <label style={{ fontSize: 9 }}>Price (₹)</label>
                        <input
                          type="number"
                          placeholder={group.data?.price || '599'}
                          min="0"
                          value={v.price || ''}
                          onChange={e => setVariantPrice(group.id, v.id, e.target.value, v.comparePrice)}
                          style={{ fontSize: 12 }}
                        />
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label style={{ fontSize: 9 }}>Compare-at (₹)</label>
                        <input
                          type="number"
                          placeholder={group.data?.comparePrice || ''}
                          min="0"
                          value={v.comparePrice || ''}
                          onChange={e => setVariantPrice(group.id, v.id, v.price, e.target.value)}
                          style={{ fontSize: 12 }}
                        />
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label style={{ fontSize: 9 }}>Qty</label>
                        <input
                          type="number"
                          placeholder={group.data?.qty ?? 10}
                          min="0"
                          value={v.qty || ''}
                          onChange={e => setVariantQty(group.id, v.id, e.target.value)}
                          style={{ fontSize: 12 }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>
                Leave blank to use group defaults (price ₹{group.data?.price || '—'}, qty {group.data?.qty ?? 10})
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Step4_DataEntry() {
  const { productGroups, imagePool, setCurrentStep } = useStore();

  const allHavePrice = productGroups.every(g => g.data?.price);

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        padding: '20px 24px 16px',
        borderBottom: '1px solid var(--border)',
        flexShrink: 0,
      }}>
        <div className="font-syne" style={{ fontWeight: 800, fontSize: 20, marginBottom: 4 }}>
          Product Details
        </div>
        <div style={{ fontSize: 12, color: 'var(--text2)' }}>
          Fill in pricing and optional context for each product. The AI hint helps generate more accurate listings.
        </div>
      </div>

      {/* Cards grid */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
          gap: 16,
        }}>
          {productGroups.map(group => (
            <ProductCard key={group.id} group={group} imagePool={imagePool} />
          ))}
        </div>
      </div>

      {/* Footer */}
      <div style={{
        padding: '16px 24px',
        borderTop: '1px solid var(--border)',
        background: 'var(--bg2)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div style={{ fontSize: 12, color: 'var(--text2)' }}>
          {!allHavePrice && <span style={{ color: 'var(--warn)' }}>⚠ Price is required for all products</span>}
          {allHavePrice && `${productGroups.length} product${productGroups.length !== 1 ? 's' : ''} ready`}
        </div>
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={() => setCurrentStep(3)}>← Back</button>
          <button className="btn btn-accent" disabled={!allHavePrice} onClick={() => setCurrentStep(5)}>
            Next — Generate with AI →
          </button>
        </div>
      </div>
    </div>
  );
}
