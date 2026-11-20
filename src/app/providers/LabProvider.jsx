/**
 * LabProvider.jsx — Bridges the framework-free lab singleton with React Router.
 *
 * The lab keeps its own API (`lab.navigate`, `lab.refresh`) so features do
 * not need to know about routing internals, while React owns URL state.
 * Depending on this context (rather than importing the singleton) is what
 * keeps features decoupled from the concrete lab instance.
 */

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLab } from '../../lab.js';
import { pathFor } from '../routes.jsx';

const LabContext = createContext(null);

export function LabProvider({ children }) {
  const lab = getLab();
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    lab.navigate = sectionId => navigate(pathFor(sectionId));
  }, [lab, navigate]);

  useEffect(() => {
    const refresh = () => setVersion(value => value + 1);
    lab.refresh = refresh;
    const unsubscribe = lab.onChange(refresh);
    return () => {
      unsubscribe();
      if (lab.refresh === refresh) lab.refresh = () => {};
    };
  }, [lab]);

  const value = useMemo(
    () => ({
      lab,
      game: lab.game,
      profile: lab.profile,
      version,
      refresh: () => setVersion(current => current + 1),
    }),
    [lab, version],
  );

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

export function useLab() {
  const value = useContext(LabContext);
  if (!value) throw new Error('useLab must be used inside <LabProvider>');
  return value;
}
