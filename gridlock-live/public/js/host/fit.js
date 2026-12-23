// One canvas for the big screen.
// The page is always laid out at least 1920 px wide and 1080 px high, and that picture is scaled to the window (css/host-board.css, section 1).
// So a small laptop, a beamer and a 4K screen all show the same page, and a layout has to be checked only once.
// Only a phone or a tablet that is held upright gets a page of its own that scrolls: <html class="is-narrow">.
// In the window of /demo (try it on one computer) small and complete is better than large and out of sight.
//   GL.fit = { z: the scale, narrow }
(function () {
  const GL = (window.GL = window.GL || {});
  const WIDE = 1920;
  const HIGH = 1080;
  const html = document.documentElement;
  const fit = (GL.fit = { z: 1, narrow: false });

  function measure() {
    const w = window.innerWidth || WIDE;
    const h = window.innerHeight || HIGH;
    fit.narrow = w < (GL.embed ? 640 : 900) || w < h * 1.1;
    fit.z = fit.narrow ? 1 : Math.min(h / HIGH, w / WIDE);
    html.classList.toggle('is-narrow', fit.narrow);
    html.style.setProperty('--z', fit.z);
  }
  measure();
  window.addEventListener('resize', measure);
})();
