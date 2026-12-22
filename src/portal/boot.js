// Starts the portal-only demo (V3, 2026-12-22): the borrower's side of V2 with its own landing page and
// no back office. Nothing is saved in the browser: the store runs in memory (storage: null).
// Entries: main.js (V3), v4.js (V4) and conceptA/B.js (redesign concepts); each passes its landing page.
// V4 also passes its MBA staff side (staff/staff.js); the others don't have one.

import { createStore } from '../core/store.js';
import { createRouter } from '../core/router.js';
import * as config from '../core/config.js';
import * as selectors from '../core/selectors.js';
import * as kit from '../ui/kit.js';
import { applyLook, getLook } from '../ui/look.js';
import { borrowerFrame } from '../shell/frame.js';
import { renderBorrower } from '../borrower/borrower.js';
import { renderInbox } from '../borrower/inbox.js';
import { openSupport } from '../borrower/parts.js';
import * as actions from './actions.js';
import { createDataFlow } from './dataFlow.js';
import { mountPortalShell, PORTAL_HEROES, intro } from './shell.js';

export function bootPortal({ landing, concept = null, header = null, credit = null, publicUrl = null, cleanHome = false, staff = null }) {
  const root = document.getElementById('app');
  if (!root) return;
  if (concept) document.documentElement.dataset.concept = concept;
  const store = createStore({ storage: null });
  const router = createRouter({ home: cleanHome ? '#/b' : null }); // cleanHome: the landing page has no #/b in its address
  // Links and QR codes that a real phone can open: this page's own address when it is hosted, otherwise the
  // published one (a phone cannot open a file on this computer).
  const base = /^https?:$/.test(window.location.protocol) ? window.location.origin + window.location.pathname : publicUrl;
  const ctx = {
    linkFor: base ? (token) => `${base}#/b/t/${token}` : null,
    credit, // an extra footer line: () → element
    header, // a concept's own header: ({lockup, help}) → element
    portal: true, // borrower screens word their demo notes for the portal-only build
    staff, // V4's MBA staff side: {owns, path, routes, onRoute, header}
    screens: { B0: landing },
    store, router, kit, actions, selectors, config, openSupport,
    heroes: PORTAL_HEROES,
    flow: createDataFlow(store, { records: !!staff }), // with a staff side the portal saves payment records
    rerender: () => {},
    get route() { return router.current(); },
  };

  const screen = () => borrowerFrame(renderBorrower(ctx));
  router.on('/b', screen);
  router.on('/b/t/:token', screen);
  router.on('/b/inbox', (params, query) => borrowerFrame(renderInbox(ctx, query || {})));
  staff?.routes(router, ctx);

  ctx.onRoute = (route) => {
    if (!route.handler) {
      router.go('#/b');
      return;
    }
    if (staff?.onRoute(ctx, route)) return;
    if (route.pattern === '/b/t/:token') {
      const b = store.get().borrower;
      if (b.token !== route.params.token || b.ref) actions.openByToken(store, route.params.token);
    }
  };
  ctx.renderRoute = (route) => ({
    view: staff?.owns(route) ? 'staff' : 'borrower',
    el: route.handler ? route.handler(route.params, route.query, route) : kit.h('div', { class: 'boot' }, 'Loading…'),
  });

  globalThis.__MBA__ = { store, router, ctx }; // for the e2e scenarios
  applyLook(getLook());
  mountPortalShell(ctx, root);
  intro();
  return ctx;
}
