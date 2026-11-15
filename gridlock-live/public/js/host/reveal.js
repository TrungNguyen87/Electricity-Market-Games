// Host RESULTS stage (leaderboard today; curtain-pull card + concept cards later - the ONLY place real-world terms may appear).
// Registered into GL.host.stages.RESULTS (owner: reveal). Legacy renderer moved verbatim from host.js; (pub, H) -> html string.
(function () {
  const GL = window.GL;
  const { esc, eur, signed, ROLE } = GL;

  // legacy leaderboard; `final` = the FINAL screen (floor.js calls this until the podium exists)
  function legacyResults(pub, H, final) {
    const res = pub.results || {};
    const cols = Object.keys(ROLE).map((role) => {
      const list = Object.entries(res).map(([id, r]) => ({ id, ...r })).filter((r) => r.role === role && !(pub.actors.find((a) => a.id === r.id) || {}).co).sort((a, b) => b.stars - a.stars || b.net - a.net);
      return `<div class="card col"><h3 style="color:${ROLE[role].color}">${ROLE[role].icon} ${ROLE[role].name}s</h3>${list.map((r, i) => {
        const pl = pub.players.find((p) => p.id === r.id);
        return `<div class="row"><b>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'}</b><span class="grow">${esc(r.name)}</span><span class="stars" style="font-size:1.2rem;letter-spacing:0">${'⭐'.repeat(r.stars) || '–'}</span><b class="${r.net < 0 ? 'p-high' : 'p-low'}">${signed(r.net)}</b>${pl ? `<span class="mute">Σ ${signed(pl.total)}</span>` : ''}</div><div class="mute" style="font-size:.85rem">${esc(r.headline)}</div>`;
      }).join('') || '<div class="mute">–</div>'}</div>`;
    }).join('');
    const all = pub.players.filter((p) => !p.pending).slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const podium = `<div class="card"><h3>🏆 Overall (stars, then €)</h3><table class="board"><tbody>${all.map((p, i) => `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${ROLE[p.role].icon} ${esc(p.name)}</td><td class="num">⭐ ${p.stars}</td><td class="num">${signed(p.total)}</td></tr>`).join('')}</tbody></table></div>`;
    const grid = pub.level >= 2 ? `<div class="card row wrap"><b>🌍 Grid health</b><span class="pill">Blackouts: ${pub.guardian.blackouts}</span><span class="pill">Reserve & bounty spend: ${eur(pub.guardian.spent)}</span></div>` : '';
    return `${final ? '<div class="card center"><h1 style="font-size:3rem">🏁 Final results</h1></div>' : ''}<div class="buckets" style="grid-template-columns:repeat(3,1fr)">${cols}</div>${grid}${podium}${final || pub.phase !== 'RESULTS' ? '' : GL.host.buckets(pub, true)}`;
  }

  GL.host.legacyResults = legacyResults;
  GL.host.stages.RESULTS = (pub, H) => legacyResults(pub, H, false);
})();
