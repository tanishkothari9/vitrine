import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Store, Cpu, RefreshCw, ExternalLink, FlaskConical, ArrowRight } from 'lucide-react';
import useStore from '../store/useStore.js';
import { useIsMobile } from '../lib/useResponsive.js';
import { fetchStoreInfo, fetchCollections, fetchSampleProducts, fetchPublications } from '../lib/shopify.js';
import { extractNumericId } from '../lib/shopify.js';
import { analyzeStoreContext, getActiveProvider, verifyAiKey } from '../lib/ai.js';
import { friendlyShopifyError, friendlyAiError } from '../lib/errors.js';

export default function Step1_Connect() {
  const {
    shopify, setShopify,
    aiKeys, setAiKeys,
    storeInfo, setStoreInfo,
    collections, setCollections,
    selectedCollections, setSelectedCollections,
    setPublications,
    setStoreContext,
    setCurrentStep,
    sandbox, enterSandbox,
  } = useStore();

  const [form, setForm] = useState({
    store: shopify.store,
    token: shopify.token,
    claude: aiKeys.claude,
    gemini: aiKeys.gemini,
    groq: aiKeys.groq,
  });

  const [shopifyOpen, setShopifyOpen] = useState(!storeInfo);
  const [aiOpen, setAiOpen] = useState(!getActiveProvider(aiKeys));
  const [connecting, setConnecting] = useState(false);
  const [analyzingCtx, setAnalyzingCtx] = useState(false);
  const [error, setError] = useState('');
  const [aiWarning, setAiWarning] = useState('');

  async function handleConnect() {
    const store = form.store.trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .toLowerCase();
    const token = form.token.trim();

    setError('');
    setAiWarning('');

    // ── Client-side guards (friendly, before any request) ──
    if (!store || !token) {
      setError('Enter your store URL and Admin API access token to connect.');
      setShopifyOpen(true);
      return;
    }
    if (!store.includes('.') || /\s/.test(store)) {
      setError('That doesn’t look like a valid store URL. Use the format your-store.myshopify.com.');
      setShopifyOpen(true);
      return;
    }

    setConnecting(true);
    try {
      // ── Shopify connection (blocking) ──
      const info = await fetchStoreInfo(store, token);
      const [cols, pubs] = await Promise.all([
        fetchCollections(store, token),
        fetchPublications(store, token).catch(() => []),
      ]);
      setShopify({ store, token });
      setStoreInfo(info);
      setCollections(cols);
      setPublications(pubs);
      setShopifyOpen(false);

      const keys = { claude: form.claude.trim(), gemini: form.gemini.trim(), groq: form.groq.trim() };
      setAiKeys(keys);

      // ── AI provider check (non-blocking — store is already connected) ──
      if (getActiveProvider(keys)) {
        setAnalyzingCtx(true);
        try {
          await verifyAiKey(keys);          // throws on bad key / network
          setAiWarning('');
          try {
            const products = await fetchSampleProducts(store, token);
            const ctx = await analyzeStoreContext(products, keys);
            setStoreContext(ctx);
          } catch {
            /* store-context is optional polish — never block on it */
          }
        } catch (e) {
          setAiWarning(friendlyAiError(e, getActiveProvider(keys)));
          setAiOpen(true);
        } finally {
          setAnalyzingCtx(false);
        }
      }
    } catch (e) {
      setError(friendlyShopifyError(e));
      setShopifyOpen(true);
    } finally {
      setConnecting(false);
    }
  }

  function toggleCollection(id) {
    setSelectedCollections(
      selectedCollections.includes(id)
        ? selectedCollections.filter(c => c !== id)
        : [...selectedCollections, id]
    );
  }

const activeProvider = getActiveProvider({
    claude: form.claude,
    gemini: form.gemini,
    groq: form.groq,
  });

  const canContinue = sandbox || (storeInfo && getActiveProvider(aiKeys));
  const isMobile = useIsMobile();

  return (
    <div style={{ flex: 1, overflow: isMobile ? 'auto' : 'hidden', display: 'flex', flexDirection: isMobile ? 'column' : 'row' }}>
      {/* Left panel */}
      <div style={{
        width: isMobile ? '100%' : 420,
        background: 'var(--bg2)',
        borderRight: isMobile ? 'none' : '1px solid var(--border)',
        borderBottom: isMobile ? '1px solid var(--border)' : 'none',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: isMobile ? 'visible' : 'hidden',
      }}>
        <div style={{ padding: '20px 20px 0', flexShrink: 0 }}>
          <div className="font-syne" style={{ fontWeight: 600, fontSize: 24, marginBottom: 6, letterSpacing: '-0.02em' }}>
            Connect your store
          </div>
          <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.6 }}>
            Configure your Shopify store and AI keys. Vitrine analyses your existing catalog to generate consistent product listings.
          </div>
        </div>

        <div style={{ flex: isMobile ? 'none' : 1, overflowY: isMobile ? 'visible' : 'auto', padding: '20px' }} className="flex flex-col gap-3">
          {/* Sandbox CTA — hidden once already exploring the sandbox */}
          {!sandbox && (
            <>
              <div
                onClick={enterSandbox}
                role="button"
                tabIndex={0}
                onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && enterSandbox()}
                className="sandbox-cta"
              >
                <span className="cta-new">NEW</span>
                <div className="sandbox-cta-icon">
                  <FlaskConical size={18} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="font-syne" style={{ fontWeight: 600, fontSize: 15.5, color: 'var(--accent)', letterSpacing: '-0.01em' }}>
                    Explore in Sandbox
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text2)', lineHeight: 1.5, marginTop: 2 }}>
                    Tour the entire workflow with demo products — no Shopify or AI keys needed.
                  </div>
                </div>
                <ArrowRight size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
              </div>

              <div className="flex items-center gap-3" style={{ margin: '2px 0' }}>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                <span style={{ fontSize: 10, fontFamily: 'DM Mono, monospace', color: 'var(--text3)', letterSpacing: '0.14em' }}>OR CONNECT LIVE</span>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              </div>
            </>
          )}

          {/* Shopify panel */}
          <div className="card">
            <div
              className="card-header"
              style={{ cursor: 'pointer' }}
              onClick={() => setShopifyOpen(o => !o)}
            >
              <div className="flex items-center gap-2">
                <Store size={14} color="var(--text2)" />
                <span style={{ fontSize: 13, fontWeight: 500 }}>Shopify Store</span>
                {storeInfo && (
                  <span className="badge badge-success">
                    <Check size={9} /> {storeInfo.name}
                  </span>
                )}
              </div>
              {shopifyOpen ? <ChevronUp size={14} color="var(--text3)" /> : <ChevronDown size={14} color="var(--text3)" />}
            </div>

            {shopifyOpen && (
              <div className="card-body flex flex-col gap-3">
                <div className="field">
                  <label>Store URL</label>
                  <input
                    type="text"
                    placeholder="your-store.myshopify.com"
                    value={form.store}
                    onChange={e => setForm(f => ({ ...f, store: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label>Admin API Access Token</label>
                  <input
                    type="password"
                    placeholder="shpat_..."
                    value={form.token}
                    onChange={e => setForm(f => ({ ...f, token: e.target.value }))}
                  />
                  <span className="field-hint">
                    Admin → Settings → Apps → Develop apps → Create app<br />
                    Scopes: write_products, write_files, read_shop, read_locations
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* AI keys panel */}
          <div className="card">
            <div
              className="card-header"
              style={{ cursor: 'pointer' }}
              onClick={() => setAiOpen(o => !o)}
            >
              <div className="flex items-center gap-2">
                <Cpu size={14} color="var(--text2)" />
                <span style={{ fontSize: 13, fontWeight: 500 }}>AI Provider</span>
                {activeProvider && (
                  <span className="badge badge-accent">{activeProvider}</span>
                )}
              </div>
              {aiOpen ? <ChevronUp size={14} color="var(--text3)" /> : <ChevronDown size={14} color="var(--text3)" />}
            </div>

            {aiOpen && (
              <div className="card-body flex flex-col gap-3">
                <div style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>
                  Priority: Claude → Gemini → Groq (first available key wins)
                </div>

                {[
                  { id: 'claude', label: 'Anthropic (Claude)', placeholder: 'sk-ant-...', dot: 'var(--accent)' },
                  { id: 'gemini', label: 'Google (Gemini)',    placeholder: 'AIza...',    dot: 'var(--info)' },
                  { id: 'groq',   label: 'Groq',               placeholder: 'gsk_...',    dot: 'var(--success)' },
                ].map(({ id, label, placeholder, dot }) => (
                  <div key={id} className="field">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: dot, display: 'inline-block' }} />
                      {label}
                    </label>
                    <input
                      type="password"
                      placeholder={placeholder}
                      value={form[id]}
                      onChange={e => setForm(f => ({ ...f, [id]: e.target.value }))}
                      className={form[id].length > 10 ? 'valid' : ''}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {aiWarning && <div className="alert alert-warn">{aiWarning}</div>}

          <button
            className="btn btn-accent w-full"
            onClick={handleConnect}
            disabled={connecting || (!form.store && !storeInfo)}
          >
            {connecting
              ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Connecting…</>
              : storeInfo
                ? <><RefreshCw size={14} /> Reconnect</>
                : <><Check size={14} /> Save & Connect</>
            }
          </button>

          {analyzingCtx && (
            <div className="flex items-center gap-2" style={{ color: 'var(--text3)', fontSize: 11, fontFamily: 'DM Mono, monospace' }}>
              <div className="spinner" style={{ width: 12, height: 12 }} />
              Analysing store catalog for AI context…
            </div>
          )}
        </div>
      </div>

      {/* Right panel — collections */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: isMobile ? 'visible' : 'hidden' }}>
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <div>
            <div className="font-syne" style={{ fontWeight: 700, fontSize: 16 }}>
              Target Collections
            </div>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>
              New products will be added to all selected collections.
            </div>
          </div>
          {selectedCollections.length > 0 && (
            <span className="badge badge-accent">{selectedCollections.length} selected</span>
          )}
        </div>

        <div style={{ flex: isMobile ? 'none' : 1, overflowY: isMobile ? 'visible' : 'auto', padding: '16px 24px' }}>
          {collections.length === 0 ? (
            <div className="empty-state">
              <Store size={32} color="var(--text3)" />
              <h3>No collections loaded</h3>
              <p>Connect your Shopify store to see your collections here.</p>
            </div>
          ) : (
            <div className="collection-grid stagger">
              {collections.map(col => {
                const selected = selectedCollections.includes(col.id);
                return (
                  <div
                    key={col.id}
                    className={`collection-card ${selected ? 'selected' : ''} ${col.isSmart ? 'is-smart' : ''}`}
                    onClick={() => { if (!col.isSmart) toggleCollection(col.id); }}
                    role={col.isSmart ? undefined : 'button'}
                    tabIndex={col.isSmart ? undefined : 0}
                    onKeyDown={e => {
                      if (!col.isSmart && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleCollection(col.id); }
                    }}
                    aria-pressed={col.isSmart ? undefined : selected}
                  >
                    {!col.isSmart && (
                      <div className="cc-tick" aria-hidden="true">
                        {selected && (
                          <svg width="11" height="11" viewBox="0 0 10 10" fill="none">
                            <path d="M2 5l2.4 2.4L8 3" stroke="#f6f1e7" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </div>
                    )}
                    <div className="cc-title">{col.title}</div>
                    {col.isSmart ? (
                      <div className="cc-foot">
                        <span className="badge badge-muted" style={{ fontSize: 9 }}>Smart</span>
                        <a
                          href={`https://${shopify.store}/admin/collections/${extractNumericId(col.id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="cc-link"
                          onClick={e => e.stopPropagation()}
                          title="Open in Shopify admin → click 'Convert to manual collection'"
                        >
                          Convert <ExternalLink size={9} />
                        </a>
                      </div>
                    ) : (
                      <div className="cc-meta">{col.count} product{col.count !== 1 ? 's' : ''}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="step-footer" style={{
          padding: '16px 24px',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          background: 'var(--bg2)',
          position: isMobile ? 'sticky' : 'static',
          bottom: 0,
          zIndex: 5,
        }}>
          <div className="footer-note" style={{ fontSize: 12, color: 'var(--text2)' }}>
            {sandbox
              ? `Sandbox · ${storeInfo?.name} · simulated AI & Shopify`
              : canContinue
                ? `Connected to ${storeInfo?.name} · AI via ${getActiveProvider(aiKeys)}`
                : 'Connect your store, or explore the sandbox'
            }
          </div>
          <button
            className="btn btn-accent"
            disabled={!canContinue}
            onClick={() => setCurrentStep(2)}
          >
            Next — Upload Images →
          </button>
        </div>
      </div>
    </div>
  );
}
