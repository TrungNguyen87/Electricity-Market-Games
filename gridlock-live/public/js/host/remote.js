// The game master can lead the game from another screen: a phone, a tablet, or a second window. This is the side of the big screen: connect that device,
// and take the buttons back. (The other side is js/control.js; the server keeps the keys.)
//
// Why a number: the address of the control screen stands on the projector, so every student can open it. A device that opens it only shows a number.
// It gets the buttons when somebody types that number here.
(function () {
  const GL = window.GL;
  const { esc } = GL;
  const HERE = '🪟 In a window on this computer';

  function connect(H) {
    const url = `${H.joinBase}/control/${H.code}`;
    GL.hostApp.dialog({
      title: '🎛️ Your own screen to lead the game',
      body: `<div class="hb-connect"><img alt="QR code of the control screen" src="/api/qr?text=${encodeURIComponent(url)}">
        <ol><li>Scan this with your phone or tablet, or open <b>${esc(url.replace(/^https?:\/\//, ''))}</b></li><li>It shows a number. Type that number here:</li></ol></div>`,
      inputDefault: '', input: 'inputmode="numeric" maxlength="4" placeholder="4 digits"', confirmLabel: 'Connect', choices: [HERE],
      onConfirm: (x) => {
        if (x === HERE) window.open('/control', 'gridlock-control'); // the same browser: it knows this room already, so no number
        else if (String(x).trim()) H.send({ t: 'h:connect', number: String(x) });
      },
    });
  }

  Object.assign(GL.host.actions, {
    'remote:open': { click: (d, H) => connect(H) },
    'remote:stop': { click: (d, H) => void H.send({ t: 'h:disconnect' }) },
    'remote:here': { click: (d, H) => void (H.here = !H.here) },
  });
})();
