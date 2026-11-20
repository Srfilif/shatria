/**
 * media.js — Live media-query hook with a jsdom-safe fallback.
 */

import { useEffect, useState } from 'react';

function readQuery(query) {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia) return window.matchMedia(query).matches;
  const max = /max-width:\s*(\d+)px/.exec(query);
  const min = /min-width:\s*(\d+)px/.exec(query);
  if (max) return window.innerWidth <= Number(max[1]);
  if (min) return window.innerWidth >= Number(min[1]);
  return false;
}

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => readQuery(query));

  useEffect(() => {
    if (!window.matchMedia) {
      const onResize = () => setMatches(readQuery(query));
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }
    const mql = window.matchMedia(query);
    const onChange = event => setMatches(event.matches);
    setMatches(mql.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [query]);

  return matches;
}
