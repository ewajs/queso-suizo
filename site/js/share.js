// Partida compartida por link. Funciones puras: se testean con Node.
//
// La partida viaja en el hash de la URL (lo que va después de #), así nunca llega al
// servidor y el link sigue funcionando en GitHub Pages:
//
//   https://…/queso-suizo/#a=40&j1=Ana&g1=2&j2=Beto&g2=0&j3=Caro&g3=1&j4=Dani&g4=0&mezcla=1&manos=0123.3102
//
// Se comparten los jugadores (nombre y ganadas, en orden de la mesa), el límite (`a`; sin
// él, el automático), quién mezcló la primera mano (desde 1) y cada mano anotada: los
// jugadores del primero al último, desde 0, una mano por grupo separado por puntos. La
// mano que se está cargando y las opciones no.

import { MIN_PLAYERS, MAX_PLAYERS, MAX_ROUNDS, MIN_TARGET, MAX_TARGET, cleanName, defaultTarget } from './game.js';
import { isPermutationPart } from './storage.js';

const MAX_WINS = 999;

export function gameToHash(state) {
  const params = new URLSearchParams();
  if (!state.targetAuto) params.set('a', state.target);
  state.players.forEach((player, i) => {
    params.set(`j${i + 1}`, player.name);
    params.set(`g${i + 1}`, player.wins);
  });
  params.set('mezcla', state.firstDealer + 1);
  if (state.rounds.length) params.set('manos', state.rounds.map(order => order.join('')).join('.'));
  return `#${params}`;
}

// Devuelve { players, target, targetAuto, rounds, firstDealer }, o null si el hash no trae
// una partida válida (por ejemplo, un link común sin #).
export function gameFromHash(hash) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const players = [];
  for (let i = 1; i <= MAX_PLAYERS && params.has(`j${i}`); i++) {
    const wins = wholeNumber(params.get(`g${i}`) ?? '0', MAX_WINS);
    if (wins === null) return null;
    players.push({ name: cleanName(params.get(`j${i}`), i - 1), wins });
  }
  const count = players.length;
  if (count < MIN_PLAYERS) return null;

  let target = defaultTarget(count);
  const targetAuto = !params.has('a');
  if (!targetAuto) {
    target = wholeNumber(params.get('a'), MAX_TARGET);
    if (target === null || target < MIN_TARGET) return null;
  }

  const dealer = wholeNumber(params.get('mezcla') ?? '1', count);
  if (dealer === null || dealer === 0) return null;

  const text = params.get('manos') ?? '';
  const rounds = text === '' ? [] : text.split('.').map(group => [...group].map(Number));
  const validRound = order => order.length === count && isPermutationPart(order, count);
  if (rounds.length > MAX_ROUNDS || !rounds.every(validRound)) return null;

  return { players, target, targetAuto, rounds, firstDealer: dealer - 1 };
}

// "12" → 12. Devuelve null si no es un entero entre 0 y max.
function wholeNumber(text, max) {
  if (text === null || !/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value <= max ? value : null;
}
