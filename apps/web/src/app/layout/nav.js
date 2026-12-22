/**
 * nav.js — Pure navigation-model helpers for the app shell.
 *
 * The sidebar and the mobile drawer render the same section list; grouping and
 * filtering live here (not in a component) so the behaviour is easy to reason
 * about, reuse and test without a DOM.
 */

/**
 * Collapse a flat section list into ordered groups.
 * Sections sharing a group must already be adjacent (routes.jsx guarantees it).
 *
 * @param {Array<{ id: string, group: string }>} sections
 * @returns {Array<{ id: string, items: Array<object> }>}
 */
/**
 * Drop the sections the current visitor may not open. Admins see everything;
 * everyone else loses the staff-only entries (marked `adminOnly` in routes).
 *
 * @param {Array<object>} sections
 * @param {boolean} isAdmin
 * @returns {Array<object>}
 */
export function visibleSections(sections, isAdmin) {
  return isAdmin ? sections : sections.filter(section => !section.adminOnly);
}

export function groupSections(sections) {
  const groups = [];

  for (const section of sections) {
    const last = groups[groups.length - 1];
    if (last && last.id === section.group) {
      last.items.push(section);
    } else {
      groups.push({ id: section.group, items: [section] });
    }
  }

  return groups;
}

/**
 * Filter sections by a user query against their translated label, their
 * translated group name and their URL. An empty query returns every section.
 *
 * @param {Array<object>} sections
 * @param {string} query
 * @param {(key: string) => string} translate
 * @returns {Array<object>}
 */
export function filterSections(sections, query, translate) {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return sections;

  return sections.filter(section => {
    const haystack = [
      translate(section.labelKey),
      translate(`app.groups.${section.group}`),
      section.path,
    ]
      .join(' ')
      .toLocaleLowerCase();

    return haystack.includes(needle);
  });
}
