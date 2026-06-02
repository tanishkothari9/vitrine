import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle, XCircle, Loader, Upload, Image as ImageIcon } from 'lucide-react';
import useStore from '../store/useStore.js';
import { stagedUploadsCreate, uploadFileToGCS } from '../lib/shopify.js';
import { sandboxDelay } from '../lib/sandbox.js';

export default function Step3_Upload() {
  const { sandbox, shopify, imagePool, productGroups, setImageCdnUrl, setImageUploadStatus, setCurrentStep } = useStore();

  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef(false);

  // Images that actually need uploading (assigned to a product group)
  const assignedIds = new Set(
    productGroups.flatMap(g => [
      ...g.images,
      ...g.variants.flatMap(v => v.images),
    ])
  );
  const imagesToUpload = imagePool.filter(img => assignedIds.has(img.id));

  const stats = {
    total: imagesToUpload.length,
    done: imagesToUpload.filter(i => i.uploadStatus === 'done').length,
    error: imagesToUpload.filter(i => i.uploadStatus === 'error').length,
    pending: imagesToUpload.filter(i => i.uploadStatus === 'pending' || i.uploadStatus === 'uploading').length,
  };

  const allDone = stats.done === stats.total && stats.total > 0;

  // Auto-start on mount
  useEffect(() => {
    if (!running && !done && imagesToUpload.length > 0) {
      startUpload();
    }
  }, []);

  async function simulateUpload() {
    abortRef.current = false;
    setRunning(true);
    setError('');
    const pending = imagesToUpload.filter(img => img.uploadStatus !== 'done');
    try {
      for (const img of pending) {
        if (abortRef.current) break;
        setImageUploadStatus(img.id, 'uploading');
        await sandboxDelay(260 + Math.random() * 280);
        setImageCdnUrl(img.id, img.cdnUrl || img.url);
        setImageUploadStatus(img.id, 'done');
      }
    } finally {
      setRunning(false);
      setDone(true);
    }
  }

  async function startUpload() {
    if (sandbox) return simulateUpload();
    if (!shopify.store || !shopify.token) {
      setError('Shopify not connected.');
      return;
    }
    abortRef.current = false;
    setRunning(true);
    setError('');

    try {
      // Process in batches of 5
      const pending = imagesToUpload.filter(img => img.uploadStatus !== 'done');

      for (let i = 0; i < pending.length; i += 5) {
        if (abortRef.current) break;
        const batch = pending.slice(i, i + 5);

        // Get staged upload URLs for this batch
        let targets;
        try {
          targets = await stagedUploadsCreate(shopify.store, shopify.token, batch.map(img => img.file));
        } catch (e) {
          batch.forEach(img => setImageUploadStatus(img.id, 'error'));
          continue;
        }

        await Promise.all(batch.map(async (img, idx) => {
          const target = targets[idx];
          if (!target) { setImageUploadStatus(img.id, 'error'); return; }

          setImageUploadStatus(img.id, 'uploading');
          try {
            await uploadFileToGCS(img.file, target);
            setImageCdnUrl(img.id, target.resourceUrl);
            setImageUploadStatus(img.id, 'done');
          } catch (e) {
            console.error('Upload failed for', img.name, e.message);
            setImageUploadStatus(img.id, 'error');
          }
        }));
      }
    } finally {
      setRunning(false);
      setDone(true);
    }
  }

  function StatusIcon({ status }) {
    if (status === 'done')      return <CheckCircle size={14} color="var(--success)" />;
    if (status === 'error')     return <XCircle size={14} color="var(--danger)" />;
    if (status === 'uploading') return <div className="spinner" />;
    return <div style={{ width: 14, height: 14, borderRadius: '50%', border: '1px solid var(--border2)' }} />;
  }

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div className="s3-head" style={{ padding: '24px 24px 0', flexShrink: 0 }}>
        <div className="font-syne" style={{ fontWeight: 800, fontSize: 20, marginBottom: 4 }}>
          Uploading to Shopify CDN
        </div>
        <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 20 }}>
          All product images are being uploaded to your store's CDN. This ensures fast loading when products go live.
        </div>

        {/* Progress summary */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 12,
          marginBottom: 20,
        }}>
          {[
            { label: 'Total', value: stats.total, color: 'var(--text2)' },
            { label: 'Uploaded', value: stats.done, color: 'var(--success)' },
            { label: 'Failed', value: stats.error, color: stats.error > 0 ? 'var(--danger)' : 'var(--text3)' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px' }}>
              <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 22, fontWeight: 500, color }}>{value}</div>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Overall progress bar */}
        <div className="progress-wrap" style={{ height: 3, marginBottom: 20 }}>
          <div
            className={`progress-bar ${allDone ? 'success' : ''}`}
            style={{ width: stats.total > 0 ? `${(stats.done / stats.total) * 100}%` : '0%' }}
          />
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}
      </div>

      {/* Image list */}
      <div className="s3-list" style={{ flex: 1, overflowY: 'auto', padding: '0 24px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {imagesToUpload.map(img => (
            <div key={img.id} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '8px 12px',
              background: 'var(--bg2)',
              border: '1px solid var(--border)',
              borderRadius: 8,
            }}>
              {img.url ? (
                <img src={img.url} alt="" style={{ width: 40, height: 40, borderRadius: 5, objectFit: 'cover', flexShrink: 0 }} />
              ) : (
                <div style={{ width: 40, height: 40, borderRadius: 5, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <ImageIcon size={16} color="var(--text3)" />
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {img.name}
                </div>
                {img.cdnUrl && (
                  <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {img.cdnUrl}
                  </div>
                )}
                {img.uploadStatus === 'error' && (
                  <div style={{ fontSize: 10, color: 'var(--danger)', marginTop: 2 }}>Upload failed</div>
                )}
              </div>
              <StatusIcon status={img.uploadStatus} />
            </div>
          ))}
        </div>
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
          {running
            ? `Uploading… ${stats.done}/${stats.total}`
            : allDone
              ? `All ${stats.total} images uploaded ✓`
              : stats.error > 0
                ? `${stats.error} failed — you can retry or continue with successful uploads`
                : 'Ready to upload'
          }
        </div>
        <div className="flex gap-2 footer-actions">
          <button className="btn btn-ghost" onClick={() => setCurrentStep(2)}>← Back</button>
          {stats.error > 0 && !running && (
            <button className="btn btn-ghost" onClick={startUpload}>
              <Upload size={13} /> Retry Failed
            </button>
          )}
          <button
            className="btn btn-accent"
            disabled={running || stats.done === 0}
            onClick={() => setCurrentStep(4)}
          >
            Next — Add Details →
          </button>
        </div>
      </div>
    </div>
  );
}
