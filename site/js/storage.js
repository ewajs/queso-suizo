// Guardado de la partida en localStorage.
//
// Todavía no migramos versiones viejas: si lo guardado es de otra versión o tiene algo
// inválido, se descarta y se arranca de cero. Si cambia la forma del estado, subí VERSION.
//
// Las opciones son la excepción: se completan si faltan y se descartan si no sirven, así
// agregar una no le borra la partida a nadie.
//
// La clave es propia de esta app: el truco vive en el mismo dominio (y el mismo
// localStorage), así que no hay que pisarse.

import {
  createInitialState, OPTION_CHOICES, MIN_PLAYERS, MAX_PLAYERS, MAX_ROUNDS, MAX_NAME_LENGTH,
  MIN_TARGET, MAX_TARGET,
} from './game.js';

export const STORAGE_KEY = 'queso-suizo-v1';
const VERSION = 1;

export function load(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) return fromSaved(JSON.parse(raw));
  } catch {
    // sin storage o JSON roto: arrancar de cero
  }
  return createInitialState();
}

// Si hay algo guardado (si no, es la primera vez que se abre la app).
export function hasSaved(storage = globalThis.localStorage) {
  try {
    return storage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function save(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, ...state }));
  } catch {
    // modo privado o sin espacio: seguir sin guardar
  }
}

// Convierte lo guardado en un estado válido, o en uno nuevo si no se puede usar.
export function fromSaved(saved) {
  const initial = createInitialState();
  if (saved?.version !== VERSION || !isValidGame(saved)) {
    return { ...initial, options: knownOptions(initial.options, saved?.options) };
  }
  return {
    players: saved.players.map(({ name, wins }) => ({ name, wins })),
    target: saved.target,
    targetAuto: saved.targetAuto,
    rounds: saved.rounds.map(order => [...order]),
    ranking: [...saved.ranking],
    firstDealer: saved.firstDealer,
    options: knownOptions(initial.options, saved.options),
  };
}

// Un orden de jugadores sin repetidos, todos entre 0 y count - 1.
export function isPermutationPart(order, count) {
  return Array.isArray(order) && order.length <= count && new Set(order).size === order.length
    && order.every(player => Number.isInteger(player) && player >= 0 && player < count);
}

// Todo lo que no son opciones tiene que tener la forma y los rangos esperados.
export function isValidGame(data) {
  const { players, target, targetAuto, rounds, ranking, firstDealer } = data ?? {};
  if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) return false;
  const count = players.length;
  const validPlayer = player => typeof player?.name === 'string' && player.name.trim() !== ''
    && player.name.length <= MAX_NAME_LENGTH && Number.isInteger(player.wins) && player.wins >= 0;
  if (!players.every(validPlayer)) return false;
  if (!Number.isInteger(target) || target < MIN_TARGET || target > MAX_TARGET) return false;
  if (typeof targetAuto !== 'boolean') return false;
  if (!Array.isArray(rounds) || rounds.length > MAX_ROUNDS) return false;
  if (!rounds.every(order => isPermutationPart(order, count) && order.length === count)) return false;
  if (!isPermutationPart(ranking, count) || ranking.length >= count) return false;
  return Number.isInteger(firstDealer) && firstDealer >= 0 && firstDealer < count;
}

// Las opciones guardadas, completando las que falten (con su valor por defecto) y
// descartando las que ya no existen o traen un valor que no corresponde: las de
// OPTION_CHOICES tienen que ser uno de sus valores; el resto, booleanas.
function knownOptions(defaults, saved) {
  const source = saved && typeof saved === 'object' ? saved : {};
  const valid = (key, value) => (OPTION_CHOICES[key]
    ? OPTION_CHOICES[key].includes(value)
    : typeof value === 'boolean');
  return Object.fromEntries(Object.entries(defaults).map(([key, value]) => (
    [key, valid(key, source[key]) ? source[key] : value]
  )));
}
