// Wordwell renderer: turns a game snapshot into DOM — the well, the tiles,
// the HUD, the word tray and the found-words log. All art is DOM/CSS.
import { COLS, ROWS } from './game.js';

export class WellRenderer {
  constructor(root) {
    this.root = root;
    this.wellEl = root.querySelector('#well');
    this.tiles = new Map(); // tile id -> element
    this.buildWellGrid();
  }

  // Build the 7 x 10 grid of empty cells once; tiles are positioned in it.
  buildWellGrid() {
    this.wellEl.innerHTML = '';
    this.wellEl.style.setProperty('--cols', COLS);
    this.wellEl.style.setProperty('--rows', ROWS);
    for (let r = ROWS - 1; r >= 0; r--) {
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.col = String(c);
        cell.dataset.row = String(r);
        if (r === 0) cell.classList.add('deep-row');
        this.wellEl.appendChild(cell);
      }
    }
  }

  // Draw the well from a snapshot: one tile element per letter, positioned
  // by column and row, with the selected ones highlighted in click order.
  renderWell(game) {
    const snap = game.snapshot();
    const selectedOrder = new Map(
      snap.selection.map((s, i) => [`${s.col}:${s.row}`, i + 1]),
    );
    const seen = new Set();
    for (let c = 0; c < COLS; c++) {
      const stack = game.columns[c];
      for (let r = 0; r < stack.length; r++) {
        const tile = stack[r];
        seen.add(tile.id);
        let el = this.tiles.get(tile.id);
        if (!el) {
          el = document.createElement('button');
          el.className = 'tile';
          el.type = 'button';
          el.addEventListener('click', () => this.onTileClick(c, r));
          this.tiles.set(tile.id, el);
          this.wellEl.appendChild(el);
        }
        el.textContent = tile.letter;
        el.style.gridColumn = String(c + 1);
        // Row 0 is the bottom: CSS grid rows run top to bottom, so invert.
        el.style.gridRow = String(ROWS - r);
        const order = selectedOrder.get(`${c}:${r}`);
        el.classList.toggle('selected', order !== undefined);
        el.classList.toggle('fresh', Boolean(tile.fresh));
        el.dataset.order = order !== undefined ? String(order) : '';
        if (order !== undefined) el.setAttribute('aria-label', `tile ${tile.letter}, picked ${order}`);
        else el.setAttribute('aria-label', `tile ${tile.letter}`);
        tile.fresh = false;
      }
    }
    // Drop tile elements that no longer exist (cleared words).
    for (const [id, el] of this.tiles) {
      if (!seen.has(id)) {
        el.remove();
        this.tiles.delete(id);
      }
    }
    // The danger line glows when any column is one tile from the top.
    const tallest = Math.max(0, ...game.columns.map((s) => s.length));
    this.wellEl.classList.toggle('danger', tallest >= ROWS - 2);
    this.wellEl.classList.toggle('critical', tallest >= ROWS - 1);
  }

  // Clicks on tiles are handed to whoever owns the game (main.js sets this).
  onTileClick(col, row) {}

  // HUD numbers and the word tray.
  renderHud(game) {
    const snap = game.snapshot();
    const set = (id, value) => {
      const el = this.root.querySelector(`#${id}`);
      if (el) el.textContent = String(value);
    };
    set('hud-score', snap.score);
    set('hud-level', snap.level);
    set('hud-words', snap.wordsFound);
    set('hud-combo', snap.combo > 1 ? `x${(1 + 0.25 * (snap.combo - 1)).toFixed(2)}` : '—');
    set('hud-next', snap.nextLetter);
    set('hud-fall', `${(snap.fallMs / 1000).toFixed(1)}s`);
    const tray = this.root.querySelector('#word-tray');
    const word = snap.currentWord;
    tray.textContent = word || '— pick tiles —';
    tray.classList.toggle('empty', word === '');
    const msg = this.root.querySelector('#message');
    msg.textContent = snap.message;
    msg.className = `message ${snap.messageKind}`;
    const log = this.root.querySelector('#words-log');
    log.innerHTML = '';
    for (const entry of snap.wordsLog) {
      const li = document.createElement('li');
      li.textContent = `${entry.word}  +${entry.gained}${entry.deep ? `  (deep +${entry.deep * 10})` : ''}`;
      log.appendChild(li);
    }
    const best = this.root.querySelector('#hud-best');
    if (best) best.textContent = snap.bestWord ? `${snap.bestWord} (+${snap.bestWordScore})` : '—';
  }

  render(game) {
    this.renderWell(game);
    this.renderHud(game);
  }

  // Shake the word tray on a rejected word.
  shakeTray() {
    const tray = this.root.querySelector('#word-tray');
    tray.classList.remove('shake');
    void tray.offsetWidth; // restart the animation
    tray.classList.add('shake');
  }
}
