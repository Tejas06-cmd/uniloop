'use client';

import { useEffect, useState } from 'react';

const GLOW_OPTIONS: Array<[string, string, string]> = [
  ['', 'Default', '#fbfaf8'],
  ['purple', 'Purple glow', '#7c4dff'],
  ['red', 'Red glow', '#e23650'],
  ['green', 'Green glow', '#12a470'],
];

export function Themes() {
  const [glow, setGlow] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return localStorage.getItem('uniloop-glow') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (glow) {
      document.documentElement.setAttribute('data-glow', glow);
    } else {
      document.documentElement.removeAttribute('data-glow');
    }
    try {
      localStorage.setItem('uniloop-glow', glow);
    } catch {
      // Ignore storage errors
    }
  }, [glow]);

  return (
    <div className="swatches" role="group" aria-label="Theme">
      {GLOW_OPTIONS.map(([key, label, color]) => (
        <button
          key={label}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={glow === key}
          style={{ background: color }}
          onClick={() => setGlow(key)}
        />
      ))}
    </div>
  );
}
