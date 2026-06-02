import { useState, useEffect } from 'react';

// Subscribe to a CSS media query. SSR-safe and updates on viewport changes.
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = e => setMatches(e.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

// Single source of truth for the "stack everything" breakpoint, mirrored in index.css.
export function useIsMobile() {
  return useMediaQuery('(max-width: 768px)');
}
