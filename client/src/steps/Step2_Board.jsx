import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors,
  useDroppable, useDraggable,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Plus, Trash2, X, Image as ImageIcon, ArrowRight, Crop } from 'lucide-react';
import useStore from '../store/useStore.js';
import { useIsMobile } from '../lib/useResponsive.js';

// ── Crop utilities ────────────────────────────────────────────────────

const RATIOS = [
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:4', value: 3 / 4 },
  { label: '4:5', value: 4 / 5 },
  { label: '16:9', value: 16 / 9 },
];
const OUTPUT_PX = 1200; // long edge output resolution

async function performCrop(imageUrl, src, out) {
  // src: { x, y, w, h } in natural pixels; out: { w, h } output size
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = out.w;
      canvas.height = out.h;
      canvas.getContext('2d').drawImage(img, src.x, src.y, src.w, src.h, 0, 0, out.w, out.h);
      canvas.toBlob(blob => {
        const file = new File([blob], 'cropped.jpg', { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        const reader = new FileReader();
        reader.onload = () => resolve({ file, url, b64: reader.result.split(',')[1], mime: 'image/jpeg' });
        reader.readAsDataURL(blob);
      }, 'image/jpeg', 0.92);
    };
    img.src = imageUrl;
  });
}

function centerCrop(natW, natH, ratio) {
  // Returns crop rect in natural pixels that center-crops to given ratio
  const natRatio = natW / natH;
  let w, h;
  if (natRatio > ratio) { h = natH; w = natH * ratio; }
  else                  { w = natW; h = natW / ratio; }
  return { x: (natW - w) / 2, y: (natH - h) / 2, w, h };
}

// ── Crop modal ────────────────────────────────────────────────────────

function CropModal({ image, onConfirm, onSkip, onApplyAll, remaining }) {
  const isMobile = useIsMobile();
  // Crop viewport width — shrink to fit narrow screens; the crop maths is
  // all relative to DISPLAY, so a smaller value stays correct.
  const DISPLAY = isMobile
    ? Math.min((typeof window !== 'undefined' ? window.innerWidth : 360) - 72, 340)
    : 380;

  const [ratio, setRatio] = useState(1);
  const [natSize, setNatSize] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const lastMouse = useRef(null);

  const cropH = Math.round(DISPLAY / ratio);

  // Compute min zoom so image always covers the crop box
  const minZoom = natSize
    ? Math.max(DISPLAY / natSize.w, cropH / natSize.h)
    : 1;

  // Clamp pan so image always covers viewport
  function clamp(p, z, ns) {
    if (!ns) return p;
    const iw = ns.w * z, ih = ns.h * z;
    const maxX = Math.max(0, (iw - DISPLAY) / 2);
    const maxY = Math.max(0, (ih - cropH) / 2);
    return { x: Math.max(-maxX, Math.min(maxX, p.x)), y: Math.max(-maxY, Math.min(maxY, p.y)) };
  }

  function onImgLoad(e) {
    const { naturalWidth: w, naturalHeight: h } = e.target;
    setNatSize({ w, h });
    const mz = Math.max(DISPLAY / w, cropH / h);
    setZoom(mz);
    setPan({ x: 0, y: 0 });
  }

  // Re-clamp when ratio changes
  useEffect(() => {
    if (natSize) {
      const mz = Math.max(DISPLAY / natSize.w, DISPLAY / ratio / natSize.h);
      const z = Math.max(mz, zoom);
      setZoom(z);
      setPan(p => clamp(p, z, natSize));
    }
  }, [ratio]);

  function onMouseDown(e) {
    dragging.current = true;
    lastMouse.current = { x: e.clientX, y: e.clientY };
    e.preventDefault();
  }
  function onMouseMove(e) {
    if (!dragging.current) return;
    const dx = e.clientX - lastMouse.current.x;
    const dy = e.clientY - lastMouse.current.y;
    lastMouse.current = { x: e.clientX, y: e.clientY };
    setPan(p => clamp({ x: p.x + dx, y: p.y + dy }, zoom, natSize));
  }
  function onMouseUp() { dragging.current = false; }

  function onZoomChange(e) {
    const z = parseFloat(e.target.value);
    setZoom(z);
    setPan(p => clamp(p, z, natSize));
  }

  async function handleConfirm(applyAll) {
    if (!natSize) return;
    // Convert display pan → natural-pixel crop origin
    const natPanX = -pan.x / zoom;
    const natPanY = -pan.y / zoom;
    const cropNatW = DISPLAY / zoom;
    const cropNatH = cropH / zoom;
    const srcX = Math.max(0, natSize.w / 2 + natPanX - cropNatW / 2);
    const srcY = Math.max(0, natSize.h / 2 + natPanY - cropNatH / 2);

    const outW = ratio >= 1 ? OUTPUT_PX : Math.round(OUTPUT_PX * ratio);
    const outH = ratio >= 1 ? Math.round(OUTPUT_PX / ratio) : OUTPUT_PX;
    const result = await performCrop(image.url, { x: srcX, y: srcY, w: cropNatW, h: cropNatH }, { w: outW, h: outH });
    onConfirm(image.id, result, applyAll ? ratio : null);
  }

  const iw = natSize ? natSize.w * zoom : DISPLAY;
  const ih = natSize ? natSize.h * zoom : cropH;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(33,29,24,0.5)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      backdropFilter: 'blur(4px)', animation: 'fade 0.2s ease both',
    }}>
      <div className="crop-modal" style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, width: DISPLAY + 48, maxWidth: 'calc(100vw - 16px)', display: 'flex', flexDirection: 'column', gap: 16, boxShadow: 'var(--shadow-lg)', animation: 'pop 0.28s cubic-bezier(0.22,1,0.36,1) both' }}>
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="font-syne" style={{ fontWeight: 700, fontSize: 16 }}>Crop Image</div>
          <button className="btn btn-icon" onClick={onSkip}><X size={14} /></button>
        </div>

        {/* Ratio selector */}
        <div className="flex items-center gap-2 crop-ratios">
          <span style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>RATIO</span>
          {RATIOS.map(r => (
            <button
              key={r.label}
              className={`btn btn-sm ${ratio === r.value ? 'btn-accent' : 'btn-ghost'}`}
              style={{ fontSize: 11, padding: '3px 10px' }}
              onClick={() => setRatio(r.value)}
            >{r.label}</button>
          ))}
        </div>

        {/* Image viewport */}
        <div style={{ position: 'relative', overflow: 'hidden', width: DISPLAY, height: cropH, borderRadius: 8, cursor: 'grab', background: '#211d18', userSelect: 'none', alignSelf: 'center' }}
          onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp} onMouseLeave={onMouseUp}
        >
          <img
            src={image.url}
            onLoad={onImgLoad}
            draggable={false}
            style={{
              position: 'absolute', width: iw, height: ih,
              left: '50%', top: '50%',
              transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))`,
              pointerEvents: 'none',
            }}
          />
          {/* Corner guides */}
          {['top left', 'top right', 'bottom left', 'bottom right'].map(pos => {
            const [v, h] = pos.split(' ');
            return (
              <div key={pos} style={{
                position: 'absolute', width: 20, height: 20,
                [v]: 6, [h]: 6,
                borderTop: v === 'top' ? '2px solid var(--accent)' : 'none',
                borderBottom: v === 'bottom' ? '2px solid var(--accent)' : 'none',
                borderLeft: h === 'left' ? '2px solid var(--accent)' : 'none',
                borderRight: h === 'right' ? '2px solid var(--accent)' : 'none',
                pointerEvents: 'none',
              }} />
            );
          })}
        </div>

        {/* Zoom slider */}
        <div className="flex items-center gap-3">
          <span style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>ZOOM</span>
          <input
            type="range" min={minZoom} max={minZoom * 4} step={minZoom * 0.01}
            value={zoom} onChange={onZoomChange}
            style={{ flex: 1, accentColor: 'var(--accent)' }}
          />
          <span style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', width: 36 }}>
            {Math.round(zoom / minZoom * 100)}%
          </span>
        </div>

        {/* Image name */}
        <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', textAlign: 'center' }}>
          {image.name} · output {ratio >= 1 ? OUTPUT_PX : Math.round(OUTPUT_PX * ratio)}×{ratio >= 1 ? Math.round(OUTPUT_PX / ratio) : OUTPUT_PX}px
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onSkip}>Skip</button>
            <button className="btn btn-accent" style={{ flex: 1 }} onClick={() => handleConfirm(false)}>
              <Crop size={13} /> Crop This
            </button>
          </div>
          {remaining > 0 && (
            <button className="btn btn-ghost w-full" style={{ fontSize: 12 }} onClick={() => handleConfirm(true)}>
              Center-crop remaining {remaining} image{remaining !== 1 ? 's' : ''} at {RATIOS.find(r => r.value === ratio)?.label} too
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Image reading helper ──────────────────────────────────────────────

function readFileAsB64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function processFiles(files) {
  const items = [];
  for (const file of files) {
    const b64 = await readFileAsB64(file);
    items.push({
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      url: URL.createObjectURL(file),
      b64,
      mime: file.type || 'image/jpeg',
      name: file.name,
      cdnUrl: null,
      uploadStatus: 'pending',
    });
  }
  return items;
}

// ── Draggable image thumb ─────────────────────────────────────────────

function DraggableThumb({ imageId, imagePool, size = 72, onRemove, onCrop }) {
  const img = imagePool.find(i => i.id === imageId);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: imageId,
    data: { type: 'image', imageId },
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        overflow: 'hidden',
        border: '1px solid var(--border)',
        cursor: isDragging ? 'grabbing' : 'grab',
        opacity: isDragging ? 0.3 : 1,
        position: 'relative',
        flexShrink: 0,
        background: 'var(--bg3)',
        transform: CSS.Translate.toString(transform),
      }}
      {...attributes}
      {...listeners}
    >
      {img?.url ? (
        <img src={img.url} alt="" className="img-thumb" />
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
          <ImageIcon size={20} color="var(--text3)" />
        </div>
      )}
      {onCrop && (
        <button
          onClick={e => { e.stopPropagation(); onCrop(imageId); }}
          style={{
            position: 'absolute', bottom: 2, left: 2,
            width: 18, height: 18,
            background: 'rgba(33,29,24,0.62)',
            border: 'none', borderRadius: 4,
            color: 'var(--on-accent)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          title="Crop image"
        ><Crop size={10} /></button>
      )}
      {onRemove && (
        <button
          onClick={e => { e.stopPropagation(); onRemove(imageId); }}
          style={{
            position: 'absolute', top: 2, right: 2,
            width: 16, height: 16,
            background: 'var(--danger)',
            border: 'none', borderRadius: '50%',
            color: 'var(--on-accent)', fontSize: 9, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >×</button>
      )}
    </div>
  );
}

// ── Droppable zone ────────────────────────────────────────────────────

function DroppableZone({ id, data, children, style, className }) {
  const { setNodeRef, isOver } = useDroppable({ id, data });
  return (
    <div
      ref={setNodeRef}
      className={className}
      style={{
        ...style,
        outline: isOver ? '2px dashed var(--accent)' : '2px dashed transparent',
        outlineOffset: -2,
        borderRadius: 8,
        transition: 'outline 0.1s',
        background: isOver ? 'var(--accent-soft)' : undefined,
      }}
    >
      {children}
    </div>
  );
}

// ── Variant row ───────────────────────────────────────────────────────

function VariantRow({ group, variant, imagePool }) {
  const { setVariantLabel, removeVariantFromGroup, assignImageToGroup } = useStore();

  return (
    <div style={{
      background: 'var(--bg)',
      border: '1px solid var(--border)',
      borderRadius: 8,
      padding: '10px 12px',
    }}>
      <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--info)', flexShrink: 0 }} />
        <input
          type="text"
          placeholder="Variant label (e.g. Red, Blue, Size M)"
          value={variant.label}
          onChange={e => setVariantLabel(group.id, variant.id, e.target.value)}
          style={{ flex: 1, fontSize: 12, padding: '4px 8px', background: 'var(--bg3)' }}
        />
        <button
          className="btn btn-icon"
          style={{ padding: 4 }}
          onClick={() => removeVariantFromGroup(group.id, variant.id)}
          title="Remove variant (images return to product)"
        >
          <X size={12} color="var(--text3)" />
        </button>
      </div>

      <DroppableZone
        id={`drop-variant-${variant.id}`}
        data={{ type: 'variant', groupId: group.id, variantId: variant.id }}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minHeight: 56, padding: 6 }}
      >
        {variant.images.map(imgId => (
          <DraggableThumb key={imgId} imageId={imgId} imagePool={imagePool} size={56} />
        ))}
        {variant.images.length === 0 && (
          <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', alignSelf: 'center', paddingLeft: 4 }}>
            Drop images here
          </div>
        )}
      </DroppableZone>
    </div>
  );
}

// ── Product group card ────────────────────────────────────────────────

function ProductGroupCard({ group, imagePool }) {
  const { renameProductGroup, removeProductGroup, addVariantToGroup } = useStore();
  const [editingName, setEditingName] = useState(false);

  const primaryImg = imagePool.find(i => i.id === group.images[0]);

  return (
    <div className="product-card" style={{
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 12,
      minWidth: 300,
      maxWidth: 340,
      flexShrink: 0,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '12px 14px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}>
        {primaryImg?.url ? (
          <img src={primaryImg.url} alt="" style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
        ) : (
          <div style={{ width: 28, height: 28, borderRadius: 4, background: 'var(--bg3)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ImageIcon size={12} color="var(--text3)" />
          </div>
        )}
        {editingName ? (
          <input
            autoFocus
            type="text"
            value={group.name}
            onChange={e => renameProductGroup(group.id, e.target.value)}
            onBlur={() => setEditingName(false)}
            onKeyDown={e => e.key === 'Enter' && setEditingName(false)}
            style={{ flex: 1, fontSize: 14, fontFamily: 'Fraunces, serif', fontWeight: 600, padding: '2px 6px' }}
          />
        ) : (
          <div
            style={{ flex: 1, fontSize: 14, fontFamily: 'Fraunces, serif', fontWeight: 600, cursor: 'pointer' }}
            onClick={() => setEditingName(true)}
            title="Click to rename"
          >
            {group.name}
          </div>
        )}
        <span style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>
          {group.images.length + group.variants.reduce((s, v) => s + v.images.length, 0)} imgs
        </span>
        <button className="btn btn-icon btn-danger btn-sm" onClick={() => removeProductGroup(group.id)} title="Remove product">
          <Trash2 size={11} />
        </button>
      </div>

      {/* Main product images drop zone */}
      <div style={{ padding: '12px 14px' }}>
        <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', marginBottom: 6 }}>
          PRODUCT IMAGES
        </div>
        <DroppableZone
          id={`drop-group-${group.id}`}
          data={{ type: 'group', groupId: group.id, variantId: null }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minHeight: 72, padding: 6 }}
        >
          {group.images.map(imgId => (
            <DraggableThumb key={imgId} imageId={imgId} imagePool={imagePool} size={68} />
          ))}
          {group.images.length === 0 && (
            <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', alignSelf: 'center', paddingLeft: 4 }}>
              Drop images here · First = featured
            </div>
          )}
        </DroppableZone>
      </div>

      {/* Variants */}
      {group.variants.length > 0 && (
        <div style={{ padding: '0 14px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>
            VARIANTS ({group.variants.length})
          </div>
          {group.variants.map(v => (
            <VariantRow key={v.id} group={group} variant={v} imagePool={imagePool} />
          ))}
        </div>
      )}

      {/* Footer */}
      <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', marginTop: 'auto' }}>
        <button
          className="btn btn-ghost btn-sm w-full"
          onClick={() => addVariantToGroup(group.id)}
          style={{ fontSize: 11, justifyContent: 'center' }}
        >
          <Plus size={11} /> Add Variant
        </button>
      </div>
    </div>
  );
}

// ── Main board ────────────────────────────────────────────────────────

export default function Step2_Board() {
  const { imagePool, productGroups, addImages, removeImage, addProductGroup, assignImageToGroup, updateImageData, setCurrentStep } = useStore();

  const [activeImageId, setActiveImageId] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [cropQueue, setCropQueue] = useState([]); // [imageId, ...]
  const [pendingRatio, setPendingRatio] = useState(null); // set when "apply all" chosen
  const fileInputRef = useRef(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  // Unassigned images (in pool)
  const assignedIds = new Set(
    productGroups.flatMap(g => [
      ...g.images,
      ...g.variants.flatMap(v => v.images),
    ])
  );
  const poolImages = imagePool.filter(img => !assignedIds.has(img.id));

  async function handleFileInput(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const items = await processFiles(files);
    addImages(items);
    e.target.value = '';
  }

  const handleDrop = useCallback(async (e) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    const items = await processFiles(files);
    addImages(items);
  }, [addImages]);

  function openCrop(imageId) {
    setCropQueue([imageId]);
    setPendingRatio(null);
  }

  async function handleCropAll(ratio) {
    // Auto center-crop all pool images to chosen ratio without modal
    for (const img of imagePool) {
      await new Promise(resolve => {
        const el = new Image();
        el.onload = async () => {
          const src = centerCrop(el.naturalWidth, el.naturalHeight, ratio);
          const outW = ratio >= 1 ? OUTPUT_PX : Math.round(OUTPUT_PX * ratio);
          const outH = ratio >= 1 ? Math.round(OUTPUT_PX / ratio) : OUTPUT_PX;
          const result = await performCrop(img.url, src, { w: outW, h: outH });
          updateImageData(img.id, result);
          resolve();
        };
        el.src = img.url;
      });
    }
  }

  async function handleCropConfirm(imageId, result, applyAllRatio) {
    updateImageData(imageId, result);

    if (applyAllRatio !== null) {
      // Center-crop all remaining images (those not yet in cropQueue) automatically
      const remaining = imagePool.filter(img => img.id !== imageId && !cropQueue.slice(1).includes(img.id));
      for (const img of remaining) {
        await new Promise(resolve => {
          const el = new Image();
          el.onload = async () => {
            const src = centerCrop(el.naturalWidth, el.naturalHeight, applyAllRatio);
            const outW = applyAllRatio >= 1 ? OUTPUT_PX : Math.round(OUTPUT_PX * applyAllRatio);
            const outH = applyAllRatio >= 1 ? Math.round(OUTPUT_PX / applyAllRatio) : OUTPUT_PX;
            const res = await performCrop(img.url, src, { w: outW, h: outH });
            updateImageData(img.id, res);
            resolve();
          };
          el.src = img.url;
        });
      }
      setCropQueue([]);
    } else {
      // Advance to next in queue
      setCropQueue(q => q.slice(1));
    }
  }

  function handleCropSkip() {
    setCropQueue(q => q.slice(1));
  }

  function handleDragEnd({ active, over }) {
    setActiveImageId(null);
    if (!over || !active.data.current?.imageId) return;

    const imageId = active.data.current.imageId;
    const dest = over.data.current;
    if (!dest) return;

    if (dest.type === 'group') {
      assignImageToGroup(imageId, dest.groupId, null);
    } else if (dest.type === 'variant') {
      assignImageToGroup(imageId, dest.groupId, dest.variantId);
    }
  }

  const activeImg = activeImageId ? imagePool.find(i => i.id === activeImageId) : null;
  const canContinue = productGroups.length > 0 && productGroups.some(g => g.images.length > 0 || g.variants.some(v => v.images.length > 0));

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <DndContext
        sensors={sensors}
        onDragStart={({ active }) => setActiveImageId(active.data.current?.imageId)}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveImageId(null)}
      >
        {/* Image pool */}
        <div
          className="s2-pool"
          style={{
            background: 'var(--bg2)',
            borderBottom: '1px solid var(--border)',
            padding: '14px 24px',
            flexShrink: 0,
          }}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
          onDrop={handleDrop}
        >
          <div className="flex items-center justify-between s2-poolhead" style={{ marginBottom: 10 }}>
            <div>
              <div className="font-syne" style={{ fontWeight: 700, fontSize: 14 }}>Image Pool</div>
              <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 1 }}>
                {imagePool.length} total · {poolImages.length} unassigned · drag to product cards below
              </div>
            </div>
            <div className="flex items-center gap-2 s2-poolactions">
              {poolImages.length > 0 && productGroups.length > 0 && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    const lastGroup = productGroups[productGroups.length - 1];
                    poolImages.forEach(img => assignImageToGroup(img.id, lastGroup.id, null));
                  }}
                >
                  <ArrowRight size={11} /> Assign all to last product
                </button>
              )}
              {imagePool.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setCropQueue(imagePool.map(i => i.id))}
                    title="Crop images one by one"
                  >
                    <Crop size={12} /> Crop All
                  </button>
                  <select
                    style={{
                      height: 30,
                      width: 'auto',
                      fontSize: 12,
                      fontWeight: 500,
                      fontFamily: 'var(--sans)',
                      color: 'var(--text2)',
                      WebkitAppearance: 'none',
                      MozAppearance: 'none',
                      appearance: 'none',
                      background: "var(--bg2) url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%236c655a' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\") no-repeat right 11px center",
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r)',
                      padding: '0 30px 0 11px',
                      cursor: 'pointer',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                    defaultValue=""
                    onChange={e => { if (e.target.value) { handleCropAll(parseFloat(e.target.value)); e.target.value = ''; } }}
                    title="Auto center-crop all images"
                  >
                    <option value="" disabled>Auto-crop…</option>
                    {RATIOS.map(r => <option key={r.label} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
              )}
              <button className="btn btn-accent btn-sm" onClick={() => fileInputRef.current?.click()}>
                <Plus size={13} /> Add Images
              </button>
              <input ref={fileInputRef} type="file" multiple accept="image/*" style={{ display: 'none' }} onChange={handleFileInput} />
            </div>
          </div>

          {imagePool.length === 0 ? (
            <div
              style={{
                border: '2px dashed var(--border2)',
                borderRadius: 10,
                padding: '24px',
                textAlign: 'center',
                cursor: 'pointer',
                color: 'var(--text3)',
                fontSize: 13,
              }}
              onClick={() => fileInputRef.current?.click()}
            >
              Drop images here or click Add Images · JPG, PNG, WEBP
            </div>
          ) : (
            <DroppableZone
              id="pool"
              data={{ type: 'pool' }}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                minHeight: 56,
                padding: 4,
              }}
            >
              {poolImages.map(img => (
                <DraggableThumb
                  key={img.id}
                  imageId={img.id}
                  imagePool={imagePool}
                  size={72}
                  onRemove={removeImage}
                  onCrop={openCrop}
                />
              ))}
              {poolImages.length === 0 && imagePool.length > 0 && (
                <div style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', padding: '8px 4px' }}>
                  All images assigned ✓
                </div>
              )}
            </DroppableZone>
          )}
        </div>

        {/* Product groups canvas */}
        <div className="s2-canvas" style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>
          {productGroups.length === 0 ? (
            <div className="empty-state">
              <div style={{ width: 48, height: 48, background: 'var(--bg3)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ImageIcon size={20} color="var(--text3)" />
              </div>
              <h3>No products yet</h3>
              <p>Click "New Product" to create product groups, then drag images from the pool above into each group.</p>
              <button className="btn btn-accent" onClick={addProductGroup}>
                <Plus size={14} /> New Product
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              {productGroups.map(group => (
                <ProductGroupCard key={group.id} group={group} imagePool={imagePool} />
              ))}
              <button
                onClick={addProductGroup}
                className="add-product-btn"
                style={{
                  width: 300,
                  minHeight: 160,
                  border: '2px dashed var(--border2)',
                  borderRadius: 12,
                  background: 'none',
                  color: 'var(--text3)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  transition: 'all 0.15s',
                  flexShrink: 0,
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border2)'; e.currentTarget.style.color = 'var(--text3)'; }}
              >
                <Plus size={20} />
                <span style={{ fontSize: 12, fontFamily: 'DM Mono, monospace' }}>New Product</span>
              </button>
            </div>
          )}
        </div>

        {/* DragOverlay */}
        <DragOverlay>
          {activeImg && (
            <div style={{
              width: 72, height: 72,
              borderRadius: 6,
              overflow: 'hidden',
              border: '2px solid var(--accent)',
              opacity: 0.95,
              boxShadow: 'var(--shadow-lg)',
            }}>
              <img src={activeImg.url} alt="" className="img-thumb" />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {/* Crop modal */}
      {cropQueue.length > 0 && (() => {
        const currentImg = imagePool.find(i => i.id === cropQueue[0]);
        if (!currentImg) { setCropQueue(q => q.slice(1)); return null; }
        return (
          <CropModal
            key={currentImg.id}
            image={currentImg}
            onConfirm={handleCropConfirm}
            onSkip={handleCropSkip}
            remaining={cropQueue.length - 1}
          />
        );
      })()}

      {/* Footer */}
      <div className="step-footer" style={{
        padding: '14px 24px',
        borderTop: '1px solid var(--border)',
        background: 'var(--bg2)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div className="footer-note" style={{ fontSize: 12, color: 'var(--text2)' }}>
          {productGroups.length} product{productGroups.length !== 1 ? 's' : ''} ·{' '}
          {productGroups.reduce((s, g) => s + g.variants.length, 0)} variant group{productGroups.reduce((s, g) => s + g.variants.length, 0) !== 1 ? 's' : ''}
        </div>
        <div className="flex gap-2 footer-actions">
          <button className="btn btn-ghost" onClick={() => setCurrentStep(1)}>← Back</button>
          <button className="btn btn-accent" disabled={!canContinue} onClick={() => setCurrentStep(3)}>
            Next — Upload to CDN →
          </button>
        </div>
      </div>
    </div>
  );
}
