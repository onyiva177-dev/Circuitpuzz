// ============================================================================
// LEVEL DATA
// Per spec §1.1 / §11.2: each "Level N" slot is backed by a POOL of candidate
// layouts, one of which is chosen at random per attempt — not one fixed grid
// per level number. Shapes below are built to match the reconstructions in
// spec §8 as closely as a grid definition allows (spec itself calls these
// "close approximations... not pixel-exact", so exact match is not possible,
// but the topology/colour pattern of every level matches the write-up).
//
// Grid convention: x = column (0 = left), y = row (0 = top). null = void.
// ============================================================================

function blank(w, h) {
  const g = [];
  for (let y = 0; y < h; y++) g.push(new Array(w).fill(null));
  return g;
}

function hline(grid, x1, x2, y, color) {
  const [a, b] = x1 <= x2 ? [x1, x2] : [x2, x1];
  for (let x = a; x <= b; x++) grid[y][x] = color;
}

function vline(grid, x, y1, y2, color) {
  const [a, b] = y1 <= y2 ? [y1, y2] : [y2, y1];
  for (let y = a; y <= b; y++) grid[y][x] = color;
}

function cell(grid, x, y, color) {
  grid[y][x] = color;
}

// Each level definition:
// { width, height, grid, stars:[{x,y}], start:{x,y,dir}, slots:{F1,F2,F3,F4,F5}, label }
// dir: 'up' | 'down' | 'left' | 'right'

const LEVELS = {

  // ---- Level 2 : Diagonal staircase (purple), 2-cell steps ---------------
  2: [
    (() => {
      const w = 8, h = 8;
      const g = blank(w, h);
      // zig-zag staircase, 2 cells per leg, climbing from bottom-left to top-right
      hline(g, 0, 1, 7, 'purple');
      vline(g, 1, 7, 5, 'purple');
      hline(g, 1, 3, 5, 'purple');
      vline(g, 3, 5, 3, 'purple');
      hline(g, 3, 5, 3, 'purple');
      vline(g, 5, 3, 1, 'purple');
      hline(g, 5, 7, 1, 'purple');
      return {
        label: 'Diagonal staircase',
        width: w, height: h, grid: g,
        stars: [{ x: 7, y: 1 }],
        start: { x: 0, y: 7, dir: 'right' },
        slots: { F1: 4, F2: 0, F3: 0, F4: 2, F5: 0 },
      };
    })(),
  ],

  // ---- Level 3 : two variants seen across sessions (§1.1, §8) -------------
  3: [
    // Variant A — "Valley": purple slopes down to a 2-cell orange bottom,
    // then back up to a single star; left slope is a decoy (no star at top).
    (() => {
      const w = 9, h = 4;
      const g = blank(w, h);
      // decoy left slope (purple) — dead top, no reward
      cell(g, 0, 0, 'purple');
      cell(g, 1, 0, 'purple');
      cell(g, 1, 1, 'purple');
      cell(g, 2, 1, 'purple');
      cell(g, 2, 2, 'purple');
      cell(g, 3, 2, 'purple');
      cell(g, 3, 3, 'purple');
      // orange valley bottom (2 cells) — robot starts here
      hline(g, 4, 5, 3, 'orange');
      // right slope (purple) climbing back up to the star
      cell(g, 6, 3, 'purple');
      cell(g, 6, 2, 'purple');
      cell(g, 7, 2, 'purple');
      cell(g, 7, 1, 'purple');
      cell(g, 8, 1, 'purple');
      cell(g, 8, 0, 'purple');
      return {
        label: 'Valley (variant A)',
        width: w, height: h, grid: g,
        stars: [{ x: 8, y: 0 }],
        start: { x: 4, y: 3, dir: 'right' },
        slots: { F1: 5, F2: 0, F3: 3, F4: 3, F5: 0 },
      };
    })(),
    // Variant B — straight diagonal staircase, solid teal, with a 2-cell
    // orange marker partway along.
    (() => {
      const w = 8, h = 8;
      const g = blank(w, h);
      cell(g, 0, 7, 'teal'); cell(g, 1, 7, 'teal'); cell(g, 1, 6, 'teal');
      cell(g, 2, 6, 'teal'); cell(g, 2, 5, 'teal');
      cell(g, 3, 5, 'orange'); cell(g, 3, 4, 'orange'); // 2-cell orange marker
      cell(g, 4, 4, 'teal'); cell(g, 4, 3, 'teal');
      cell(g, 5, 3, 'teal'); cell(g, 5, 2, 'teal');
      cell(g, 6, 2, 'teal'); cell(g, 6, 1, 'teal');
      cell(g, 7, 1, 'teal'); cell(g, 7, 0, 'teal');
      return {
        label: 'Straight diagonal (variant B)',
        width: w, height: h, grid: g,
        stars: [{ x: 7, y: 0 }],
        start: { x: 0, y: 7, dir: 'right' },
        slots: { F1: 5, F2: 4, F3: 2, F4: 3, F5: 0 },
      };
    })(),
  ],

  // ---- Level 4 : two T-junction variants (§8) ------------------------------
  4: [
    // Variant A — vertical orange column (star at top) meets a horizontal
    // purple row; the column continues down in orange to the robot start.
    (() => {
      const w = 7, h = 7;
      const g = blank(w, h);
      vline(g, 3, 6, 0, 'orange');        // full column, orange
      hline(g, 0, 6, 3, 'purple');        // crossbar row (decoy arms)
      cell(g, 3, 3, 'orange');            // junction cell stays part of the column
      return {
        label: 'T-junction (variant A)',
        width: w, height: h, grid: g,
        stars: [{ x: 3, y: 0 }],
        start: { x: 3, y: 6, dir: 'up' },
        slots: { F1: 5, F2: 0, F3: 4, F4: 3, F5: 0 },
      };
    })(),
    // Variant B — "sideways T": teal row with one purple cell partway, and a
    // short teal stub dropping to an orange dead end below it (decoy).
    (() => {
      const w = 7, h = 5;
      const g = blank(w, h);
      hline(g, 0, 6, 2, 'teal');
      cell(g, 3, 2, 'purple');            // single conditional cell mid-row
      cell(g, 3, 3, 'teal');              // stub down
      cell(g, 3, 4, 'orange');            // dead end, decoy — no star
      return {
        label: 'Sideways T (variant B)',
        width: w, height: h, grid: g,
        stars: [{ x: 6, y: 2 }],
        start: { x: 0, y: 2, dir: 'right' },
        slots: { F1: 5, F2: 4, F3: 2, F4: 3, F5: 0 },
      };
    })(),
  ],

  // ---- Level 5 : TWO stars, cross shape (§8) -------------------------------
  5: [
    (() => {
      const w = 5, h = 8;
      const g = blank(w, h);
      vline(g, 4, 1, 6, 'orange');
      cell(g, 4, 0, 'purple');            // top star tile (purple)
      cell(g, 4, 7, 'orange');
      cell(g, 4, 6, 'purple');            // bottom star tile (purple)
      hline(g, 2, 4, 7, 'teal');          // branch: teal...
      hline(g, 0, 2, 7, 'orange');        // ...then orange, to robot start
      return {
        label: 'Two-star cross',
        width: w, height: h, grid: g,
        stars: [{ x: 4, y: 0 }, { x: 4, y: 6 }],
        start: { x: 0, y: 7, dir: 'right' },
        slots: { F1: 5, F2: 3, F3: 4, F4: 3, F5: 2 },
      };
    })(),
  ],

  // ---- Level 6 : straight corridor, single star (§8) -----------------------
  6: [
    (() => {
      const w = 5, h = 1;
      const g = blank(w, h);
      cell(g, 0, 0, 'teal');
      cell(g, 1, 0, 'purple');
      cell(g, 2, 0, 'teal');
      cell(g, 3, 0, 'purple');
      cell(g, 4, 0, 'teal');
      return {
        label: 'Straight corridor',
        width: w, height: h, grid: g,
        stars: [{ x: 4, y: 0 }],
        start: { x: 0, y: 0, dir: 'right' },
        slots: { F1: 4, F2: 3, F3: 0, F4: 2, F5: 2 },
      };
    })(),
  ],

  // ---- Level 7 : closed rectangular loop (§8) ------------------------------
  7: [
    (() => {
      const w = 5, h = 4;
      const g = blank(w, h);
      hline(g, 0, 4, 0, 'teal');
      hline(g, 0, 4, 3, 'teal');
      vline(g, 0, 0, 3, 'teal');
      vline(g, 4, 0, 3, 'teal');
      cell(g, 0, 0, 'purple');            // one purple corner
      return {
        label: 'Closed loop',
        width: w, height: h, grid: g,
        stars: [{ x: 2, y: 3 }],
        start: { x: 0, y: 1, dir: 'up' },
        slots: { F1: 6, F2: 4, F3: 0, F4: 3, F5: 2 },
      };
    })(),
  ],

  // ---- Level 8 : dense 5x5 star field (§8) ---------------------------------
  8: [
    (() => {
      const w = 5, h = 5;
      const g = blank(w, h);
      const stars = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const onCross = (x === 2 || y === 2);
          g[y][x] = onCross ? 'teal' : 'orange';
          if (!onCross) stars.push({ x, y });
        }
      }
      return {
        label: 'Dense star field',
        width: w, height: h, grid: g,
        stars,
        start: { x: 2, y: 2, dir: 'up' },
        slots: { F1: 5, F2: 5, F3: 5, F4: 4, F5: 3 },
      };
    })(),
  ],

  // ---- Level 9 : large multi-star maze, reference-only reconstruction -----
  9: [
    (() => {
      const w = 11, h = 11;
      const g = blank(w, h);
      const colors = ['purple', 'teal', 'orange'];
      // deterministic pseudo-random winding maze so it's reproducible
      let seed = 9001;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      let x = 0, y = 5;
      g[y][x] = colors[Math.floor(rnd() * 3)];
      const path = [{ x, y }];
      for (let i = 0; i < 70; i++) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [dx, dy] = dirs[Math.floor(rnd() * 4)];
        const nx = Math.min(w - 1, Math.max(0, x + dx));
        const ny = Math.min(h - 1, Math.max(0, y + dy));
        x = nx; y = ny;
        g[y][x] = colors[Math.floor(rnd() * 3)];
        path.push({ x, y });
      }
      // scatter ~15 stars on distinct path cells, excluding the start
      const seen = new Set();
      const stars = [];
      for (const p of path) {
        const key = p.x + ',' + p.y;
        if (seen.has(key) || (p.x === 0 && p.y === 5)) continue;
        seen.add(key);
        if (stars.length < 15 && rnd() > 0.55) stars.push(p);
      }
      return {
        label: 'Large multi-star maze',
        width: w, height: h, grid: g,
        stars,
        start: { x: 0, y: 5, dir: 'right' },
        slots: { F1: 6, F2: 6, F3: 6, F4: 5, F5: 4 },
      };
    })(),
  ],
};

// Order the exam presents puzzle slots in (loops if the clock runs long).
const LEVEL_ORDER = [2, 3, 4, 5, 6, 7, 8, 9];

function pickLevel(levelNumber) {
  const pool = LEVELS[levelNumber];
  const def = pool[Math.floor(Math.random() * pool.length)];
  return JSON.parse(JSON.stringify(def)); // deep copy, each attempt is independent
}
