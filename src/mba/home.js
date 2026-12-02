// Home (V2, design §7.2; plan Task 5): #/m/home, the MBA view's start page, by role.
//   1. one graphite key panel: a greeting, "What do you need to do?" and the role's four task tiles
//      (the first on the brand gradient); a tile appears only when the role may do the task;
//   2. Needs your attention: up to four items, each a count, a title, one line and one button;
//      "All clear" when every count is zero;
//   3. At a glance: collected this month, due this week, active plans, and the Full dashboard;
//   4. "First time here?": the tour card (Task 9, design §7.6): its button starts the one-minute
//      tour (src/ui/tour.js); once the tour is taken it offers "Take the tour again"; "Not now"
//      hides the card. Both are remembered in this browser until Reset demo.
// Counts come from src/core/home.js. The lists the attention buttons open use the same definitions
// and draw, from the helpers below, a removable chip naming the filter and the count of every row.
// Styles: styles/v2-home.css.
import { renderMbaLayout } from './layout.js';
import { h, btn, icon, formatPHP } from '../ui/kit.js';
import { TASKS_BY_ROLE, attentionItems, glance, greeting } from '../core/home.js';
import { tourFlags, setTourFlag, startTour } from '../ui/tour.js';

export function register(router, ctx) {
  router.on('/m/home', () => renderMbaLayout(ctx, renderHome(ctx), 'home'));
}

const count = (n) => n.toLocaleString('en-US');

function renderTasks(ctx, role) {
  const tasks = (TASKS_BY_ROLE[role] || []).filter((t) => !t.action || ctx.can(t.action));
  return h('ul', { class: 'home-tasks', testid: 'home-tasks', attrs: { 'aria-label': 'Tasks' } },
    tasks.map((t, i) => h('li', { class: 'home-tasks-item' },
      h('a', { href: t.href, class: ['home-task', { 'is-featured': i === 0 }], testid: `home-task-${t.id}` },
        icon(t.icon, { size: 28, cls: 'home-task-icon' }),
        h('strong', { class: 'home-task-label' }, t.label),
        h('span', { class: 'home-task-text' }, t.text)))));
}

function renderAttention(items) {
  const body = items.length
    ? h('ul', { class: 'home-attn-list' }, items.map((x, i) => h('li', { class: 'home-attn-item', testid: `attention-${x.id}` },
      h('span', { class: 'home-attn-n num', testid: `attention-${x.id}-count` }, count(x.count)),
      h('div', { class: 'home-attn-text' }, h('strong', {}, x.title), h('span', {}, x.text)),
      // One primary button per card (design §3): the first item's; the others are outlines.
      h('a', {
        href: x.href,
        class: ['btn', 'btn-sm', i === 0 ? 'btn-primary' : 'btn-secondary', 'home-attn-go'],
        testid: `attention-${x.id}-action`,
        attrs: { 'aria-label': `${x.action}: ${x.title}` },
      }, x.action))))
    : h('p', { class: 'home-all-clear', testid: 'home-all-clear' }, icon('check', { size: 20 }), 'All clear: nothing needs you right now.');
  return h('section', { class: 'card home-attn', testid: 'home-attention', attrs: { 'aria-labelledby': 'home-attn-title' } },
    h('h2', { class: 'home-h2', id: 'home-attn-title' }, 'Needs your attention'),
    body);
}

function renderGlance(state) {
  const g = glance(state);
  const row = (label, value, big = false) => h('div', { class: ['home-glance-row', { 'is-big': big }] }, h('dt', {}, label), h('dd', { class: 'num' }, value));
  return h('section', { class: 'card home-glance', testid: 'home-glance', attrs: { 'aria-labelledby': 'home-glance-title' } },
    h('h2', { class: 'home-h2', id: 'home-glance-title' }, 'At a glance'),
    h('dl', { class: 'home-glance-list' },
      row('Collected this month', formatPHP(g.collectedThisMonth), true),
      row('Due this week', formatPHP(g.dueThisWeek.amount)),
      row('Active plans', count(g.activePlans))),
    h('a', { href: '#/m/dashboard', class: 'btn btn-secondary home-glance-go', testid: 'home-full-dashboard' }, h('span', { class: 'btn-label' }, 'See full dashboard'), icon('chevronRight', { size: 18 })));
}

/** The tour card (design §7.2 item 4, §7.6): read from the browser's memory of the tour on every render. */
function renderTourCard(ctx) {
  const flags = tourFlags();
  if (flags.dismissed) return null;
  const again = flags.taken;
  return h('section', { class: 'home-tour', testid: 'home-tour-card', attrs: { 'aria-label': 'Tour' } },
    h('p', { class: 'home-tour-text' }, again
      ? [h('strong', {}, 'Want a refresher?'), ' Take the tour again: it takes about a minute.']
      : [h('strong', {}, 'First time here?'), ' Take a one-minute tour of the portal.']),
    h('div', { class: 'home-tour-actions' },
      btn(again ? 'Take the tour again' : 'Start the tour', { variant: 'secondary', icon: 'play', testid: 'home-tour-start', onClick: () => startTour(ctx) }),
      btn('Not now', {
        variant: 'ghost', testid: 'home-tour-dismiss',
        onClick: () => {
          setTourFlag('dismissed', true);
          ctx.rerender();
          // The button goes away with the card: keep keyboard focus on the page.
          requestAnimationFrame(() => document.querySelector('[data-testid="page-title"]')?.focus({ preventScroll: true }));
        },
      })));
}

function renderHome(ctx) {
  const state = ctx.store.get();
  const role = state.role;
  const hero = h('section', { class: 'gr-panel home-hero', attrs: { 'aria-labelledby': 'home-title' } },
    h('div', { class: 'home-hello', testid: 'home-greeting' },
      h('h1', { class: 'home-title', id: 'home-title', testid: 'page-title', attrs: { tabindex: '-1' } }, `${greeting(ctx.clock.DEMO_NOW)}. What do you need to do?`),
      h('p', { class: 'home-lead' }, 'Pick a task to get started.')),
    renderTasks(ctx, role));
  return h('div', { class: 'page page-home', testid: 'home' },
    hero,
    h('div', { class: 'home-row' }, renderAttention(attentionItems(state, role)), renderGlance(state)),
    renderTourCard(ctx));
}

// ------------------------------------------------------------------------------------------------
// The lists Home's attention buttons open (design §7.2): each shows a removable chip naming the
// filter (the item's title) and the count of every matching row, not the page size.

/**
 * The Home filter in a list's route query: query[key] when it is one of `allowed`, else null.
 * Arriving on the list with one (a route change, not a re-render) runs onArrive(id) first, so the
 * list's own filters and paging start clear and its rows are exactly the ones Home counted.
 */
export function homeFilter(ctx, query, { key = 'filter', allowed, onArrive = null }) {
  const id = query && allowed.includes(query[key]) ? query[key] : null;
  if (id && ctx.entering && onArrive) onArrive(id);
  return id;
}

/** The chip naming the filter; its × clears it (onClear) and opens the unfiltered list. */
export function filterChip(ctx, { title, clearHref, onClear = null }) {
  return h('span', { class: 'filter-chip', testid: 'filter-chip' },
    h('span', { class: 'filter-chip-label' }, title),
    h('button', {
      type: 'button', class: 'filter-chip-x', testid: 'filter-chip-remove',
      attrs: { 'aria-label': `Remove the filter: ${title}`, title: 'Remove the filter' },
      on: { click: () => { if (onClear) onClear(); ctx.router.go(clearHref); } },
    }, icon('x', { size: 16 })));
}

/** "97 borrowers": every row the list matches. */
export function listCount(n, one, many) {
  return h('span', { class: 'list-count num', testid: 'list-count' }, `${count(n)} ${n === 1 ? one : many}`);
}

/** The row above a list's table that holds the chip and the count. */
export const listFilterRow = (...children) => h('div', { class: 'list-filter' }, children);
