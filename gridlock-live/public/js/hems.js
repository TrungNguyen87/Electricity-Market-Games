// GL.hems - Home Energy Management System presets (owner: house). STUB created by the shell owner so the <script> never 404s.
// Contract: GL.hems.plan(strategy:'price'|'self'|'trader', {price:[4], soc0, fuseMax, current}) -> {ev:[a,b], laundry, bat:[4], hems:strategy}
// UMD: works in Node (module.exports) and in the browser (window.GL.hems). The house agent replaces this file.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.GL = root.GL || {};
    root.GL.hems = root.GL.hems || factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  return {};
});
