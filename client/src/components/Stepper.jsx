import React from 'react';
import useStore from '../store/useStore.js';

export default function Stepper({ steps, current }) {
  const { setCurrentStep } = useStore();

  // Allow clicking back on completed steps only
  function handleClick(n) {
    if (n < current) setCurrentStep(n);
  }

  return (
    <div className="stepper">
      {steps.map((step, i) => {
        const done   = step.n < current;
        const active = step.n === current;
        const state  = active ? 'is-active' : done ? 'is-done' : 'is-future';
        // the rail leading into this node is filled once we've reached it
        const connFilled = current >= step.n;

        return (
          <React.Fragment key={step.n}>
            {i > 0 && (
              <div className="step-conn" aria-hidden="true">
                <div className="step-conn-fill" style={{ width: connFilled ? '100%' : '0%' }} />
              </div>
            )}
            <button
              className={`step-item ${state}`}
              onClick={() => handleClick(step.n)}
              disabled={!done}
              title={done ? `Back to ${step.label}` : step.label}
            >
              <div className="step-node">
                {done ? (
                  <svg width="11" height="11" viewBox="0 0 10 10" fill="none">
                    <path className="step-check" d="M2 5l2.4 2.4L8 3" />
                  </svg>
                ) : (
                  <span className="step-num">{step.n}</span>
                )}
              </div>
              <span className="step-label">{step.label}</span>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
