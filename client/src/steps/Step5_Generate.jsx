import React, { useState } from 'react';
import { Sparkles, RefreshCw, Edit3, Check, X, ChevronDown, ChevronUp, Image as ImageIcon } from 'lucide-react';
import useStore from '../store/useStore.js';
import { generateProduct, generateVariantData } from '../lib/ai.js';
import { demoGenerateProduct, demoGenerateVariant } from '../lib/sandbox.js';

// ── Editable field ────────────────────────────────────────────────────

function EditableField({ label, value, multiline, onChange }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || '');

  function save() {
    onChange(draft);
    setEditing(false);
  }

  function cancel() {
    setDraft(value || '');
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="field">
        <label>{label}</label>
        {multiline ? (
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={3} />
        ) : (
          <input type="text" value={draft} onChange={e => setDraft(e.target.value)} autoFocus />
        )}
        <div className="flex gap-1" style={{ marginTop: 4 }}>
          <button className="btn btn-accent btn-sm" onClick={save}><Check size={11} /> Save</button>
          <button className="btn btn-ghost btn-sm" onClick={cancel}><X size={11} /></button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ fontSize: 9, fontFamily: 'DM Mono, monospace', color: 'var(--text3)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 3 }}>
        {label}
      </div>
      <div
        style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.5, cursor: 'pointer', borderRadius: 4, padding: '3px 5px', margin: '-3px -5px' }}
        onClick={() => { setDraft(value || ''); setEditing(true); }}
        title="Click to edit"
        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg3)'}
        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        dangerouslySetInnerHTML={label === 'Description' ? { __html: value || '—' } : undefined}
      >
        {label !== 'Description' ? (value || <span style={{ color: 'var(--text3)' }}>—</span>) : undefined}
      </div>
    </div>
  );
}

// ── Generated product card ────────────────────────────────────────────

function GeneratedCard({ group, imagePool, onRegenerate, regenerating }) {
  const { updateGeneratedField } = useStore();
  const [expanded, setExpanded] = useState(false);

  const g = group.generated;
  const status = group.generationStatus;
  const primaryImg = imagePool.find(i => i.id === group.images[0]) ||
    imagePool.find(i => group.variants.some(v => v.images[0] === i.id));

  const statusBadge = {
    idle:       { label: 'Waiting',    cls: 'badge-muted'   },
    generating: { label: 'Generating…',cls: 'badge-info'    },
    done:       { label: 'Generated ✓',cls: 'badge-success' },
    error:      { label: 'Error',      cls: 'badge-error'   },
  }[status] || { label: status, cls: 'badge-muted' };

  return (
    <div className="card" style={{ borderColor: status === 'done' ? 'rgba(63,111,74,0.4)' : status === 'error' ? 'rgba(168,50,50,0.4)' : undefined }}>
      {/* Card header */}
      <div className="card-header" style={{ cursor: 'pointer' }} onClick={() => g && setExpanded(e => !e)}>
        <div className="flex items-center gap-3">
          {primaryImg?.url ? (
            <img src={primaryImg.url} alt="" style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }} />
          ) : (
            <div style={{ width: 40, height: 40, borderRadius: 6, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <ImageIcon size={16} color="var(--text3)" />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="font-syne" style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {g?.title || group.name}
            </div>
            {g?.product_type && (
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 1 }}>{g.product_type}</div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {status === 'generating' && <div className="spinner" />}
            <span className={`badge ${statusBadge.cls}`}>{statusBadge.label}</span>
            {g?._provider && (
              <span className="badge badge-accent" style={{ fontSize: 9 }}>via {g._provider}</span>
            )}
          </div>
        </div>
        {g && (expanded ? <ChevronUp size={14} color="var(--text3)" style={{ marginLeft: 8, flexShrink: 0 }} /> : <ChevronDown size={14} color="var(--text3)" style={{ marginLeft: 8, flexShrink: 0 }} />)}
      </div>

      {/* Error */}
      {status === 'error' && (
        <div style={{ padding: '10px 16px', fontSize: 12, color: 'var(--danger)', borderTop: '1px solid var(--border)' }}>
          ⚠ {group.generationError}
        </div>
      )}

      {/* Generated details — expandable */}
      {g && expanded && (
        <div className="card-body flex flex-col gap-4">
          <div className="grid-2">
            <EditableField label="Title" value={g.title} onChange={v => updateGeneratedField(group.id, 'title', v)} />
            <EditableField label="URL Handle" value={g.handle} onChange={v => updateGeneratedField(group.id, 'handle', v)} />
          </div>

          <EditableField label="Description" value={g.description_html} multiline onChange={v => updateGeneratedField(group.id, 'description_html', v)} />

          <div className="grid-2">
            <EditableField label="Vendor" value={g.vendor} onChange={v => updateGeneratedField(group.id, 'vendor', v)} />
            <EditableField label="Product Type" value={g.product_type} onChange={v => updateGeneratedField(group.id, 'product_type', v)} />
          </div>

          {/* Tags */}
          <div>
            <div style={{ fontSize: 9, fontFamily: 'DM Mono, monospace', color: 'var(--text3)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 5 }}>Tags</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {(g.tags || []).map(tag => (
                <span key={tag} className="badge badge-muted">{tag}</span>
              ))}
            </div>
          </div>

          {/* SEO */}
          <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 9, fontFamily: 'DM Mono, monospace', color: 'var(--text3)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>SEO</div>
            <div className="flex flex-col gap-2">
              <EditableField label="SEO Title" value={g.seo_title} onChange={v => updateGeneratedField(group.id, 'seo_title', v)} />
              <EditableField label="SEO Description" value={g.seo_description} multiline onChange={v => updateGeneratedField(group.id, 'seo_description', v)} />
            </div>
          </div>

          {/* Google Shopping */}
          {g.google_shopping && (
            <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
              <div style={{ fontSize: 9, fontFamily: 'DM Mono, monospace', color: 'var(--text3)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>
                Google Shopping
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {Object.entries(g.google_shopping).filter(([, v]) => v).map(([key, val]) => (
                  <div key={key}>
                    <div style={{ fontSize: 9, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{key.replace(/_/g, ' ')}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 1 }}>{val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Suggested sizes */}
          {g.suggested_size_options?.length > 0 && (
            <div>
              <div style={{ fontSize: 9, fontFamily: 'DM Mono, monospace', color: 'var(--text3)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 5 }}>AI Suggested Sizes</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {g.suggested_size_options.map(s => (
                  <span key={s} className="badge badge-muted">{s}</span>
                ))}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', marginTop: 4 }}>
                These will be added as a Size option in Shopify.
              </div>
            </div>
          )}

          {/* Per-variant AI analysis */}
          {group.variants.some(v => v.generated) && (
            <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
              <div style={{ fontSize: 9, fontFamily: 'DM Mono, monospace', color: 'var(--text3)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>
                Variant Analysis
              </div>
              <div className="flex flex-col gap-2">
                {group.variants.filter(v => v.generated).map(v => {
                  const vImg = imagePool.find(i => i.id === v.images[0]);
                  return (
                    <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', background: 'var(--bg2)', borderRadius: 6 }}>
                      {vImg?.url && <img src={vImg.url} alt="" style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text)' }}>{v.label || `Variant`}</div>
                        <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 1 }}>
                          {[v.generated.color, v.generated.pattern, v.generated.material].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      {v.generated.suggested_label && (
                        <span className="badge badge-accent" style={{ fontSize: 9, flexShrink: 0 }}>
                          {v.generated.suggested_label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Regenerate button */}
      {(status === 'done' || status === 'error') && (
        <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => onRegenerate(group.id)}
            disabled={regenerating}
          >
            <RefreshCw size={11} /> Regenerate
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────

export default function Step5_Generate() {
  const {
    productGroups, imagePool, aiKeys, storeContext, sandbox,
    setGroupGenerationStatus, setGroupGenerated, setVariantGenerated,
    setCurrentStep,
  } = useStore();

  const [running, setRunning] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState(null);

  const doneCount = productGroups.filter(g => g.generationStatus === 'done').length;
  const allDone = doneCount === productGroups.length && productGroups.length > 0;

  async function runGeneration(groups) {
    for (const group of groups) {
      if (group.generationStatus === 'done') continue;
      setGroupGenerationStatus(group.id, 'generating');
      try {
        const result = sandbox
          ? await demoGenerateProduct(group, imagePool)
          : await generateProduct(group, imagePool, storeContext, aiKeys);
        setGroupGenerated(group.id, result);

        // Per-variant generation: analyze each variant's images independently
        for (const variant of group.variants) {
          if (!variant.images.length) continue;
          try {
            const vResult = sandbox
              ? await demoGenerateVariant(variant)
              : await generateVariantData(variant, imagePool, aiKeys);
            if (vResult) setVariantGenerated(group.id, variant.id, vResult);
          } catch (e) {
            console.warn(`Variant generation failed for ${variant.label}:`, e.message);
          }
        }
      } catch (e) {
        setGroupGenerationStatus(group.id, 'error', e.message);
      }
    }
  }

  async function handleGenerateAll() {
    setRunning(true);
    await runGeneration(productGroups);
    setRunning(false);
  }

  async function handleRegenerate(groupId) {
    const group = productGroups.find(g => g.id === groupId);
    if (!group) return;
    setRegeneratingId(groupId);
    setGroupGenerationStatus(groupId, 'generating');
    try {
      const result = sandbox
        ? await demoGenerateProduct(group, imagePool)
        : await generateProduct(group, imagePool, storeContext, aiKeys);
      setGroupGenerated(groupId, result);

      for (const variant of group.variants) {
        if (!variant.images.length) continue;
        try {
          const vResult = sandbox
            ? await demoGenerateVariant(variant)
            : await generateVariantData(variant, imagePool, aiKeys);
          if (vResult) setVariantGenerated(groupId, variant.id, vResult);
        } catch (e) {
          console.warn(`Variant regen failed for ${variant.label}:`, e.message);
        }
      }
    } catch (e) {
      setGroupGenerationStatus(groupId, 'error', e.message);
    } finally {
      setRegeneratingId(null);
    }
  }

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div className="s5-head" style={{
        padding: '20px 24px 16px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div>
          <div className="font-syne" style={{ fontWeight: 800, fontSize: 20, marginBottom: 4 }}>
            AI Generation
          </div>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            Review and edit generated titles, descriptions, SEO, and Google Shopping fields for each product.
          </div>
        </div>
        <div className="flex items-center gap-3 s5-head-actions">
          {doneCount > 0 && (
            <span style={{ fontSize: 12, color: 'var(--text2)' }}>
              {doneCount}/{productGroups.length} generated
            </span>
          )}
          <button
            className="btn btn-accent"
            onClick={handleGenerateAll}
            disabled={running || allDone}
          >
            {running ? (
              <><div className="spinner" style={{ width: 14, height: 14 }} /> Generating…</>
            ) : (
              <><Sparkles size={14} /> {doneCount > 0 ? 'Regenerate All' : 'Generate All'}</>
            )}
          </button>
        </div>
      </div>

      {/* Overall progress */}
      {(running || doneCount > 0) && (
        <div style={{ padding: '8px 24px', flexShrink: 0 }}>
          <div className="progress-wrap">
            <div
              className={`progress-bar ${allDone ? 'success' : ''}`}
              style={{ width: `${(doneCount / productGroups.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Cards */}
      <div className="s5-body" style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
        {productGroups.length === 0 ? (
          <div className="empty-state">
            <Sparkles size={32} color="var(--text3)" />
            <h3>No products</h3>
            <p>Go back and add product images first.</p>
          </div>
        ) : (
          <div className="cards-grid">
            {productGroups.map(group => (
              <GeneratedCard
                key={group.id}
                group={group}
                imagePool={imagePool}
                onRegenerate={handleRegenerate}
                regenerating={regeneratingId === group.id}
              />
            ))}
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
          {allDone
            ? 'All products generated — review and edit above, then push to Shopify'
            : `${doneCount}/${productGroups.length} generated`}
        </div>
        <div className="flex gap-2 footer-actions">
          <button className="btn btn-ghost" onClick={() => setCurrentStep(4)}>← Back</button>
          <button
            className="btn btn-accent"
            disabled={doneCount === 0}
            onClick={() => setCurrentStep(6)}
          >
            Next — Publish to Shopify →
          </button>
        </div>
      </div>
    </div>
  );
}
