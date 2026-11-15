// Fix-It Bazaar / Live / Cable views for Household + Producer (owner: bazaar). INTENTIONALLY EMPTY for now.
// The shell (player.js) resolves a renderer in this order:
//   1. GL.views.bazaar[roleKey][phase]   e.g. GL.views.bazaar.household.intraday(ctx)
//   2. GL.views.bazaar[phase]            one renderer for both roles (it can branch on ctx.role)
//   3. GL.views[roleKey][phase]          the role file (household.js / producer.js / guardian.js: legacy renderers today)
// where phase is 'intraday' | 'gopacs' | 'live' (lower case) and roleKey is 'household' | 'producer' | 'guardian'.
// A bazaar agent can therefore either fill GL.views.bazaar or simply overwrite GL.views.household.intraday etc.
(function () {
  const GL = window.GL;
  GL.views.bazaar = GL.views.bazaar || {};
})();
