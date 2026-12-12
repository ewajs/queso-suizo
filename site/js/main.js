// Punto de entrada.
//
// Cómo fluye todo:
//
//   evento del usuario ──▶ dispatch(action) ──▶ reduce(state, action) ──▶ nuevo estado
//                                                                        │
//                       guardar · vibrar · anunciar · render · anotar sola ◀┘
//
// `state` es la única fuente de verdad. Las vistas nunca lo modifican: solo lo dibujan
// y avisan lo que hizo el usuario llamando a dispatch().

import {
  reduce, isOver, winners, autoCloseAfter, noticeDelay, closeNotice, startingNotice, fullRanking,
} from './game.js';
import { load, save, hasSaved } from './storage.js';
import { VIBRATION, vibrate, createWakeLock } from './device.js';
import { gameFromHash } from './share.js';
import { createAppearance } from './view/appearance.js';
import { createScoreboard, createPlayerStats } from './view/scoreboard.js';
import { createRankingBar, createRoundEditor } from './view/ranking.js';
import { createHandChip } from './view/hand.js';
import { createToast } from './view/toast.js';
import { createSettings } from './view/settings.js';
import { createSetup } from './view/setup.js';
import { createWinnerDialog } from './view/winner.js';
import { createShareDialog, createSharedGameOffer } from './view/share.js';
import { setupInstall } from './view/install.js';
import { createHelp } from './view/help.js';

const firstTime = !hasSaved(); // antes de guardar nada
let state = load();

function dispatch(action) {
  const previous = state;
  state = reduce(state, action);
  if (state === previous) return; // la acción no cambió nada

  toast.hideDone(); // el "Deshacer" de la última mano anotada ya no corresponde
  save(state);
  giveFeedback(action, previous, state);
  render();
  scheduleAutoClose(action, previous);
  if (action.type === 'closeRound' && state.options.autoCloseNotice && !isOver(state)) {
    toast.done({ title: `Mano ${state.rounds.length} anotada`, detail: '' });
  }
}

// ---- Anotar la mano sola ----
//
// Qué hacer después de cada acción y cuándo avisar lo deciden autoCloseAfter() y
// noticeDelay() (game.js); acá se manejan los timers y el aviso.
let closeTimer = null;  // cuándo se anota
let noticeTimer = null; // cuándo aparece el aviso

function scheduleAutoClose(action, previous) {
  const next = autoCloseAfter(action, previous, state);
  if (next === null) return;
  stopWaiting();
  if (next !== 'start') return;

  const wait = state.options.autoCloseSeconds * 1000;
  const deadline = Date.now() + wait;
  noticeTimer = setTimeout(() => {
    if (!state.options.autoCloseNotice || !fullRanking(state)) return;
    toast.countdown(closeNotice(state, reduce(state, { type: 'closeRound' })).coming, deadline);
  }, noticeDelay(wait));
  closeTimer = setTimeout(closeNow, wait);
}

function stopWaiting() {
  clearTimeout(closeTimer);
  clearTimeout(noticeTimer);
  toast.hideCountdown();
}

// Se acabó la espera o tocaron "ya".
function closeNow() {
  stopWaiting();
  dispatch({ type: 'closeRound' });
}

// ---- Vistas ----

const appearance = createAppearance();
const toast = createToast({
  onNow: closeNow,
  onCancel: stopWaiting, // queda cargada: se anota con "Anotar" o tocando otro puesto
  onUndo: () => dispatch({ type: 'undo' }),
});
const setup = createSetup({ dispatch });
const settings = createSettings({ dispatch, onSetup: () => setup.open() });
const winnerDialog = createWinnerDialog({ dispatch });
const shareDialog = createShareDialog();
const sharedGameOffer = createSharedGameOffer({
  onAccept: game => dispatch({ type: 'loadGame', game }),
});
const roundEditor = createRoundEditor({ dispatch });
const playerStats = createPlayerStats();
const scoreboard = createScoreboard({
  onNameClick: player => settings.open(player),
  onRoundClick: index => roundEditor.open(state, index),
  onStatsClick: player => playerStats.open(state, player),
});
const rankingBar = createRankingBar();
const handChip = createHandChip({ dispatch });
const undoButton = document.getElementById('undo-button');
const announcer = document.getElementById('announcer');
const wakeLock = createWakeLock();

function render() {
  appearance.render(state);
  undoButton.disabled = state.rounds.length === 0 && state.ranking.length === 0;
  scoreboard.render(state);
  handChip.render(state);
  rankingBar.render(state);
  settings.render(state);
  setup.render(state);
  winnerDialog.render(state);
  shareDialog.render(state);
  wakeLock.setEnabled(state.options.keepAwake);
}

// Vibración y aviso para lectores de pantalla: al tocar un puesto, al anotar y al ganar.
function giveFeedback(action, previous, next) {
  const name = player => next.players[player].name;
  const buzz = pattern => next.options.vibrate && vibrate(pattern);

  if (!isOver(previous) && isOver(next)) {
    const won = winners(next).map(name).join(' y ');
    announce(`Terminó la partida. ${winners(next).length > 1 ? 'Ganaron' : 'Ganó'} ${won}`);
    buzz(VIBRATION.win);
  } else if (next.rounds.length > previous.rounds.length) {
    const { title, detail } = startingNotice(next);
    announce(`Mano anotada. ${title}. ${detail}`);
    buzz(VIBRATION.close);
  } else if (action.type === 'rank') {
    const place = next.ranking.indexOf(action.player);
    const order = fullRanking(next);
    if (place === -1) {
      announce(`${name(action.player)}, sin puesto`);
      buzz(VIBRATION.unrank);
    } else {
      announce(`${name(action.player)}, ${place + 1}º${order ? `. ${name(order.at(-1))} queda último` : ''}`);
      buzz(VIBRATION.rank);
    }
  } else if (next.rounds.length < previous.rounds.length) {
    announce(`Se volvió a abrir la mano ${previous.rounds.length}`);
  }
}

function announce(text) {
  announcer.textContent = text;
}

// ---- Botones con data-action ----

// Traduce un botón con data-action (ver index.html) a una acción del juego.
function actionFor(button) {
  switch (button.dataset.action) {
    case 'rank': return { type: 'rank', player: Number(button.dataset.player) };
    case 'clearRanking': return { type: 'clearRanking' };
    case 'closeRound': return { type: 'closeRound' };
    case 'undo': return { type: 'undo' };
    case 'newGame': return { type: 'newGame' };
    case 'clearWins': return { type: 'clearWins' };
    default: throw new Error(`data-action desconocida: ${button.dataset.action}`);
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button && !button.disabled) dispatch(actionFor(button));
});

// Si se abrió un link con una partida compartida, ofrecer cargarla.
function offerSharedGame() {
  const game = gameFromHash(location.hash);
  if (game) sharedGameOffer.offer(game, state);
  return Boolean(game);
}
window.addEventListener('hashchange', offerSharedGame);

render();
// La primera vez se arma la partida, salvo que se haya abierto con una compartida.
if (!offerSharedGame() && firstTime) setup.open();
setupInstall();
createHelp();
navigator.serviceWorker?.register('sw.js');
