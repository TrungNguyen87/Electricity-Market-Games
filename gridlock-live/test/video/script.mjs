// The story of the instruction video: what the voice says, and what happens in the real game at that moment.
//
// How to change it: every f.say('...') is one line in the picture and one sentence of the voice. **these words** are gold. Keep a line short (at most
// 100 letters), and show one thing at a time. Numbers come from server/rules.js, so they are always the numbers of the game.
// After a change:   npm test         plays the whole story without a browser (test/video.test.js) and says what does not work any more
//                   npm run video    makes the video again, see README.md in this folder
import { LEVELS, ORDER, levelNo } from '../../server/engine.js';
import { AUCTION, BANK, EMERGENCY_PRICE, FLAG_FEE, LIGHTS_OUT, MIN_PLAYERS, RACE } from '../../server/rules.js';
import { on, STARS } from './film.mjs';

const euro = (n) => `€${n.toLocaleString('en-US')}`;
const S4 = [0, 1, 2, 3];
const [NIGHT, , AFTERNOON, EVENING] = S4;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];

/** The chapter of a level: its number and its name are the ones of the game. */
const level = (id, text, play) => ({ id, kick: levelNo(id), title: LEVELS[id].name, text, play });

export const CHAPTERS = [
  {
    id: 'start', title: 'GridLock Live', text: 'How do you play?',
    async play(f) {
      await f.card(f.chapter, async () => {
        await f.room();
        await f.w.phone('sanne');
        await f.see('screen');
      });
      await f.say('This is a game about electricity. There is **one big screen** ...');
      await f.see('screen', 'sanne');
      await f.say('... and everybody plays on a **phone**. Scan the code, and write your name.', async () => {
        await f.ring('screen', '.hf-qrcard');
        await f.wait(1.4);
        await f.ring();
        await f.join('sanne');
      });
      await f.say('Now choose a role. A **home** uses power.', () => f.ring('sanne', on('role', { role: 'HOUSEHOLD' })));
      await f.say('A **producer** makes power. And a **Guardian** protects the grid.', async () => {
        await f.ring('sanne', on('role', { role: 'PRODUCER' }));
        await f.wait(2.2);
        await f.ring('sanne', on('role', { role: 'GUARDIAN' }));
      });
      await f.say(`You need at least **${WORDS[MIN_PLAYERS]} players**. Robots can take the empty chairs.`, async () => {
        await f.ring('screen', '.hf-roles');
        f.sit('Bram', 'PRODUCER');
        await f.wait(0.6);
        f.sit('Lotte', 'GUARDIAN');
        await f.wait(0.6);
        await f.everybody(0.5);
      });
      await f.say(`Everybody starts with **${euro(BANK.start)}**. At the end, the richest player wins.`, () => f.ring('sanne', '.cm-wallet'));
      await f.say(`There are **${WORDS[ORDER.length]} levels**, and every level is a new problem.`, () => f.ring('screen', '.hf-today'));
    },
  },

  level('market', 'Is power always the same price?', async (f) => {
    await f.card(f.chapter, async () => {
      await f.room({ level: 'market', pace: 3, stars: ['sanne', 'bram', 'lotte'] });
      f.playing = false;
      await f.skip('the first day', () => f.g.phase === 'PLAN');
      await f.see('screen');
    });
    await f.say('A day has four parts. And today, everybody **plans tomorrow**.', () => f.ring('screen', '.hb-skystrip'));
    await f.say('The town uses sun and wind first, and then gas. The **last brick** sets the price for everybody.', () => f.ring('screen', '.hb-towers'));
    await f.see('screen', 'sanne');
    await f.say('Sanne charges her car in the **Evening**, like everybody. That is expensive.', () => f.ring('sanne', '.house-tab.sk-3'));
    await f.say('The Afternoon is sunny and cheap. So she moves her **car**.', async () => {
      await f.tap('sanne', `.house-dock ${on('house:ev')}`);
      await f.tap('sanne', on('house:evMove', { from: EVENING }));
      await f.ring('sanne', '.house-tab.sk-2');
    });
    await f.say('But now **everybody** does that. And the Afternoon is not cheap any more!', async () => {
      await f.ring('screen', '.hb-towers');
      for (const name of ['Daan', 'Noor', 'Yusuf', 'Mila']) {
        f.play(name, { t: 'sched', ev0: AFTERNOON, ev1: AFTERNOON, laundry: EVENING, bat: [0, 0, 0, 0] });
        await f.wait(0.7);
      }
    });
    await f.see('screen', 'bram');
    await f.say('Bram decides how much **gas** stands ready. Too much costs him money. Too little, and the whole town pays more.', async () => {
      await f.wait(1);
      await f.tap('bram', on('yard:autofit'));
    });
    await f.see('screen', 'lotte');
    await f.say(`Lotte puts a **red flag** on the busiest part. Power is ${euro(FLAG_FEE)} more expensive there.`, async () => {
      const use = S4.map((s) => f.g.demandOf(s));
      await f.wait(1);
      await f.tap('lotte', on('desk:flag', { slot: use.indexOf(Math.max(...use)) }));
    });
    await f.see('screen', 'sanne');
    await f.say('Then the plan becomes real, and everybody gets the **bill**.', () => f.press());
    await f.card({ title: 'Day 2', text: 'Other weather, and a new helper' }, async () => {
      await f.skip('the second day', () => f.g.phase === 'PLAN');
      await f.see('screen', 'sanne');
    });
    await f.say('Her old plan **still stands**. But now she has a **HEMS**: a Home Energy Management System.', async () => {
      await f.wait(1.5);
      await f.tap('sanne', on('house:hems', { strategy: 'bill' }));
    });
    await f.say('It looks at the prices, and moves her car and her laundry **for her**.', () => f.ring('sanne', '.house-tabs'));
  }),

  level('auction', 'One number, and nobody can see it', async (f) => {
    // Sanne wants her dinner so much that her honest number always wins; and on the third evening the wind brings less than two bricks
    const fits = (day, seat) => day.worth(seat('sanne')) >= 130 && day.worth(seat('sanne')) <= 165 && day.wind === 1;
    await f.card(f.chapter, async () => {
      await f.room({ level: 'auction', pace: 2, fits });
      f.free('bram', 'lotte');
      await f.skip('the first evening', () => f.g.phase === 'BID');
      await f.see('screen');
    });
    const worth = () => f.day.worth(f.star('sanne'));
    await f.say('Look at the big screen now: it shows **nothing**. Everybody decides alone.', () => f.ring('screen', '.hl-envs'));
    await f.see('screen', 'sanne');
    await f.say(`Sanne wants power for dinner. To her, that is worth **${euro(worth())}**. It is a secret.`, () => f.ring('sanne', '.lv-tag'));
    const cheap = Math.round((worth() * 0.8) / 5) * 5;
    await f.say('She writes a lower number, and closes her envelope.', async () => {
      const by = cheap - f.day.start(f.star('sanne')).price;
      await f.tap('sanne', on('auction:dial', { what: 'price', step: 20 }), Math.floor(by / 20));
      await f.tap('sanne', on('auction:dial', { what: 'price', step: 5 }), (by % 20) / 5);
      await f.tap('sanne', on('auction:write'));
    });
    await f.until('everybody has written a number', () => f.day.everybodyReady());
    await f.see('screen');
    await f.press();
    await f.say('All envelopes open **together**. The highest numbers get the cheapest bricks.', () => f.ring('screen', '.pt-stairs'));
    await f.say('This evening every pair has its **own price**. The rest goes to the trader.', () => f.ring('screen', '.hl-facts'));
    await f.card({ title: 'The second evening', text: 'One price for everybody' }, async () => {
      await f.skip('the second evening', () => f.day.round === 1);
      f.play('Sanne', { t: 'act', kind: 'write', price: worth() });
      await f.until('all envelopes are open', () => f.day.stage === 'open');
      await f.see('screen', 'sanne');
    });
    await f.say('Now there is **one price for everybody**. Your number only decides if you are in.', () => f.ring('screen', '.pt-stairs'));
    const { price } = f.day.results[1];
    await f.say(`Sanne wrote **${euro(worth())}**. But she pays only **${euro(price)}**, like all the others.`, () => f.ring('sanne', '.lv-rows'));
    await f.card({ title: 'The third evening', text: 'Wind that nobody knows yet' }, async () => {
      f.hold('bram');
      f.free('sanne');
      await f.skip('the third evening', () => f.day.round === 2);
      await f.see('screen', 'bram');
    });
    await f.say('Now Bram can also sell **wind**. But nobody knows how hard it will blow.', async () => {
      await f.wait(1.2);
      await f.tap('bram', on('auction:wind', { n: 2 }));
      await f.tap('bram', on('auction:write'));
    });
    await f.until('all envelopes are open', () => f.day.stage === 'open');
    await f.see('screen');
    await f.wait(1.5);
    await f.press();
    await f.say(`Sold too much? Every brick of wind that does not come costs **${euro(AUCTION.missing)}**.`, () => f.ring('screen', '.hl-side'));
  }),

  level('balance', 'What if the weather is different?', async (f) => {
    // in the Night Bram misses bricks, and so does the whole country; the other producer starts one brick of gas. Sanne has a full battery, so she can
    // help for €60. At €80 there are enough homes, and not before
    const fits = (day, seat) => {
      const helpers = (price) => day.homes.filter((h) => day.tagOf(h) <= price).length;
      return day.dir < 0 && day.pos.get(seat('bram').id) <= -2 && day.tagOf(seat('sanne')) === 60 && helpers(60) < day.need - 1 && helpers(80) >= day.need - 1;
    };
    await f.card(f.chapter, async () => {
      await f.room({ level: 'balance', pace: 2, fits, habits: { PRODUCER: ['fair'], HOUSEHOLD: ['simple'] } });
      await f.skip('the Night', () => f.g.phase === 'LIVE');
      await f.see('screen');
    });
    const { unit, need } = f.day.view();
    await f.say(`Power is a **promise**. But the weather is different today, and ${need} bricks are **missing**.`, () => f.ring('screen', '.hl-dial'));
    await f.see('screen', 'bram');
    await f.say(`Bram can start gas now, for **${euro(unit)}** per brick. Or he waits for help. That can be cheaper!`, async () => {
      await f.wait(3);
      await f.tap('bram', on('balance:choose', { n: 0 }));
    });
    await f.until('the producers have chosen', () => !f.day.undecided().length);
    if (f.day.stage === 'own') await f.press();
    await f.see('screen', 'sanne');
    await f.say('Now the homes can help. Lotte, the Guardian, raises the price **step by step**.', async () => {
      await f.ring('screen', '.pt-ladder');
      await f.wait(3);
      if (f.day.stage === 'help' && f.day.price < 80) f.play('Lotte', { t: 'act', kind: 'price' });
    });
    await f.say(`${euro(f.day.price)}! That is good for Sanne. She gives a brick from her **battery**.`, async () => {
      await f.wait(1.2);
      await f.tap('sanne', on('balance:help'));
    });
    await f.until('there is enough help', () => f.day.stage === 'bill', 12);
    await f.see('screen');
    await f.say('Everybody who helped gets the last price. And who broke the promise **pays**.', () => f.ring('screen', '.hl-side'));
    await f.see('screen', 'sanne');
    await f.say('The battery of Sanne is **emptier** now. So the next time, she wants more for a brick.', () => f.ring('sanne', '.lv-say'));
    await f.card({ title: 'And if nobody helps?' }, async () => {
      f.people.habits = { ...f.people.habits, HOUSEHOLD: ['lazy'] };
      await f.skip('a part of the day that is too much for the emergency power', () => f.day.stage === 'help' && f.day.dir < 0 && f.day.left > f.day.emergencyLeft, 6);
      await f.see('screen');
    });
    await f.say(`Then the **lights go out**, and everybody loses **${euro(LIGHTS_OUT)}**. Also the people who did nothing wrong!`, async () => {
      await f.wait(0.6);
      if (f.day.stage === 'help') await f.press();
    });
  }),

  level('trade', 'Repair it before it is too late', async (f) => {
    const fits = (day, seat) => day.pos(seat('bram'), NIGHT) < 0; // in the Night Bram misses bricks
    await f.card(f.chapter, async () => {
      await f.room({ level: 'trade', pace: 2, fits });
      f.playing = false;
      await f.skip('the Night', () => f.g.phase === 'TRADE');
      await f.see('screen');
    });
    await f.say('Again the weather is different. But this time you **see it coming**, so you can trade.', () => f.ring('screen', '.hl-main'));
    await f.say('**Red** bricks are missing. **Green** bricks are left over. Find each other!', () => f.ring('screen', '.hl-col.is-now .hl-need'));
    await f.see('screen', 'sanne');
    await f.say('Sanne has a brick in her battery. She puts it on the board, for **€60**.', async () => {
      f.play('Daan', { t: 'act', kind: 'offer', slot: NIGHT, side: 'sell', price: 80 });
      await f.wait(1);
      await f.tap('sanne', on('trade:offer', { slot: NIGHT, side: 'sell', price: 60 }));
    });
    await f.see('screen', 'bram');
    await f.say('Bram misses bricks. One tap, and he buys the **cheapest** one.', async () => {
      await f.wait(1.2);
      await f.tap('bram', on('trade:take', { slot: NIGHT, side: 'buy' }));
    });
    f.playing = true;
    await f.see('screen');
    await f.say('But be quick. Every part of the day has a gate, and it **closes**.', async () => {
      await f.ring('screen', '.hl-col.is-now');
      await f.wait(2.6);
      await f.ring();
      await f.press();
    });
    await f.say(`Is a brick still missing then? It is repaired for you, for **${euro(EMERGENCY_PRICE)}**.`, () => f.ring('screen', '.hl-col.is-shut'));
    await f.see('screen', 'sanne');
    await f.say('And homes can play smart: buy a cheap brick now, and sell it for more **later**.', () => f.ring('sanne', '.lv-two'));
  }),

  level('race', 'One cable, and it is full', async (f) => {
    // the first race goes on until €80 at least, and it is not over before Sanne has tapped. And the evening is cold
    const hands = [['Daan'], ['Fatima'], ['Sanne', 'Noor', 'Yusuf']]; // who taps at the first, the second and the third price: three hands for the last two places
    const fits = (day) => {
      if (!(day.peak >= 3 && day.places === 3 && day.more && day.cold)) return false;
      // this is only a copy of the game: it plays the race of the story, to see if the dice choose Sanne
      let now = day.stageAt;
      day.places = 4;
      day.next(now);
      for (const names of hands) {
        for (const name of names) day.help(day.players.find((a) => a.name === name), now);
        day.tick(now += day.tapMs);
        day.tick(now += day.stepMs - day.tapMs);
      }
      return day.stage === 'result' && day.taken.some((x) => x.name === 'Sanne');
    };
    const [first, second, third] = RACE.prices.rush;
    await f.card(f.chapter, async () => {
      await f.room({ level: 'race', pace: 1.6, fits });
      f.playing = false;
      await f.skip('the first race', () => f.g.phase === 'RACE');
      await f.see('screen');
    });
    await f.say('All power for our region comes through **one cable**. At rush hour it is too full.', () => f.ring('screen', '.pt-region'));
    await f.see('screen', 'lotte');
    await f.say('Lotte opens a few **places** for helpers. How many does she need? Nobody knows exactly.', async () => {
      await f.wait(1.5);
      await f.tap('lotte', on('race:places', { step: 1 }));
    });
    await f.see('screen', 'sanne');
    await f.press();
    await f.say(`Go! The price goes up: ${euro(first)}, ${euro(second)}, ${euro(third)} ... But the places are **limited**.`, async () => {
      await f.ring('screen', '.hl-side');
      await f.wait(1);
      f.play(hands[0][0], { t: 'act', kind: 'help' });
      await f.until('the second price', () => f.day.step >= 1);
      await f.wait(0.6);
      f.play(hands[1][0], { t: 'act', kind: 'help' });
    });
    await f.say('Tap early, and you are in. Wait, and you get more. **Or nothing!**', async () => {
      await f.until('the price is good', () => f.day.stage !== 'race' || f.day.step >= 2);
      await f.tap('sanne', on('race:help'));
      for (const name of hands[2].slice(1)) f.play(name, { t: 'act', kind: 'help' });
    });
    await f.until('the race is over', () => f.day.stage === 'result');
    if (!f.day.taken.some((x) => x.name === 'Sanne')) throw new Error('the dice did not choose Sanne');
    await f.say('Too many hands at one price? Then the **dice** decide, not the fastest finger.', () => f.ring('screen', '.hl-now'));
    await f.say('A brick that you give now is **gone**. And the busy evening is still to come.', async () => {
      await f.ring('sanne', '.lv-bat');
      await f.wait(2.6);
      await f.ring('sanne', '.pt-plan');
    });
    await f.card({ title: 'Later that day' }, async () => {
      for (let i = 0; f.day.round < 2; i++) { // in both races of the Afternoon one brick is missing
        if (i > 20) throw new Error('the Evening never came');
        const n = f.day.stage === 'race' ? f.day.need - 1 : 0;
        for (const a of f.day.players.filter((x) => f.day.canTap(x)).slice(0, n)) f.play(a.name, { t: 'act', kind: 'help' });
        await f.press();
      }
      await f.see('screen');
    });
    await f.say('Too few people helped this Afternoon. So the cable is already **warm**.', () => f.ring('screen', '.pt-heat'));
    await f.say('Now it is Evening. Will it be calm, or **cold**? Nobody knows.', () => f.ring('screen', '.hl-side'));
    await f.press();
    await f.say('And everybody waits for a **better price** ...', () => f.ring('screen', '.hl-side'));
    await f.press();
    await f.say(`Too **hot**! The region goes **dark**, and everybody loses **${euro(LIGHTS_OUT)}**.`);
  }),

  {
    id: 'cards', kick: 'In every level', title: 'The secret cards', text: 'Do you play fair, or dirty?',
    async play(f) {
      await f.card(f.chapter, async () => {
        await f.room({ level: 'auction', cards: true });
        f.play('Daan', { t: 'card', card: 'dirty' });
        f.free('bram', 'lotte');
        await f.see('screen', 'sanne');
      });
      await f.say('In every level you choose one **secret card**. Nobody can see it.', () => f.tap('sanne', on('card:toggle')));
      await f.say('**Play fair**: no risk. And you share the fines of all the cheats.', () => f.ring('sanne', on('card:pick', { card: 'fair' })));
      await f.say('**Play dirty**: you get more money, if nobody finds out.', () => f.ring('sanne', on('card:pick', { card: 'dirty' })));
      await f.say('**Bet on the dark**: you win when the lights go out.', () => f.ring('sanne', on('card:pick', { card: 'generator' })));
      await f.card({ title: 'How much can the grid take?' }, async () => {
        await f.tap('sanne', on('card:pick', { card: 'fair' }));
        await f.tap('sanne', `.cd-sheet ${on('card:close')}`);
        await f.skip('the second evening', () => f.g.phase === 'BID' && f.day.round === 1, 8);
        await f.wait(5);
        await f.see('screen');
      });
      await f.say('A few dirty tricks are no problem for the grid. **One too many**, and it goes dark for everybody.', () => f.ring('screen', '.hl-grid'));
      await f.card({ title: 'The hunt', text: 'After every level' }, async () => {
        await f.skip('the hunt', () => f.g.phase === 'HUNT', 8);
        f.playing = false;
        await f.until('the Guardian may inspect somebody', () => f.w.now() > f.g.inspectAt);
        await f.see('screen', 'sanne');
      });
      const { cards } = f.g.L;
      const { id } = cards.suspects().find((x) => cards.tricksOf(x.id).length); // the cheat
      await f.say('Who played dirty? Look at the clues, and **point** at your suspect.', async () => {
        await f.wait(0.8);
        f.play('Noor', { t: 'point', id });
        await f.tap('sanne', on('card:point', { id }));
        f.play('Bram', { t: 'point', id: f.ids.sanne });
      });
      await f.say('The Guardian can **inspect** somebody. Is it true?', async () => {
        await f.wait(1.6);
        f.play('Lotte', { t: 'inspect', id });
      });
      if (cards.stage === 'point') await f.press();
      await f.see('screen');
      await f.say('Caught! The cheat gives everything back, and pays a **fine** too.', () => f.ring('screen', '.hl-now'));
      await f.card({ title: 'The podium', text: 'After the last level' }, async () => {
        f.finish();
        await f.see('screen');
      });
      await f.say('At the end all secret cards are open. And the **richest player** wins!');
    },
  },

  {
    id: 'master', title: 'For the game master', text: 'Two screens on your own computer',
    async play(f) {
      await f.card(f.chapter, async () => {
        await f.room({ master: 'screen' });
        for (const [name, role] of Object.values(STARS)) f.sit(name, role);
        await f.everybody();
        await f.see('screen');
      });
      await f.say('You can lead the game from your **own screen**.');
      await f.say('On your **phone**, when you like to walk around ...', () => f.ring('screen', on('remote:open')));
      await f.say('... or on the **same computer**: press this button.', () => f.tap('screen', on('windows:two')));
      await f.say('The laptop and the projector have to show **different pictures**. Here you read how.', () => f.ring('screen', '.hb-two ul'));
      await f.answer('screen');
      f.master = 'laptop';
      await f.w.opened('laptop');
      await f.see('laptop', 'screen');
      await f.say('Now there are two screens. The big one is for the **class**, on the projector ...', async () => {
        await f.ring('screen', '.hb-hint');
        await f.wait(2.6);
        await f.tap('screen', '.hb-hint [data-full]');
      });
      await f.say('... and this one is for **you**, on your laptop. It has all the buttons.');
      await f.say('The **big button** is always the next step.', async () => {
        await f.wait(0.6);
        await f.press();
      });
      await f.see('laptop');
      await f.say('Above it you can read what to **say** to the class.', () => f.ring('laptop', '.is-say'));
      await f.card({ title: 'During a level' }, async () => {
        await f.skip('the first evening of the second level', () => f.g.phase === 'BID', 11); // time enough for everybody to earn something: the podium comes at the end
        await f.until('some people are ready', () => f.day.env.size >= 4);
        f.playing = false;
        await f.see('laptop');
      });
      await f.say('You see who is ready, and who you can **help**.', () => f.ring('laptop', '.ct-card.is-now'));
      await f.say('You never have to turn around: here you read what the **class** sees.', () => f.ring('laptop', '.ct-card.is-wall'));
      await f.say('And in the Blind Auction, only **you** can look in the envelopes.', async () => {
        await f.wait(0.8);
        await f.tap('laptop', on('desk:look'));
      });
      await f.say('Is the lesson over soon? Go to the **podium**, at any moment.', async () => {
        await f.tap('laptop', '[data-key="more"] summary');
        await f.wait(0.5);
        await f.tap('laptop', on('finish'));
        await f.wait(0.5);
        await f.answer('laptop');
      });
      await f.say('Does the next class come in? One press, and you choose **another class**.', async () => {
        await f.wait(1.2);
        await f.tap('laptop', on('reset'));
        await f.ring('laptop', '[data-choice="h:class"]');
      });
      await f.see('screen');
      await f.say('That is all. Have fun, and keep the **lights on**!');
    },
  },
];
