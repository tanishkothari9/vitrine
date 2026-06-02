import React, { useState, useEffect } from 'react';
import { FlaskConical } from 'lucide-react';
import useStore from './store/useStore.js';
import Stepper from './components/Stepper.jsx';
import Step1_Connect from './steps/Step1_Connect.jsx';
import Step2_Board from './steps/Step2_Board.jsx';
import Step3_Upload from './steps/Step3_Upload.jsx';
import Step4_DataEntry from './steps/Step4_DataEntry.jsx';
import Step5_Generate from './steps/Step5_Generate.jsx';
import Step6_Push from './steps/Step6_Push.jsx';

const STEPS = [
  { n: 1, label: 'Connect'   },
  { n: 2, label: 'Organise'  },
  { n: 3, label: 'Upload CDN'},
  { n: 4, label: 'Details'   },
  { n: 5, label: 'Generate'  },
  { n: 6, label: 'Publish'   },
];

function Splash({ leaving }) {
  return (
    <div className={`splash ${leaving ? 'is-leaving' : ''}`}>
      <div className="splash-mark">
        <img src="/logo.png" alt="" className="splash-logo" />
      </div>
      <div className="splash-word">Vitrine</div>
      <div className="splash-sub">Atelier · Bulk Studio</div>
      <div className="splash-bar"><span /></div>
    </div>
  );
}

export default function App() {
  const currentStep = useStore(s => s.currentStep);
  const sandbox = useStore(s => s.sandbox);
  const exitSandbox = useStore(s => s.exitSandbox);

  // Branded loading splash on first paint
  const [booting, setBooting] = useState(true);
  const [splashLeaving, setSplashLeaving] = useState(false);
  useEffect(() => {
    const t1 = setTimeout(() => setSplashLeaving(true), 1300);
    const t2 = setTimeout(() => setBooting(false), 1900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  return (
    <div className="app-shell" style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }}>
      {booting && <Splash leaving={splashLeaving} />}
      {/* Header */}
      <header className="app-header" style={{
        background: 'linear-gradient(180deg, var(--bg2), rgba(251,249,243,0.85))',
        borderBottom: '1px solid var(--border)',
        padding: '0 28px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 62,
        flexShrink: 0,
        backdropFilter: 'blur(8px)',
        zIndex: 10,
      }}>
        <div className="flex items-center gap-3 app-brand">
          <img
            src="/logo.png"
            alt="Vitrine"
            style={{
              width: 34, height: 34,
              borderRadius: 8,
              flexShrink: 0,
              objectFit: 'cover',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-sm)',
            }}
          />
          <div>
            <div className="font-syne" style={{ fontWeight: 700, fontSize: 23, lineHeight: 1, letterSpacing: '-0.02em' }}>Vitrine</div>
            <div className="font-mono" style={{ fontSize: 9, color: 'var(--text3)', marginTop: 4, letterSpacing: '0.18em', textTransform: 'uppercase' }}>Atelier · Bulk Studio</div>
          </div>
        </div>

        <Stepper steps={STEPS} current={currentStep} />

        {sandbox ? (
          <div className="flex items-center gap-2 app-actions" style={{ minWidth: 140, justifyContent: 'flex-end' }}>
            <span className="badge badge-accent" style={{ padding: '4px 9px', fontSize: 11 }}>
              <FlaskConical size={11} /> Sandbox
            </span>
            <button className="btn btn-ghost btn-sm" onClick={exitSandbox} style={{ fontSize: 11 }}>
              Exit demo
            </button>
          </div>
        ) : (
          <div className="app-actions app-spacer" style={{ width: 140 }} /> /* spacer to balance header */
        )}
      </header>

      {/* Step content — re-keyed so each step rises in */}
      <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div key={currentStep} className="view">
          {currentStep === 1 && <Step1_Connect />}
          {currentStep === 2 && <Step2_Board />}
          {currentStep === 3 && <Step3_Upload />}
          {currentStep === 4 && <Step4_DataEntry />}
          {currentStep === 5 && <Step5_Generate />}
          {currentStep === 6 && <Step6_Push />}
        </div>
      </main>
    </div>
  );
}
