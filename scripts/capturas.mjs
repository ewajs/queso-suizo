// Capturas de referencia: docs/capturas/<dispositivo>/<escena>.png, las que usa el README.
//
//   npm run capturas                    todas
//   npm run capturas -- tablero chip    solo esas escenas
//   npm run capturas -- --out docs/capturas/prs/23 tablero
//                                       en otra carpeta (las de un PR)
//
// Levanta site/ en un servidor local y la maneja con Playwright (dependencia de
// desarrollo: no la usan ni los tests ni las Actions). Cada escena arma su partida con
// las reglas de verdad (`reduce()` de game.js), la deja guardada en localStorage como si
// ya se viniera jugando y recién ahí abre la página; `run`, si está, toca lo que haga falta
// para dejar la pantalla como tiene que salir. Para sumar una escena, agregala a SCENES.

import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices, request } from 'playwright';
import { createInitialState, reduce } from '../site/js/game.js';
import { save } from '../site/js/storage.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = join(ROOT, 'site');

// Tamaños de uso normal, no los casos extremos (esos se prueban aparte).
const DEVICES = {
  iphone: { ...devices['iPhone 15'], viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 },
  samsung: { ...devices['Galaxy S24'], deviceScaleFactor: 2 },
};

// Lo que las escenas tocan en la página. Si cambia el markup, se ajusta acá.
const SELECTORS = {
  closeRound: '[data-action="closeRound"]', // anotar la mano cargada
  toast: '#toast.show',                     // el aviso de la mano anotada
  winner: '#winner.open',                   // el cartel de ganador
  openSettings: '#open-settings',
  settingsOpen: '#settings.open',
  tabOptions: '#tab-options',
};

const FOUR = ['Juan', 'Pedro', 'Ana', 'Sofi'];
const FIVE = [...FOUR, 'Leo'];

// Cómo terminó cada mano, del primero al último (los jugadores, desde 0, en orden de la
// mesa). De a 4, 8 manos: Ana 26, Juan 20, Pedro 17 y Sofi 17, sobre 40.
const EIGHT_ROUNDS = [
  [2, 0, 3, 1], [0, 2, 1, 3], [3, 2, 0, 1], [2, 1, 0, 3],
  [1, 3, 2, 0], [2, 0, 1, 3], [0, 3, 2, 1], [2, 1, 3, 0],
];
// Tres más: Ana queda en 37 y Juan en 29; si Ana sale primera, gana.
const ALMOST_OVER = [...EIGHT_ROUNDS, [2, 0, 1, 3], [0, 2, 3, 1], [2, 3, 0, 1]];
// De a 5, 6 manos, sobre 50.
const FIVE_ROUNDS = [
  [4, 2, 0, 1, 3], [2, 4, 1, 3, 0], [0, 4, 2, 3, 1],
  [4, 1, 2, 0, 3], [3, 4, 0, 2, 1], [2, 0, 4, 1, 3],
];

// Una partida jugada con las reglas de verdad: las manos anotadas, después los toques de la
// mano que se está cargando, y las ganadas de partidas anteriores (para que no estén en 0).
function game({ names = FOUR, rounds = EIGHT_ROUNDS, ranking = [], wins = [1, 0, 2, 0, 0], options = {} } = {}) {
  let state = createInitialState(names);
  for (const [option, value] of Object.entries(options)) state = reduce(state, { type: 'setOption', option, value });
  for (const order of rounds) {
    for (const player of order.slice(0, -1)) state = reduce(state, { type: 'rank', player });
    state = reduce(state, { type: 'closeRound' });
  }
  for (const player of ranking) state = reduce(state, { type: 'rank', player });
  if (state.rounds.length !== rounds.length) throw new Error('Una mano de la escena no se pudo anotar');
  return { ...state, players: state.players.map((player, i) => ({ ...player, wins: player.wins + (wins[i] ?? 0) })) };
}

const SCENES = [
  { name: 'tablero', state: game() },
  {
    name: 'carga', // la mano a medio cargar: Pedro primero, Sofi segunda
    state: game({ ranking: [1, 3] }),
  },
  {
    name: 'chip', // recién anotada: quién mezcla y los intercambios, en el chip y en el aviso
    state: game({ ranking: [1, 3, 2] }),
    async run(app) {
      await app.page.tap(SELECTORS.closeRound);
      await app.page.waitForSelector(SELECTORS.toast);
    },
  },
  {
    name: 'ganador',
    state: game({ rounds: ALMOST_OVER, ranking: [2, 1, 0] }),
    async run(app) {
      await app.page.tap(SELECTORS.closeRound);
      await app.page.waitForSelector(SELECTORS.winner);
      await app.wait(1200); // el festejo
    },
  },
  {
    name: 'cinco', // de a 5, en oscuro
    dark: true,
    state: game({ names: FIVE, rounds: FIVE_ROUNDS, wins: [0, 1, 0, 2, 1] }),
  },
  {
    name: 'ajustes',
    state: game(),
    async run(app) {
      await app.openSettings();
    },
  },
  {
    name: 'opciones', // los temas y el resto de las opciones
    state: game(),
    async run(app) {
      await app.openSettings(SELECTORS.tabOptions);
    },
  },
];

// Lo que las escenas pueden hacer con la app.
function createApp(page) {
  const app = {
    page,
    wait: ms => page.waitForTimeout(ms),
    async openSettings(tab) {
      if (!(await page.locator(SELECTORS.settingsOpen).count())) {
        await page.tap(SELECTORS.openSettings);
        await app.wait(450);
      }
      if (tab) await page.tap(tab);
    },
  };
  return app;
}

// Lo que save() de storage.js guardaría para `state`, tal cual (con su versión).
function saved(state) {
  let value;
  save(state, { setItem: (key, json) => { value = [key, json]; } });
  return value;
}

// La clave con la que la invitación a instalar recuerda que la cerraron (view/install.js):
// en las capturas no aparece.
async function installDismissedKey() {
  const source = await readFile(join(SITE, 'js/view/install.js'), 'utf8');
  return source.match(/DISMISSED_KEY = '([^']+)'/)?.[1];
}

// ---- Correr ----

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = outIndex === -1 ? join(ROOT, 'docs/capturas') : resolve(ROOT, args.splice(outIndex, 2)[1]);
const wanted = args.length ? SCENES.filter(scene => args.includes(scene.name)) : SCENES;
if (wanted.length === 0) throw new Error(`No hay escenas con esos nombres: ${args.join(', ')}`);

const dismissedKey = await installDismissedKey();
const server = await serve(SITE);
const browser = await chromium.launch();
// Detrás de un proxy que re-firma HTTPS (el entorno de Claude Code en la nube), Chromium
// no confía en su certificado y no carga Google Fonts: se piden desde Node, que sí.
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const fonts = proxy && await request.newContext({ proxy: { server: proxy } });
const errors = [];
try {
  for (const [deviceName, device] of Object.entries(DEVICES)) {
    await mkdir(join(out, deviceName), { recursive: true });
    for (const scene of wanted) {
      const context = await browser.newContext({ ...device, colorScheme: scene.dark ? 'dark' : 'light' });
      // la partida de la escena, ya guardada, y sin la invitación a instalar la app
      await context.addInitScript(([[key, json], dismissed]) => {
        localStorage.setItem(key, json);
        if (dismissed) localStorage.setItem(dismissed, '1');
      }, [saved(scene.state), dismissedKey]);
      if (fonts) {
        await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, async route => {
          await route.fulfill({ response: await fonts.fetch(route.request()) });
        });
      }
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(`${deviceName}/${scene.name}: ${error.message}`));
      await page.goto(server.url);
      await scene.run?.(createApp(page));
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600); // que terminen las animaciones
      const file = join(out, deviceName, `${scene.name}.png`);
      await page.screenshot({ path: file });
      console.log(relative(ROOT, file));
      await context.close();
    }
  }
} finally {
  await browser.close();
  await fonts?.dispose();
  server.close();
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}

// Servidor estático mínimo para site/.
function serve(dir) {
  const TYPES = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  };
  const server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
    const file = join(dir, path.endsWith('/') ? `${path}index.html` : path);
    try {
      if (!file.startsWith(dir)) throw new Error('fuera de site/');
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() });
    });
  });
}
