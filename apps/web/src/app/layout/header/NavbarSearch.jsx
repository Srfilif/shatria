/**
 * NavbarSearch.jsx — Global section search for the navbar.
 *
 * Desktop renders an inline combobox; mobile renders an icon that opens a panel
 * under the header with the same field and results. Arrow keys move the active
 * option, Enter navigates, Escape closes and `/` or Ctrl/Cmd+K focuses it.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useI18n } from '../../../shared/i18n/LocaleContext.jsx';
import { SECTIONS } from '../../routes.jsx';
import { filterSections, groupSections, visibleSections } from '../nav.js';
import SectionIcon from '../SectionIcon.jsx';
import HeaderIconButton from './HeaderIconButton.jsx';
import { SearchIcon } from './icons.jsx';

const RESULTS_ID = 'navbar-search-results';
const optionId = sectionId => `navbar-search-option-${sectionId}`;

export default function NavbarSearch({ isMobile }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const sections = useMemo(
    () => visibleSections(SECTIONS, user?.role === 'admin'),
    [user?.role],
  );
  const results = useMemo(
    () => filterSections(sections, query, t),
    [sections, query, t],
  );
  const groups = useMemo(() => groupSections(results), [results]);
  const activeId = results[activeIndex]?.id;

  // A route change means a pick (or any other navigation) — reset the panel.
  useEffect(() => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
  }, [location.pathname]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (isMobile && open) inputRef.current?.focus();
  }, [isMobile, open]);

  // Close when the pointer lands outside the field and its results.
  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Global shortcut: `/` or Ctrl/Cmd+K, ignored while typing or in a dialog.
  useEffect(() => {
    const onKeyDown = event => {
      const target = event.target;
      const isTyping =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      const isShortcut =
        (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) ||
        event.key === '/';

      if (isTyping || !isShortcut || document.querySelector('[role="dialog"]')) return;

      event.preventDefault();
      setOpen(true);
      if (!isMobile) inputRef.current?.focus();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobile]);

  const selectSection = section => {
    setOpen(false);
    setQuery('');
    navigate(section.path);
  };

  const handleKeyDown = event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(index => Math.min(index + 1, Math.max(results.length - 1, 0)));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(index => Math.max(index - 1, 0));
      return;
    }

    if (event.key === 'Enter' && open && results[activeIndex]) {
      event.preventDefault();
      selectSection(results[activeIndex]);
      return;
    }

    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const field = (
    <SearchField
      inputRef={inputRef}
      query={query}
      open={open}
      activeId={activeId}
      onChange={value => {
        setQuery(value);
        setOpen(true);
      }}
      onFocus={() => setOpen(true)}
      onKeyDown={handleKeyDown}
      className="w-[clamp(15rem,25vw,20rem)]"
      onClear={() => {
        setQuery('');
        setOpen(true);
        inputRef.current?.focus();
      }}
    />
  );

  const panel = open ? (
    <ResultsPanel
      groups={groups}
      results={results}
      activeIndex={activeIndex}
      onHover={setActiveIndex}
      onSelect={selectSection}
      className={
        isMobile
          ? 'mt-2 max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-xl border border-border/70 bg-surface p-1 shadow-2xl'
          : 'absolute top-[calc(100%+4px)] right-0 left-0 z-50 max-h-[min(70vh,26rem)] overflow-y-auto rounded-xl border border-border/70 bg-surface p-1 shadow-2xl'
      }
    />
  ) : null;

  if (isMobile) {
    return (
      <div ref={rootRef} className="contents">
        <HeaderIconButton
          label={t('app.searchSections')}
          onClick={() => setOpen(value => !value)}
          aria-expanded={open}
        >
          <SearchIcon className="h-[18px] w-[18px]" />
        </HeaderIconButton>

        {open ? (
          <div className="fixed inset-x-0 top-14 z-50 border-b border-border/70 bg-background/95 p-3 shadow-2xl backdrop-blur-xl">
            {field}
            {panel}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    // The anchor is as tall as the header row, so the results panel opens just
    // under the header's bottom border at every desktop width instead of
    // overlapping it from the field's own baseline.
    <div ref={rootRef} className="relative flex h-14 items-center">
      {field}
      {panel}
    </div>
  );
}

function SearchField({ inputRef, query, open, activeId, onChange, onFocus, onKeyDown, onClear, className = '' }) {
  const { t } = useI18n();

  return (
    <div className={`relative ${className}`}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={t('app.searchSections')}
        aria-expanded={open}
        aria-controls={open ? RESULTS_ID : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && activeId ? optionId(activeId) : undefined}
        placeholder={t('app.searchPlaceholder')}
        value={query}
        onChange={event => onChange(event.target.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        autoComplete="off"
        className="h-9 w-full rounded-xl border border-border/70 bg-surface/60 pr-9 pl-9 text-[12.5px] text-foreground transition-all placeholder:text-muted focus:border-accent/50 focus:ring-2 focus:ring-accent/15 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
      />
      {query ? (
        <button
          type="button"
          onClick={onClear}
          aria-label={t('app.clearSearch')}
          className="absolute top-1/2 right-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-background hover:text-foreground"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      ) : (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-border/70 bg-background/60 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted"
        >
          /
        </kbd>
      )}
    </div>
  );
}

function ResultsPanel({ groups, results, activeIndex, onHover, onSelect, className }) {
  const { t } = useI18n();

  if (!results.length) {
    return (
      <div id={RESULTS_ID} role="listbox" aria-label={t('app.searchSections')} className={className}>
        <p className="px-3 py-6 text-center text-xs text-muted">{t('app.noSections')}</p>
      </div>
    );
  }

  return (
    <div id={RESULTS_ID} role="listbox" aria-label={t('app.searchSections')} className={className}>
      {groups.map(group => (
        <div key={group.id} role="presentation">
          <p className="px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            {t(`app.groups.${group.id}`)}
          </p>
          {group.items.map(item => {
            const index = results.indexOf(item);
            const isActive = index === activeIndex;

            return (
              <button
                key={item.id}
                id={optionId(item.id)}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isActive}
                onMouseEnter={() => onHover(index)}
                onClick={() => onSelect(item)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${
                  isActive ? 'bg-surface text-foreground' : 'text-muted hover:bg-surface hover:text-foreground'
                }`}
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-background/60">
                  <SectionIcon name={item.id} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">{t(item.labelKey)}</span>
                  <span className="block text-[10px] tracking-wide text-muted">
                    {t(`app.groups.${item.group}`)}
                  </span>
                </span>
                {isActive ? <span className="text-[10px] text-muted">↵</span> : null}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function CloseIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
