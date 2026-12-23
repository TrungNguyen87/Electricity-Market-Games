// GL.morph(rootEl, html) - a tiny, dependency-free DOM patcher.
//
// Parses `html` into a <template> and reconciles rootEl's children IN PLACE, so unchanged nodes are never
// recreated: running CSS animations/transitions keep going, focus + caret + scroll survive, and an <input>
// the player is dragging or typing in keeps its value.
//
// Matching rules (per parent):
//   1. an element with data-key (else id) matches the old sibling with the same key + tag (keyed lists can be re-ordered
//      with the minimum number of DOM moves); a keyed node never matches an unkeyed one;
//   2. otherwise by position + tag (a small look-ahead window tolerates an optional element appearing/disappearing);
//   3. nothing matched -> the node is created (document.importNode keeps the SVG namespace), leftovers are removed.
// Per-node rules:
//   - attributes are synced (namespaced ones such as xlink:href too); <use href> is verified after the update;
//   - text/comment nodes: nodeValue is synced only when it differs;
//   - <input>/<textarea>/<select>: the `value` is NOT touched while the control is document.activeElement, is being
//     pressed (:active - a dragged range slider), or the live node carries data-keep; `checked` is always synced
//     (the server is the truth) unless frozen;
//   - data-keep: when BOTH the live node and the new html carry data-keep the node is frozen (attributes AND subtree
//     untouched - use it for canvases, drag layers, third-party widgets). Give such nodes a data-key or id.
// Never put nodes into a morphed root from outside (they would be removed as leftovers); append overlays to <body>.
// <details open> is user state: the user's toggle is kept until the html's own `open` declaration CHANGES (render it from
// ctx.ui to drive it; to force a state change the node's data-key). Other attributes the USER changes on the live node
// (contenteditable text, element.style set by a drag) are reset to whatever the new html says: render them from ctx.ui, or
// mark the node data-keep.
(function () {
  const GL = (window.GL = window.GL || {});
  const KEEP = 'data-keep';
  const XLINK = 'http://www.w3.org/1999/xlink';
  const LOOKAHEAD = 4; // how many eligible old siblings an unkeyed node may skip to find its match

  const keyOf = (n) => {
    if (n.nodeType !== 1) return null;
    const k = n.getAttribute('data-key');
    if (k != null) return 'k:' + k;
    const id = n.getAttribute('id');
    return id ? 'i:' + id : null;
  };
  const sameKind = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || a.namespaceURI === b.namespaceURI);
  const isHtml = (n) => n.namespaceURI === 'http://www.w3.org/1999/xhtml';

  // <details>: the `open` state the LAST html declared (the live node may have been toggled by the user since)
  const declaredOpen = new WeakMap();
  function trackDetails(n) {
    if (n.nodeType !== 1) return;
    if (n.nodeName === 'DETAILS') declaredOpen.set(n, n.hasAttribute('open'));
    n.querySelectorAll && n.querySelectorAll('details').forEach((d) => declaredOpen.set(d, d.hasAttribute('open')));
  }

  function pressed(el) {
    try {
      return el.matches(':active');
    } catch {
      return false;
    }
  }
  // true while the user owns this control's value
  function ownedByUser(el) {
    return document.activeElement === el || pressed(el) || el.hasAttribute(KEEP);
  }

  // indexes (into seq) of a longest increasing subsequence of the non-negative values: those nodes need no DOM move
  function lisSet(seq) {
    const tails = [];
    const prev = new Array(seq.length).fill(-1);
    for (let i = 0; i < seq.length; i++) {
      const v = seq[i];
      if (v < 0) continue;
      let lo = 0;
      let hi = tails.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (seq[tails[mid]] < v) lo = mid + 1;
        else hi = mid;
      }
      if (lo > 0) prev[i] = tails[lo - 1];
      tails[lo] = i;
    }
    const out = new Set();
    let k = tails.length ? tails[tails.length - 1] : -1;
    while (k >= 0) {
      out.add(k);
      k = prev[k];
    }
    return out;
  }

  function syncAttrs(old, nw, skip) {
    const na = nw.attributes;
    for (let i = 0; i < na.length; i++) {
      const a = na[i];
      if (skip && skip(a.name)) continue;
      const ns = a.namespaceURI;
      const cur = ns ? old.getAttributeNS(ns, a.localName) : old.getAttribute(a.name);
      if (cur !== a.value) {
        if (ns) old.setAttributeNS(ns, a.name, a.value);
        else old.setAttribute(a.name, a.value);
      }
    }
    const oa = Array.from(old.attributes);
    for (let i = 0; i < oa.length; i++) {
      const a = oa[i];
      if (skip && skip(a.name)) continue;
      const ns = a.namespaceURI;
      const has = ns ? nw.hasAttributeNS(ns, a.localName) : nw.hasAttribute(a.name);
      if (!has) {
        if (ns) old.removeAttributeNS(ns, a.localName);
        else old.removeAttribute(a.name);
      }
    }
  }

  function patchNode(old, nw) {
    if (old.nodeType !== 1) {
      if (old.nodeValue !== nw.nodeValue) old.nodeValue = nw.nodeValue;
      return;
    }
    if (old.hasAttribute(KEEP) && nw.hasAttribute(KEEP)) return; // frozen
    if (!isHtml(old) && old.isEqualNode(nw)) return; // a (part of a) drawing that did not change: the browser sees that much faster than this script

    const tag = old.nodeName;
    const html = isHtml(old);
    const isInput = html && tag === 'INPUT';
    const isArea = html && tag === 'TEXTAREA';
    const isSelect = html && tag === 'SELECT';
    const userOwns = (isInput || isArea || isSelect) && ownedByUser(old);

    let skip = userOwns ? (name) => name === 'value' : null;
    if (html && tag === 'DETAILS') {
      const want = nw.hasAttribute('open');
      if (declaredOpen.get(old) === want) skip = (name) => name === 'open'; // unchanged declaration: the user's toggle stays
      declaredOpen.set(old, want);
    }
    syncAttrs(old, nw, skip);

    if (isInput) {
      const type = (old.getAttribute('type') || 'text').toLowerCase();
      if (type === 'checkbox' || type === 'radio') {
        const want = nw.hasAttribute('checked');
        if (old.checked !== want) old.checked = want;
      } else if (!userOwns && type !== 'file') {
        const want = nw.getAttribute('value');
        const val = want == null ? '' : want;
        if (old.value !== val) old.value = val;
      }
      return;
    }
    if (isArea) {
      if (!userOwns) {
        const want = nw.textContent;
        if (old.defaultValue !== want) old.defaultValue = want; // keeps the serialised DOM in step with the value
        if (old.value !== want) old.value = want;
      }
      return;
    }

    if (tag === 'use' || tag === 'USE') {
      // the shadow tree of <use> must follow href; some engines only react to xlink:href
      const want = nw.getAttribute('href') || nw.getAttributeNS(XLINK, 'href');
      if (want != null && old.href && old.href.baseVal !== want) old.setAttributeNS(XLINK, 'xlink:href', want);
    }

    patchChildren(old, nw);

    if (isSelect && !userOwns) {
      const opts = Array.from(nw.querySelectorAll('option'));
      if (old.multiple) {
        opts.forEach((o, i) => {
          const want = o.hasAttribute('selected');
          if (old.options[i] && old.options[i].selected !== want) old.options[i].selected = want;
        });
      } else {
        let idx = -1;
        opts.forEach((o, i) => {
          if (o.hasAttribute('selected')) idx = i;
        });
        if (idx < 0 && opts.length) idx = 0;
        if (old.selectedIndex !== idx) old.selectedIndex = idx;
      }
    }
  }

  function patchChildren(parent, src) {
    const oldNodes = Array.from(parent.childNodes);
    const newNodes = Array.from(src.childNodes);

    const keyed = new Map();
    for (const n of oldNodes) {
      const k = keyOf(n);
      if (k && !keyed.has(k)) keyed.set(k, n);
    }

    const used = new Set();
    const target = [];
    let cursor = 0;
    for (const nn of newNodes) {
      const k = keyOf(nn);
      let match = null;
      if (k) {
        const c = keyed.get(k);
        if (c && !used.has(c) && sameKind(c, nn)) match = c;
      } else {
        let seen = 0;
        for (let i = cursor; i < oldNodes.length && seen < LOOKAHEAD; i++) {
          const c = oldNodes[i];
          if (used.has(c) || keyOf(c)) continue;
          if (sameKind(c, nn)) {
            match = c;
            cursor = i + 1;
            break;
          }
          seen++;
        }
      }
      if (match) {
        used.add(match);
        patchNode(match, nn);
        target.push(match);
      } else {
        const fresh = document.importNode(nn, true);
        trackDetails(fresh);
        target.push(fresh);
      }
    }

    for (const n of oldNodes) if (!used.has(n)) parent.removeChild(n);

    // order: only nodes outside the longest already-ordered run are moved/inserted
    const cur = Array.from(parent.childNodes);
    let same = cur.length === target.length;
    for (let i = 0; same && i < cur.length; i++) if (cur[i] !== target[i]) same = false;
    if (same) return;
    const pos = new Map();
    cur.forEach((n, i) => pos.set(n, i));
    const stable = lisSet(target.map((n) => (pos.has(n) ? pos.get(n) : -1)));
    let ref = null;
    for (let i = target.length - 1; i >= 0; i--) {
      const n = target[i];
      if (!stable.has(i)) {
        // a moved node is detached for a moment: keep its own scroll offsets
        const scrolled = n.nodeType === 1 && n.isConnected && (n.scrollTop || n.scrollLeft);
        const st = scrolled ? [n.scrollTop, n.scrollLeft] : null;
        parent.insertBefore(n, ref);
        if (st) {
          n.scrollTop = st[0];
          n.scrollLeft = st[1];
        }
      }
      ref = n;
    }
  }

  GL.morph = function morph(root, html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html == null ? '' : String(html);

    // remember focus + caret + scroll so even a moved/replaced node cannot lose them
    const ae = document.activeElement;
    let sel = null;
    if (ae && ae !== document.body && root.contains(ae)) {
      try {
        if (typeof ae.selectionStart === 'number') sel = [ae.selectionStart, ae.selectionEnd, ae.selectionDirection];
      } catch {}
    }
    const sx = window.scrollX;
    const sy = window.scrollY;
    const rt = root.scrollTop;
    const rl = root.scrollLeft;

    try {
      patchChildren(root, tpl.content);
    } catch (err) {
      // never leave a phone/projector on a half-patched DOM (e.g. an engine that rejects an attribute name): replace instead
      console.error('[GL.morph] patch failed, replacing the content', err);
      root.textContent = '';
      root.appendChild(document.importNode(tpl.content, true));
    }

    if (ae && ae !== document.body && ae.isConnected && root.contains(ae) && document.activeElement !== ae) {
      try {
        ae.focus({ preventScroll: true });
        if (sel) ae.setSelectionRange(sel[0], sel[1], sel[2] || 'none');
      } catch {}
    }
    if (root.scrollTop !== rt) root.scrollTop = rt;
    if (root.scrollLeft !== rl) root.scrollLeft = rl;
    if (window.scrollY !== sy || window.scrollX !== sx) window.scrollTo(sx, sy);
    return root;
  };
})();
