// Cartel de ganador: se abre solo cuando alguien llega al límite (y no hay que
// desempatar). Festeja con un queso y papelitos (CSS, ver .confetti), y muestra cómo
// quedó la tabla con las partidas ganadas de cada uno.
// "Cambiar jugadores" tiene data-open="setup": lo abre js/view/setup.js.

import { winners, totals, places } from '../game.js';
import { createDialog } from './dialog.js';

const CONFETTI = 42; // papelitos

export function createWinnerDialog({ dispatch }) {
  const element = document.getElementById('winner');
  // Se cierra solo cuando cambia la partida (Revancha, Deshacer u otra partida): Escape y
  // tocar afuera no hacen nada.
  const dialog = createDialog(element, { onDismiss: () => {}, dismissOnBackdrop: false });
  const title = document.getElementById('winner-title');
  const summary = document.getElementById('winner-summary');
  const podium = document.getElementById('winner-podium');
  const confetti = document.getElementById('confetti');
  const rematch = document.getElementById('rematch');
  let shown = ''; // la partida que se está festejando, para no repetir el festejo

  rematch.addEventListener('click', () => dispatch({ type: 'newGame' }));
  document.getElementById('winner-undo').addEventListener('click', () => dispatch({ type: 'undo' }));

  function render(state) {
    const won = winners(state);
    if (!won.length) {
      shown = '';
      dialog.close();
      return;
    }

    const names = won.map(player => state.players[player].name);
    title.textContent = won.length > 1 ? `¡Ganaron ${listNames(names)}!` : `¡Ganó ${names[0]}!`;
    const scores = totals(state);
    const hands = state.rounds.length;
    summary.textContent = `${scores[won[0]]} puntos en ${hands} ${hands === 1 ? 'mano' : 'manos'}`
      + (won.length > 1 ? ', empatados' : '');
    renderPodium(state, scores, won);

    // el mismo final (por ejemplo, al renombrar con el cartel abierto) no se festeja de nuevo
    const key = `${hands}:${won}`;
    if (key !== shown) {
      shown = key;
      celebrate();
    }
    dialog.open({ focus: rematch });
  }

  // La tabla final, del primero al último. Los empatados comparten puesto.
  function renderPodium(state, scores, won) {
    const place = places(state);
    const order = state.players.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);
    podium.replaceChildren(...order.map((player, row) => {
      const item = document.createElement('li');
      item.style.setProperty('--i', row);
      item.dataset.place = Math.min(place[player], 3); // 0, 1, 2: oro, plata, bronce
      item.classList.toggle('won', won.includes(player));
      const { name, wins } = state.players[player];
      item.innerHTML = '<span class="podium-place"></span><span class="podium-name"><b></b><small></small></span><span class="podium-total"></span>';
      item.querySelector('.podium-place').textContent = `${place[player] + 1}°`;
      item.querySelector('b').textContent = name;
      item.querySelector('small').textContent = wins === 1 ? '1 ganada' : `${wins} ganadas`;
      item.querySelector('.podium-total').textContent = scores[player];
      return item;
    }));
  }

  // Papelitos nuevos en cada festejo: cada uno con su lugar, giro, color y demora
  function celebrate() {
    const pieces = Array.from({ length: CONFETTI }, (_, i) => {
      const piece = document.createElement('i');
      const random = (min, max) => (min + Math.random() * (max - min)).toFixed(2);
      piece.style.cssText = `--x: ${random(0, 100)}%; --drift: ${random(-60, 60)}px;`
        + ` --spin: ${random(-540, 540)}deg; --delay: ${random(0, 0.7)}s; --fall: ${random(2.2, 3.6)}s;`;
      piece.dataset.kind = i % 3; // queso, agujero o tira (ver .confetti en CSS)
      piece.dataset.color = i % 4;
      return piece;
    });
    confetti.replaceChildren(...pieces);
    element.classList.remove('party');
    void element.offsetWidth; // para que la animación arranque de nuevo
    element.classList.add('party');
  }

  return { render };
}

// "Ana y Beto", "Ana, Beto y Caro"
function listNames(names) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
}
