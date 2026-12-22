/**
 * SidebarNav.jsx — Grouped, filterable, collapsible section navigation.
 *
 * Workspace-style sidebar: compact filter, quiet group headers, consistent
 * line icons and one clear active state. The mobile drawer passes `onNavigate`
 * so a pick closes the dialog; the desktop sidebar leaves it out. Global search
 * lives in the navbar; this field only filters the navigation list.
 */

import { useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../providers/AuthProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { SECTIONS } from '../routes.jsx';
import { filterSections, groupSections, visibleSections } from './nav.js';
import SectionIcon from './SectionIcon.jsx';

export default function SidebarNav({ onNavigate = null }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [closedGroups, setClosedGroups] = useState(() => new Set());

  const sections = useMemo(
    () => visibleSections(SECTIONS, user?.role === 'admin'),
    [user?.role],
  );
  const groups = useMemo(
    () => groupSections(filterSections(sections, query, t)),
    [sections, query, t],
  );

  const isSearching = query.trim().length > 0;

  const handleNavigate = () => {
    setQuery('');
    onNavigate?.();
  };

  const toggleGroup = groupId => {
    if (isSearching) return;
    setClosedGroups(current => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  return (
    <nav aria-label={t('app.sections')} className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="relative shrink-0">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          aria-label={t('app.filterSections')}
          placeholder={t('app.searchPlaceholder')}
          autoComplete="off"
          className="h-9 w-full rounded-xl border border-border/70 bg-background/60 pr-9 pl-9 text-[12.5px] text-foreground transition-all placeholder:text-muted focus:border-accent/50 focus:ring-2 focus:ring-accent/15 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t('app.clearSearch')}
            className="absolute top-1/2 right-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-foreground"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
        {groups.length ? (
          <ul className="flex flex-col">
            {groups.map((group, index) => {
              const isOpen = isSearching || !closedGroups.has(group.id);
              const listId = `nav-group-${group.id}`;

              return (
                <li key={group.id} className={index === 0 ? '' : 'mt-2'}>
                  <button
                    type="button"
                    data-nav-group
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? listId : undefined}
                    onClick={() => toggleGroup(group.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-muted uppercase transition-colors hover:text-foreground"
                  >
                    <span>{t(`app.groups.${group.id}`)}</span>
                    <ChevronIcon
                      className={`h-3 w-3 shrink-0 transition-transform duration-200 ${
                        isOpen ? '' : '-rotate-90'
                      }`}
                    />
                  </button>

                  {isOpen ? (
                    <ul id={listId} className="mt-0.5 flex flex-col gap-0.5">
                      {group.items.map(item => (
                        <li key={item.id}>
                          <NavItem item={item} onNavigate={handleNavigate} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-2 py-8 text-center text-xs text-muted">{t('app.noSections')}</p>
        )}
      </div>
    </nav>
  );
}

function NavItem({ item, onNavigate }) {
  const { t } = useI18n();

  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group relative flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium transition-colors ${
          isActive
            ? 'bg-accent/10 text-foreground'
            : 'text-muted hover:bg-surface hover:text-foreground'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span
              aria-hidden="true"
              className="absolute top-1/2 left-0 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent"
            />
          ) : null}
          <span
            className={`grid h-6 w-6 shrink-0 place-items-center rounded-md transition-colors ${
              isActive ? 'text-accent' : 'text-muted group-hover:text-foreground'
            }`}
          >
            <SectionIcon name={item.id} className="h-[17px] w-[17px]" />
          </span>
          <span className="truncate">{t(item.labelKey)}</span>
        </>
      )}
    </NavLink>
  );
}

function SearchIcon({ className }) {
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
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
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

function ChevronIcon({ className }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5 7.5l5 5 5-5" />
    </svg>
  );
}
