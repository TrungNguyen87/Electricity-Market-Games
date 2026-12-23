// GL.sfx - tiny WebAudio sound effects (owner: art).  No audio files: every sound is synthesised, short (<= ~1 s) and quiet.
//
//   GL.sfx.play('clack'|'coin'|'bell'|'click'|'alarm'|'whoosh'|'ding', {vol})  -> true if a sound was started, false otherwise
//   GL.sfx.muted          persisted in localStorage('gl.muted'); default ON (= not muted)
//   GL.sfx.toggle()       flip mute, returns the NEW muted state (unmuting answers with a click so you hear it works)
//   GL.sfx.setMuted(b)    explicit;  window dispatches a 'gl:sfx' CustomEvent {detail:{muted}} on every change
//   GL.sfx.available      false when the browser has no WebAudio -> every call is a safe no-op
//
// The AudioContext is created lazily on the first user gesture (browsers forbid it earlier and warn in the console).
// Calls before that gesture, while muted, or while the tab is hidden are silent no-ops - never exceptions.
(function () {
  const GL = (window.GL = window.GL || {});
  const sfx = (GL.sfx = GL.sfx || {});
  const KEY = 'gl.muted';
  const AC = window.AudioContext || window.webkitAudioContext;
  const MASTER = 0.42;

  function readMuted() {
    try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  function writeMuted(b) {
    try { localStorage.setItem(KEY, b ? '1' : '0'); } catch (e) { /* private mode: keep in memory only */ }
  }

  // ── tiny synth kit (works on a real or an Offline context, so the voices are testable) ──
  function noiseBuf(c) {
    if (c._glNoise) return c._glNoise;
    const n = Math.floor(c.sampleRate * 1.2);
    const b = c.createBuffer(1, n, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return (c._glNoise = b);
  }
  function envelope(g, t, att, dur, peak) {
    att = Math.min(att, dur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  // o: {t,dur,f,to,type,peak,att}
  function tone(c, out, o) {
    const g = c.createGain();
    envelope(g, o.t, o.att || 0.004, o.dur, o.peak);
    const os = c.createOscillator();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(o.f, o.t);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, o.t + o.dur);
    os.connect(g);
    g.connect(out);
    os.start(o.t);
    os.stop(o.t + o.dur + 0.03);
  }
  // o: {t,dur,f,to,q,ft,peak,att}
  function hiss(c, out, o) {
    const src = c.createBufferSource();
    src.buffer = noiseBuf(c);
    const f = c.createBiquadFilter();
    f.type = o.ft || 'bandpass';
    f.frequency.setValueAtTime(o.f, o.t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, o.t + o.dur);
    f.Q.value = o.q || 1;
    const g = c.createGain();
    envelope(g, o.t, o.att || 0.002, o.dur, o.peak);
    src.connect(f);
    f.connect(g);
    g.connect(out);
    src.start(o.t, Math.random() * 0.5);
    src.stop(o.t + o.dur + 0.03);
  }

  // ── the voices: (ctx, out, t0, vol) ──
  const VOICES = {
    // soft UI tick
    click(c, out, t, v) {
      tone(c, out, { t, dur: 0.04, f: 1700, to: 950, peak: 0.3 * v });
      hiss(c, out, { t, dur: 0.018, f: 3500, ft: 'highpass', peak: 0.1 * v });
    },
    // mechanical breaker: sharp snap + low thump, then the latch settling
    clack(c, out, t, v) {
      hiss(c, out, { t, dur: 0.035, f: 1900, q: 1.1, peak: 0.55 * v });
      tone(c, out, { t, dur: 0.1, f: 160, to: 52, peak: 0.55 * v });
      hiss(c, out, { t: t + 0.075, dur: 0.025, f: 2700, q: 1.4, peak: 0.3 * v });
      tone(c, out, { t: t + 0.075, dur: 0.05, f: 430, to: 300, type: 'triangle', peak: 0.16 * v });
    },
    // ka-ching: two bright pings and a shimmer
    coin(c, out, t, v) {
      tone(c, out, { t, dur: 0.12, f: 1568, type: 'triangle', peak: 0.26 * v });
      tone(c, out, { t: t + 0.07, dur: 0.3, f: 2093, type: 'triangle', peak: 0.26 * v });
      tone(c, out, { t: t + 0.07, dur: 0.2, f: 4186, peak: 0.06 * v });
    },
    // struck bell / stopwatch: inharmonic partials with different decays
    bell(c, out, t, v) {
      const base = 784;
      [[1, 0.34, 1.0], [2.76, 0.16, 0.65], [5.4, 0.08, 0.4], [8.93, 0.04, 0.25]].forEach((p) => tone(c, out, { t, dur: p[2], f: base * p[0], peak: p[1] * v, att: 0.003 }));
    },
    // two-tone warning, 4 short pulses
    alarm(c, out, t, v) {
      for (let i = 0; i < 4; i++) tone(c, out, { t: t + i * 0.16, dur: 0.14, f: i % 2 ? 760 : 570, type: 'triangle', peak: 0.24 * v, att: 0.008 });
    },
    // rising filtered noise sweep
    whoosh(c, out, t, v) {
      hiss(c, out, { t, dur: 0.4, f: 260, to: 2300, q: 0.7, peak: 0.34 * v, att: 0.14 });
    },
    // clean success ding
    ding(c, out, t, v) {
      tone(c, out, { t, dur: 0.55, f: 1318.5, peak: 0.3 * v, att: 0.003 });
      tone(c, out, { t, dur: 0.3, f: 2637, peak: 0.07 * v, att: 0.003 });
    },
    // electric breaker trip: sharp spark snap + power-down sag
    zap(c, out, t, v) {
      hiss(c, out, { t, dur: 0.14, f: 4200, ft: 'lowpass', peak: 0.34 * v });
      tone(c, out, { t, dur: 0.28, f: 340, to: 75, type: 'sawtooth', peak: 0.2 * v, att: 0.003 });
      tone(c, out, { t: t + 0.09, dur: 0.22, f: 180, to: 52, type: 'triangle', peak: 0.22 * v });
    },
    // short error / blocked buzz
    buzz(c, out, t, v) {
      tone(c, out, { t, dur: 0.11, f: 165, to: 140, type: 'sawtooth', peak: 0.24 * v, att: 0.004 });
      tone(c, out, { t: t + 0.12, dur: 0.12, f: 145, to: 120, type: 'sawtooth', peak: 0.22 * v, att: 0.004 });
    },
  };
  sfx.names = Object.keys(VOICES);
  sfx.available = !!AC;
  sfx.muted = readMuted();

  // ── context + gesture unlock ──
  let ctx = null;
  let master = null;
  let gesture = false;
  const lastAt = {};

  function graph(c) {
    const m = c.createGain();
    m.gain.value = MASTER;
    if (c.createDynamicsCompressor) {
      const comp = c.createDynamicsCompressor();
      m.connect(comp);
      comp.connect(c.destination);
    } else m.connect(c.destination);
    return m;
  }
  function ensure() {
    if (ctx || !AC) return ctx;
    try {
      ctx = new AC();
      master = graph(ctx);
    } catch (e) {
      ctx = null;
      sfx.available = false;
    }
    return ctx;
  }
  function onGesture() {
    gesture = true;
    const c = ensure();
    if (c && c.state === 'suspended') {
      try {
        const p = c.resume();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* ignore */ }
    }
    if (c && c.state === 'running') ['pointerdown', 'touchend', 'keydown', 'click'].forEach((n) => document.removeEventListener(n, onGesture, true));
  }
  if (AC && typeof document !== 'undefined') ['pointerdown', 'touchend', 'keydown', 'click'].forEach((n) => document.addEventListener(n, onGesture, { capture: true, passive: true }));

  sfx.unlock = onGesture;

  sfx.play = function (name, o) {
    try {
      if (sfx.muted || !AC || !VOICES[name] || document.hidden || !gesture) return false;
      const c = ensure();
      if (!c) return false;
      if (c.state !== 'running') {
        const p = c.resume();
        if (p && p.catch) p.catch(() => {});
        return false;
      }
      const now = performance.now();
      if (lastAt[name] && now - lastAt[name] < 45) return false; // never stack the same sound (coin floods)
      lastAt[name] = now;
      VOICES[name](c, master, c.currentTime + 0.005, Math.max(0, Math.min(1.5, (o && o.vol) == null ? 1 : o.vol)));
      return true;
    } catch (e) {
      return false;
    }
  };

  sfx.setMuted = function (b) {
    sfx.muted = !!b;
    writeMuted(sfx.muted);
    try { window.dispatchEvent(new CustomEvent('gl:sfx', { detail: { muted: sfx.muted } })); } catch (e) { /* ignore */ }
    return sfx.muted;
  };
  sfx.toggle = function () {
    sfx.setMuted(!sfx.muted);
    if (!sfx.muted) sfx.play('click');
    return sfx.muted;
  };

  // for tools (test/video): one voice as samples, without playing it, with {peak, rms, seconds} (peak must stay well below 1.0)
  sfx._render = function (name) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC || !VOICES[name]) return Promise.resolve(null);
    try {
      const rate = 44100;
      const c = new OAC(1, rate * 2, rate);
      const m = c.createGain();
      m.gain.value = MASTER;
      m.connect(c.destination);
      VOICES[name](c, m, 0.005, 1);
      return c.startRendering().then((buf) => {
        const d = buf.getChannelData(0);
        let peak = 0, sq = 0, last = 0;
        for (let i = 0; i < d.length; i++) {
          const a = Math.abs(d[i]);
          if (a > peak) peak = a;
          sq += d[i] * d[i];
          if (a > 0.002) last = i;
        }
        return { peak: +peak.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(4), seconds: +(last / rate).toFixed(2), rate, samples: d.slice(0, last + 1) };
      });
    } catch (e) {
      return Promise.resolve(null);
    }
  };
})();
