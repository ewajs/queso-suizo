// Reglas del anotador de Queso Suizo: el estado, el puntaje y reduce().
//
// Todo el estado de la partida vive en un objeto plano. La única forma de cambiarlo es
// `reduce(state, action)`, que devuelve un estado NUEVO (o el mismo objeto si la acción
// no cambia nada). No toca el DOM, así que se testea directo con Node.
//
// El juego en sí no importa: al terminar cada mano los jugadores quedan ordenados del
// primero al último. El primero suma tantos puntos como jugadores haya, el segundo uno
// menos, y así hasta el último, que suma 1. La partida termina cuando alguien llega al
// límite (por defecto, jugadores × 10).
//
// Lo único que se guarda de cada mano es ese orden (`rounds`): los puntos, los totales,
// quién mezcla y quién le da cartas a quién salen de ahí. Así corregir una mano vieja
// recalcula todo solo.
//
// Para la mano que viene:
// - mezcla el último de la mano anterior (en la primera, `firstDealer`);
// - el último le da su mejor carta al primero, y el primero le devuelve la que quiera;
// - de a 4 o más, el anteúltimo le da su segunda mejor carta al segundo, y el segundo le
//   devuelve la que quiera.
//
// Acciones:
//   { type: 'rank', player }             tocar a un jugador al cargar la mano: el próximo
//                                        puesto; si ya tenía puesto, se lo saca (y a los
//                                        que vinieron después)
//   { type: 'clearRanking' }             empezar de nuevo la carga de la mano
//   { type: 'closeRound' }               anotar la mano cargada (el pase de la mano)
//   { type: 'undo' }                     deshacer: el último toque o la última mano anotada
//   { type: 'editRound', index, order }  corregir una mano ya anotada
//   { type: 'newGame' }                  otra partida, mismos jugadores (conserva ganadas)
//   { type: 'clearWins' }
//   { type: 'setTarget', target }        límite a mano; null vuelve al automático (× 10)
//   { type: 'setPlayers', names }        de 2 a 5 jugadores, en orden de la mesa
//   { type: 'renamePlayer', player, name }
//   { type: 'swapPlayers', a, b }        cambiar dos de lugar (los puntos van con ellos)
//   { type: 'setFirstDealer', player }   quién mezcla la primera mano
//   { type: 'setOption', option, value }
//   { type: 'loadGame', game }           cargar una partida compartida por link (share.js)

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
export const CARDS_PER_PLAYER = 8;
export const TARGET_PER_PLAYER = 10; // el límite convencional: jugadores × 10
export const TARGET_STEP = 5;
export const MIN_TARGET = 5;
export const MAX_TARGET = 300;
export const MAX_ROUNDS = 200;
export const MAX_NAME_LENGTH = 12;
export const DEFAULT_NAMES = ['Ana', 'Beto', 'Caro', 'Dani', 'Eli'];
export const PALETTES = ['queso', 'argento', 'pano', 'madera', 'noche'];

// Opciones que no son de sí o no: los valores que aceptan (ver storage.js).
export const OPTION_CHOICES = {
  palette: PALETTES,
  mode: ['auto', 'light', 'dark'], // 'auto' sigue al celular
  autoCloseSeconds: [3, 5, 8, 12],
};

export function createInitialState(names = DEFAULT_NAMES.slice(0, 4)) {
  return {
    players: names.map(name => ({ name, wins: 0 })), // en orden de la mesa
    target: names.length * TARGET_PER_PLAYER,
    targetAuto: true,  // el límite sigue a la cantidad de jugadores hasta que lo cambien
    rounds: [],        // manos anotadas: cada una, los jugadores del primero al último
    ranking: [],       // la mano que se está cargando: los puestos tocados hasta ahora
    firstDealer: 0,    // quién mezcla la primera mano
    options: {
      tiebreak: true,         // empate arriba al llegar al límite: se juega otra mano
      autoClose: true,        // anotar la mano sola unos segundos después de completarla
      autoCloseSeconds: 5,
      autoCloseNotice: true,  // avisar antes y después de anotarla (cancelar, ya, deshacer)
      showExchanges: true,    // mostrar quién le da cartas a quién
      showRoundPoints: true,  // en el tablero, los puntos de cada mano además del total
      vibrate: true,
      keepAwake: false,
      palette: 'queso',
      mode: 'auto',
    },
  };
}

// ---- Consultas ----

export function playerCount(state) {
  return state.players.length;
}

// Puntos del puesto `place` (desde 0) con `count` jugadores: el primero suma `count`.
export function pointsFor(place, count) {
  return count - place;
}

// Los puntos de cada jugador en una mano anotada (`order`, del primero al último).
export function roundPoints(order) {
  const points = new Array(order.length).fill(0);
  order.forEach((player, place) => { points[player] = pointsFor(place, order.length); });
  return points;
}

// El total de cada jugador después de cada mano: [[...después de la 1], [...de la 2], …].
export function runningTotals(state) {
  const totals = new Array(playerCount(state)).fill(0);
  return state.rounds.map(order => {
    roundPoints(order).forEach((points, player) => { totals[player] += points; });
    return [...totals];
  });
}

export function totals(state) {
  return runningTotals(state).at(-1) ?? new Array(playerCount(state)).fill(0);
}

// Puesto de cada jugador en la tabla (desde 0; empatados comparten puesto).
export function places(state) {
  const scores = totals(state);
  return scores.map(score => scores.filter(other => other > score).length);
}

// Quiénes ganaron: [] si la partida sigue. Termina cuando alguien llega al límite; si
// arriba hay empate y está el desempate, se sigue jugando hasta que se rompa.
export function winners(state) {
  const scores = totals(state);
  const best = Math.max(...scores);
  if (best < state.target) return [];
  const top = scores.flatMap((score, player) => (score === best ? [player] : []));
  if (top.length > 1 && state.options.tiebreak) return [];
  return top;
}

export function isOver(state) {
  return winners(state).length > 0;
}

// Llegaron al límite empatados y se juega otra mano para desempatar.
export function isTiebreak(state) {
  return !isOver(state) && Math.max(...totals(state)) >= state.target;
}

export function isFresh(state) {
  return state.rounds.length === 0 && state.ranking.length === 0;
}

// Número de la mano que se está jugando.
export function handNumber(state) {
  return state.rounds.length + 1;
}

// Quién mezcla la mano que se está jugando: el último de la anterior.
export function dealer(state) {
  return state.rounds.at(-1)?.at(-1) ?? state.firstDealer;
}

// Los intercambios de cartas de la mano que se está jugando, según cómo terminó la
// anterior: [{ from, to, card }], donde `from` le da a `to` su carta número `card` (1, la
// mejor; 2, la segunda mejor) y `to` le devuelve la que quiera. En la primera mano, nada.
export function exchanges(state) {
  const previous = state.rounds.at(-1);
  if (!previous) return [];
  const count = previous.length;
  const list = [{ from: previous[count - 1], to: previous[0], card: 1 }];
  if (count >= 4) list.push({ from: previous[count - 2], to: previous[1], card: 2 });
  return list;
}

// El orden completo de la mano que se está cargando: con todos menos uno tocados, el que
// falta es el último. Si todavía faltan más, null.
export function fullRanking(state) {
  return completeOrder(state.ranking, playerCount(state));
}

// Lo mismo, para cualquier carga (`ranking`) de `count` jugadores: también la usa el
// editor de manos viejas, que trabaja sobre un borrador.
export function completeOrder(ranking, count) {
  if (ranking.length < count - 1) return null;
  const last = Array.from({ length: count }, (_, player) => player).find(player => !ranking.includes(player));
  return last === undefined ? [...ranking] : [...ranking, last];
}

// Tocar a `player` en una carga: el próximo puesto; si ya tenía puesto, se lo saca (y a
// los que vinieron después). Con todos menos uno tocados no cambia nada (el que falta ya
// es el último). Devuelve la misma carga si no cambia.
export function toggleRank(ranking, player, count) {
  const place = ranking.indexOf(player);
  if (place !== -1) return ranking.slice(0, place);
  if (ranking.length >= count - 1) return ranking;
  return [...ranking, player];
}

export function rankingComplete(state) {
  return fullRanking(state) !== null;
}

// El límite convencional para `count` jugadores.
export function defaultTarget(count) {
  return count * TARGET_PER_PLAYER;
}

// Nombre sin espacios de más; vacío vuelve al nombre por defecto de ese lugar.
export function cleanName(name, player) {
  return String(name ?? '').trim().slice(0, MAX_NAME_LENGTH) || DEFAULT_NAMES[player];
}

// Los cambios de lugar (`swapPlayers`, como pares [a, b]) que, entre `count` jugadores,
// dejan a cada uno donde dice `from`: en el lugar i, el que estaba en from[i] (null: un
// lugar nuevo, va cualquiera). Así, al quitar o agregar jugadores, cada uno conserva sus
// ganadas: después alcanza con `setPlayers` con los nombres en ese orden (los que se van
// quedan en los lugares nuevos o al final).
export function swapsToArrange(from, count) {
  const seats = Array.from({ length: count }, (_, i) => i); // quién está en cada lugar
  const swaps = [];
  from.forEach((player, i) => {
    if (player === null) return;
    const j = seats.indexOf(player);
    if (j === i) return;
    swaps.push([i, j]);
    [seats[i], seats[j]] = [seats[j], seats[i]];
  });
  return swaps;
}

// Cómo le fue a `player` en las manos anotadas: cuántas veces salió primero y último, su
// puesto promedio (1 = primero; null sin manos), su mejor racha de primeros seguidos y
// sus partidas ganadas.
export function playerStats(state, player) {
  let firsts = 0, lasts = 0, placeSum = 0, streak = 0, bestStreak = 0;
  for (const order of state.rounds) {
    const place = order.indexOf(player);
    placeSum += place + 1;
    if (place === order.length - 1) lasts += 1;
    if (place === 0) {
      firsts += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
    } else {
      streak = 0;
    }
  }
  const played = state.rounds.length;
  return {
    rounds: played,
    firsts,
    lasts,
    averagePlace: played ? placeSum / played : null,
    bestStreak,
    wins: state.players[player].wins,
  };
}

// ---- Reducer ----

export function reduce(state, action) {
  switch (action.type) {
    case 'rank': return rank(state, action.player);
    case 'clearRanking': return state.ranking.length ? { ...state, ranking: [] } : state;
    case 'closeRound': return closeRound(state);
    case 'undo': return undo(state);
    case 'editRound': return editRound(state, action.index, action.order);
    case 'newGame': return newGame(state);
    case 'clearWins': return { ...state, players: state.players.map(p => ({ ...p, wins: 0 })) };
    case 'setTarget': return setTarget(state, action.target);
    case 'setPlayers': return setPlayers(state, action.names);
    case 'renamePlayer': return renamePlayer(state, action.player, action.name);
    case 'swapPlayers': return swapPlayers(state, action.a, action.b);
    case 'setFirstDealer': return setFirstDealer(state, action.player);
    case 'setOption': return withGame(state, { options: { ...state.options, [action.option]: action.value } });
    case 'loadGame': return loadGame(state, action.game);
    default: throw new Error(`Acción desconocida: ${action.type}`);
  }
}

const isPlayer = (state, player) => Number.isInteger(player) && player >= 0 && player < playerCount(state);

// Devuelve el estado con `changes` aplicados y las ganadas al día: si cambió quién ganó
// (se anotó la última mano, se deshizo, se corrigió una mano o el límite), se le descuenta
// la ganada a quien la tenía y se le suma a quien gana ahora. Todo cambio en las manos,
// el límite o el desempate pasa por acá.
function withGame(state, changes) {
  const next = { ...state, ...changes };
  const before = new Set(winners(state));
  const after = new Set(winners(next));
  const same = before.size === after.size && [...before].every(player => after.has(player));
  if (same) return next;
  const players = next.players.map((player, index) => {
    const delta = (after.has(index) ? 1 : 0) - (before.has(index) ? 1 : 0);
    return delta ? { ...player, wins: Math.max(0, player.wins + delta) } : player;
  });
  return { ...next, players };
}

function rank(state, player) {
  if (!isPlayer(state, player) || isOver(state)) return state;
  const ranking = toggleRank(state.ranking, player, playerCount(state));
  return ranking === state.ranking ? state : { ...state, ranking };
}

function closeRound(state) {
  const order = fullRanking(state);
  if (!order || isOver(state) || state.rounds.length >= MAX_ROUNDS) return state;
  return withGame(state, { rounds: [...state.rounds, order], ranking: [] });
}

// Deshacer va para atrás de a un paso: primero los toques de la mano que se está
// cargando; si no hay, vuelve a abrir la última mano anotada, cargada como estaba (con
// todos menos el último tocados, así otro deshacer saca un puesto).
function undo(state) {
  if (state.ranking.length) return { ...state, ranking: state.ranking.slice(0, -1) };
  const last = state.rounds.at(-1);
  if (!last) return state;
  return withGame(state, { rounds: state.rounds.slice(0, -1), ranking: last.slice(0, -1) });
}

function isOrder(state, order) {
  const count = playerCount(state);
  return Array.isArray(order) && order.length === count
    && new Set(order).size === count && order.every(player => isPlayer(state, player));
}

function editRound(state, index, order) {
  if (!Number.isInteger(index) || !state.rounds[index] || !isOrder(state, order)) return state;
  if (order.every((player, place) => state.rounds[index][place] === player)) return state;
  const rounds = state.rounds.map((round, i) => (i === index ? [...order] : round));
  return withGame(state, { rounds });
}

// Otra partida con los mismos jugadores. Mezcla primero el último de la partida que
// terminó (salvo que no se haya jugado nada).
function newGame(state) {
  if (isFresh(state)) return state;
  return { ...state, rounds: [], ranking: [], firstDealer: dealer(state) };
}

function clampTarget(target) {
  const rounded = Math.round(target / TARGET_STEP) * TARGET_STEP;
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, rounded));
}

function setTarget(state, target) {
  if (target === null) {
    const auto = defaultTarget(playerCount(state));
    if (state.targetAuto && state.target === auto) return state;
    return withGame(state, { target: auto, targetAuto: true });
  }
  if (!Number.isFinite(target)) return state;
  const clean = clampTarget(target);
  if (clean === state.target && !state.targetAuto) return state;
  return withGame(state, { target: clean, targetAuto: false });
}

// Cambiar los jugadores. Los que quedan en el mismo lugar conservan sus ganadas. Si cambia
// la cantidad, cambian los puntos de cada puesto: la partida arranca de nuevo (y el
// límite automático se ajusta).
function setPlayers(state, names) {
  if (!Array.isArray(names) || names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) return state;
  const players = names.map((name, index) => ({
    name: cleanName(name, index),
    wins: state.players[index]?.wins ?? 0,
  }));
  const sameCount = players.length === playerCount(state);
  if (sameCount && players.every((player, i) => player.name === state.players[i].name)) return state;
  if (sameCount) return { ...state, players };
  return {
    ...state,
    players,
    rounds: [],
    ranking: [],
    firstDealer: Math.min(state.firstDealer, players.length - 1),
    target: state.targetAuto ? defaultTarget(players.length) : state.target,
  };
}

function renamePlayer(state, player, name) {
  if (!isPlayer(state, player)) return state;
  const clean = cleanName(name, player);
  if (clean === state.players[player].name) return state;
  const players = state.players.map((p, i) => (i === player ? { ...p, name: clean } : p));
  return { ...state, players };
}

// Dos jugadores cambian de lugar en la mesa. Cada uno se lleva su nombre, sus ganadas y
// sus puestos en las manos anotadas: los puntos no cambian de dueño.
function swapPlayers(state, a, b) {
  if (!isPlayer(state, a) || !isPlayer(state, b) || a === b) return state;
  const swap = player => (player === a ? b : player === b ? a : player);
  const players = state.players.map((_, i) => state.players[swap(i)]);
  return {
    ...state,
    players,
    rounds: state.rounds.map(order => order.map(swap)),
    ranking: state.ranking.map(swap),
    firstDealer: swap(state.firstDealer),
  };
}

// Solo cambia algo antes de anotar la primera mano: después, mezcla el último.
function setFirstDealer(state, player) {
  if (!isPlayer(state, player) || state.rounds.length || player === state.firstDealer) return state;
  return { ...state, firstDealer: player };
}

// `game` ya viene validado por share.js: { players: [{ name, wins }], target, targetAuto,
// rounds, firstDealer }. Las opciones se conservan; la mano en carga arranca de cero.
function loadGame(state, game) {
  return {
    ...state,
    players: game.players.map(player => ({ ...player })),
    target: game.target,
    targetAuto: game.targetAuto,
    rounds: game.rounds.map(order => [...order]),
    ranking: [],
    firstDealer: game.firstDealer,
  };
}

// ---- Anotar la mano sola ----
//
// Cuando se completa la carga de la mano (todos menos uno tocados), unos segundos después
// se anota sola, con un aviso para adelantarla o cancelarla. El timer vive en main.js;
// esto dice qué hacer después de cada acción: 'start' (arrancar o reiniciar la espera),
// 'stop' (cancelarla) o null (dejarla como está).
export function autoCloseAfter(action, before, after) {
  if (!after.options.autoClose) return 'stop';
  if (action.type === 'rank') return rankingComplete(after) ? 'start' : 'stop';
  if (after.ranking !== before.ranking || after.rounds !== before.rounds) return 'stop';
  if (after.players.length !== before.players.length) return 'stop';
  return null;
}

// Cuándo aparece el aviso: a mitad de la espera, y a lo sumo NOTICE_MAX_MS después del
// último toque.
export const NOTICE_MAX_MS = 3000;

export function noticeDelay(waitMs) {
  return Math.min(waitMs / 2, NOTICE_MAX_MS);
}

// Primer nombre corto, para los avisos y el chip.
export function shortName(state, player) {
  return state.players[player].name;
}

// "Ana +4 · Beto +3 · Caro +2 · Dani +1"
export function rankingSummary(state, order) {
  const count = playerCount(state);
  return order.map((player, place) => `${shortName(state, player)} +${pointsFor(place, count)}`).join(' · ');
}

// "Dani → Ana: su mejor carta"
export function exchangeText(state, { from, to, card }) {
  const which = card === 1 ? 'su mejor carta' : 'su segunda mejor';
  return `${shortName(state, from)} → ${shortName(state, to)}: ${which}`;
}

// Qué dicen los avisos de anotar la mano (`before` → `after`), en dos líneas cada uno:
// { coming: { title, detail }, done: { title, detail } }. `coming`, durante la espera:
// qué mano termina y cuántos suma cada uno. `done`, después: la mano que viene, quién
// mezcla y los intercambios (o quién ganó).
export function closeNotice(before, after) {
  const order = fullRanking(before) ?? [];
  const coming = { title: `Anotando la mano ${handNumber(before)}…`, detail: rankingSummary(before, order) };
  return { coming, done: startingNotice(after) };
}

export function startingNotice(state) {
  const won = winners(state);
  if (won.length) {
    const names = won.map(player => shortName(state, player)).join(' y ');
    return { title: won.length > 1 ? `¡Ganaron ${names}!` : `¡Ganó ${names}!`, detail: 'Se terminó la partida' };
  }
  let title = `Mano ${handNumber(state)} · Mezcla ${shortName(state, dealer(state))}`;
  if (isTiebreak(state)) title += ' · Desempate';
  const swaps = state.options.showExchanges ? exchanges(state) : [];
  const detail = swaps.length
    ? swaps.map(swap => exchangeText(state, swap)).join(' · ')
    : `${CARDS_PER_PLAYER} cartas a cada uno`;
  return { title, detail };
}
