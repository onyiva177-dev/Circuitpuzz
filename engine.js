// ============================================================================
// PUZZLE ENGINE
// Implements the mechanics confirmed in the spec against robozzle-js:
//   - 5 functions, F1-F3 colour-locked (purple/teal/orange), F4/F5 uncoloured
//   - every slot is a (condition, command) pair (§5.1)
//   - F1 is always the unconditional entry point (§5.2)
//   - move / turn / call semantics, void = death, star collection,
//     "collect every star" win condition (§4)
//   - global 1000-tick safety cap, no per-instruction repeat limit (§5.1)
// ============================================================================

const FUNCTION_META = {
  F1: { color: 'purple', icon: 'F1' },
  F2: { color: 'teal', icon: 'F2' },
  F3: { color: 'orange', icon: 'F3' },
  F4: { color: null, icon: '0' },
  F5: { color: null, icon: '1' },
};

const TICK_CAP = 1000;

const DIR_DELTA = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

const TURN_LEFT = { up: 'left', left: 'down', down: 'right', right: 'up' };
const TURN_RIGHT = { up: 'right', right: 'down', down: 'left', left: 'up' };

class Engine {
  constructor(levelDef) {
    this.level = levelDef;
    // program[fn] = array of {condition, command} | null, length = slots[fn]
    this.program = {};
    for (const fn of Object.keys(FUNCTION_META)) {
      const n = levelDef.slots[fn] || 0;
      this.program[fn] = new Array(n).fill(null);
    }
    this.resetRunState();
  }

  resetRunState() {
    this.robot = { x: this.level.start.x, y: this.level.start.y, dir: this.level.start.dir };
    this.starsRemaining = JSON.parse(JSON.stringify(this.level.stars));
    this.stack = []; // [{fn, pointer}]
    this.status = 'idle'; // idle | running | died | correct | emptyStack | infiniteLoop
    this.ticks = 0;
    this.message = null;
  }

  visibleFunctions() {
    return Object.keys(FUNCTION_META).filter((fn) => (this.level.slots[fn] || 0) > 0);
  }

  tileColorAt(x, y) {
    if (y < 0 || y >= this.level.height || x < 0 || x >= this.level.width) return null;
    return this.level.grid[y][x];
  }

  currentTileColor() {
    return this.tileColorAt(this.robot.x, this.robot.y);
  }

  // Begin (or resume) execution. Returns false + sets emptyStack if F1 is empty.
  start() {
    if (this.status === 'died' || this.status === 'correct' || this.status === 'infiniteLoop') {
      return false; // must Reset first
    }
    const f1HasInstruction = this.program.F1.some((slot) => slot && slot.command);
    if (!f1HasInstruction) {
      this.status = 'emptyStack';
      this.message = 'EMPTY STACK';
      return false;
    }
    if (this.stack.length === 0) {
      this.stack.push({ fn: 'F1', pointer: 0 });
    }
    this.status = 'running';
    this.message = null;
    return true;
  }

  pause() {
    if (this.status === 'running') this.status = 'paused';
  }

  // Advance exactly one tick. A tick = evaluating exactly one program slot
  // (whether or not its condition fires). Returns the engine status after.
  step() {
    if (this.status === 'idle') {
      const started = this.start();
      if (!started) return this.status;
    }
    if (this.status !== 'running' && this.status !== 'paused') return this.status;
    this.status = 'running';

    // Pop any finished frames.
    while (this.stack.length > 0) {
      const top = this.stack[this.stack.length - 1];
      const len = this.program[top.fn].length;
      if (top.pointer >= len) {
        this.stack.pop();
      } else {
        break;
      }
    }
    if (this.stack.length === 0) {
      // Returned all the way up without collecting every star — just goes idle.
      this.status = 'idle';
      return this.status;
    }

    this.ticks++;
    if (this.ticks > TICK_CAP) {
      this.status = 'infiniteLoop';
      this.message = 'INFINITE LOOP';
      return this.status;
    }

    const frame = this.stack[this.stack.length - 1];
    const slot = this.program[frame.fn][frame.pointer];
    frame.pointer++; // advance regardless of whether this slot fires

    if (!slot || !slot.command) {
      return this.status; // empty slot = no-op
    }

    const tileColor = this.currentTileColor();
    if (slot.condition && slot.condition !== tileColor) {
      return this.status; // condition doesn't match — skip
    }

    this._execute(slot.command);
    return this.status;
  }

  _execute(command) {
    if (command === 'left') {
      this.robot.dir = TURN_LEFT[this.robot.dir];
      return;
    }
    if (command === 'right') {
      this.robot.dir = TURN_RIGHT[this.robot.dir];
      return;
    }
    if (command === 'forward') {
      const { dx, dy } = DIR_DELTA[this.robot.dir];
      const nx = this.robot.x + dx;
      const ny = this.robot.y + dy;
      const color = this.tileColorAt(nx, ny);
      if (color === null) {
        this.robot.x = nx;
        this.robot.y = ny;
        this.status = 'died';
        this.message = 'YOU DIED!';
        return;
      }
      this.robot.x = nx;
      this.robot.y = ny;
      const starIdx = this.starsRemaining.findIndex((s) => s.x === nx && s.y === ny);
      if (starIdx !== -1) {
        this.starsRemaining.splice(starIdx, 1);
        if (this.starsRemaining.length === 0) {
          this.status = 'correct';
          this.message = 'CORRECT!';
        }
      }
      return;
    }
    if (command.startsWith('call')) {
      const fn = command.slice(4); // 'callF1' -> 'F1' etc; also handles callF4/callF5
      if ((this.level.slots[fn] || 0) > 0) {
        this.stack.push({ fn, pointer: 0 });
      }
      // calling a function with 0 configured slots is a harmless no-op
      return;
    }
  }

  // Flattened look-ahead across the active call stack, capped at 40 icons,
  // per spec §5.3 (stack preview strip is a look-ahead, not a history log).
  stackPreview(cap = 40) {
    const out = [];
    for (let i = this.stack.length - 1; i >= 0 && out.length < cap; i--) {
      const frame = this.stack[i];
      const slots = this.program[frame.fn];
      for (let p = frame.pointer; p < slots.length && out.length < cap; p++) {
        out.push(slots[p]); // may be null (empty slot)
      }
    }
    return out;
  }
}
