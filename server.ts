// The start in the root of the repository: `npm run dev`, `npm start` and Google AI Studio.
//
// The game itself (the pages, the rooms, the rules and the connection with the phones) is gridlock-live/server/server.js. This file starts it, and adds:
//   /          on a computer: the demo page, with the big screen and a phone in one window. A phone gets the page of a player, as always.
//   /classic   the first prototype (src/), for one player. The game also runs when that one can not start.
// Please keep it this small. There was a complete second server here once. It did not know about new things in the game, and then no page worked any more.
import path from 'node:path';
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { server } from './gridlock-live/server/server.js'; // from here on the game runs, on PORT (3000)

type Page = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PRODUCTION = process.env.NODE_ENV === 'production';
const CLASSIC = PRODUCTION ? /^\/(classic|assets)(\/|$)/ : /^\/classic(\/|$)/; // when it is built, the prototype keeps its files in /assets
const PLAYER = ['room', 'slot', 'phone', 'sim', 'embed']; // with one of these in the address, / is the page of a player on a computer too

const isPhone = (req: IncomingMessage, query: string) =>
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(req.headers['user-agent'] || '') || PLAYER.some((name) => new URLSearchParams(query).has(name));

async function prototype(): Promise<Page> {
  if (PRODUCTION) {
    const { default: express } = await import('express');
    const files = express.static(path.join(ROOT, 'dist')); // made by `npm run build`
    return express().use('/classic', files).use(files) as unknown as Page;
  }
  const { createServer } = await import('vite');
  return (await createServer({ base: '/classic/', server: { middlewareMode: true }, appType: 'spa' })).middlewares;
}

let classic: Page | null = null;
prototype().then((page) => (classic = page), (error) => console.error(`  The old prototype (/classic) can not start: ${error.message}`));

const game = server.listeners('request')[0] as RequestListener;
server.removeListener('request', game);
server.on('request', (req: IncomingMessage, res: ServerResponse) => {
  const [page, query = ''] = (req.url || '/').split('?');
  if (classic && CLASSIC.test(page)) return classic(req, res, () => game(req, res));
  if (page === '/' && !isPhone(req, query)) req.url = '/demo';
  game(req, res);
});
