// Stage layouts (1920x1080). The caption bar owns the bottom 150 px, the chip the top 60 px, so the apps live in y = 66 .. 915.
// A device is { id, kind:'host'|'phone', x, y, vw, vh, scale, label, bar?, hidden? }  (vw x vh = the iframe's CSS viewport,
// scale = how big it is shown; x, y = top-left of the device incl. its name tag).
//
// Outer sizes: host = vw*scale + 20 wide, vh*scale + 20 + 42 tall; phone = vw*scale + 26 wide, vh*scale + 28 + 42 (+44 with an address bar).

export const PHONE = { vw: 390, vh: 700 };
export const HOSTVP = { big: { vw: 1440, vh: 780 }, bar: { vw: 1380, vh: 740 }, mid: { vw: 1280, vh: 720 } };

export const host = (x, y, size = 'mid', scale = 1, label = 'Game Master: the big screen') => ({ id: 'host', kind: 'host', x, y, ...HOSTVP[size], scale, label });
export const phone = (id, x, y, scale, label, extra = {}) => ({ id, kind: 'phone', x, y, ...PHONE, scale, label, ...extra });

export const outer = (d) => ({
  w: Math.round(d.vw * d.scale) + (d.kind === 'host' ? 20 : 26),
  h: Math.round(d.vh * d.scale) + (d.kind === 'host' ? 20 : 28) + (d.label ? 42 : 0) + (d.bar ? 44 : 0),
});
