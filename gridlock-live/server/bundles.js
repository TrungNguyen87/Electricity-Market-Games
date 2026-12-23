// What a browser gets: the files behind every /bundle/ address, in loading order (each one is sent as a single file).
export const BUNDLES = {
  '/bundle/host.css': ['css/style.css', 'css/art.css', 'css/parts.css', 'css/host-board.css', 'css/host-floor.css', 'css/host-levels.css', 'css/reveal.css', 'css/host-demo.css'],
  '/bundle/host.js': ['js/common.js', 'js/content.js', 'js/morph.js', 'js/sfx.js', 'js/fx.js', 'js/art.js', 'js/parts.js', 'js/host/fit.js', 'js/host/monitor.js', 'js/host/desk.js', 'js/host/windows.js', 'js/host/board.js', 'js/host/floor.js', 'js/host/levels.js', 'js/host/reveal.js', 'js/host/demo.js', 'js/host/buttons.js', 'js/host/remote.js', 'js/host.js'],
  '/bundle/control.css': ['css/style.css', 'css/control.css'],
  '/bundle/control.js': ['js/common.js', 'js/content.js', 'js/morph.js', 'js/sfx.js', 'js/fx.js', 'js/art.js', 'js/parts.js', 'js/host/desk.js', 'js/host/reveal.js', 'js/host/monitor.js', 'js/host/windows.js', 'js/host/buttons.js', 'js/control.js'],
  '/bundle/player.css': ['css/style.css', 'css/art.css', 'css/parts.css', 'css/phone-common.css', 'css/house.css', 'css/yard.css', 'css/desk.css', 'css/levels.css', 'css/cards.css', 'css/tutorial.css'],
  '/bundle/player.js': ['js/common.js', 'js/content.js', 'js/morph.js', 'js/sfx.js', 'js/fx.js', 'js/art.js', 'js/parts.js', 'js/views/common.js', 'js/views/household.js', 'js/views/producer.js', 'js/views/guardian.js', 'js/views/cards.js', 'js/views/auction.js', 'js/views/balance.js', 'js/views/trade.js', 'js/views/race.js', 'js/views/tutorial.js', 'js/player.js'],
};
// The rules of the game, without the server. The host screen runs them in the browser for "Show a phone" (js/host/demo.js).
export const ENGINE = ['engine.js', 'rules.js', 'market.js', 'hems.js', 'cards.js', 'auction.js', 'balance.js', 'trade.js', 'race.js', 'results.js', 'random.js'];
