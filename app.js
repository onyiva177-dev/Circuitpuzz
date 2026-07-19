(() => {
  'use strict';

  const EXAM_MS = 90 * 60 * 1000; // §9: 90-minute clock, non-pausable once started
  const STORAGE_KEY = 'circuit-puzzle-last-attempt';
  const SPEEDS = [1, 2, 4];
  const TICK_MS_BASE = 380;

  // ---- DOM refs ----
  const $ = (id) => document.getElementById(id);
  const views = { start: $('view-start'), play: $('view-play'), end: $('view-end') };

  const el = {
    btnStart: $('btn-start'),
    btnRestart: $('btn-restart'),
    btnHow: $('btn-how'),
    btnHowClose: $('btn-how-close'),
    modalHow: $('modal-how'),
    lastAttempt: $('last-attempt'),
    lastAttemptValue: $('last-attempt-value'),
    installBanner: $('install-banner'),
    btnInstall: $('btn-install'),

    timerValue: $('timer-value'),
    timerFill: $('timer-fill'),
    timerDot: $('timer-dot'),
    levelLabel: $('level-label'),
    levelName: $('level-name'),

    btnPlay: $('btn-play'),
    btnStep: $('btn-step'),
    btnReset: $('btn-reset'),
    btnClear: $('btn-clear'),
    btnSpeed: $('btn-speed'),
    speedValue: $('speed-value'),
    btnQuit: $('btn-quit'),

    messageBar: $('message-bar'),
    board: $('board'),
    stackStrip: $('stack-strip'),
    programEditor: $('program-editor'),
    toolbarRow1: $('toolbar-row1'),
    toolbarRow2: $('toolbar-row2'),
    endSummary: $('end-summary'),
  };

  // ---- app state ----
  let examEndAt = null;
  let examTimerHandle = null;
  let levelOrderIdx = 0;
  let engine = null;
  let armedCommand = null;   // 'forward' | 'left' | 'right' | 'callF1'...'callF5'
  let armedCondition = null; // null | 'purple' | 'teal' | 'orange'
  let autoRunHandle = null;
  let speedIdx = 0;
  let solvedCount = 0;
  let highestLevel = 0;

  const COMMAND_ICONS = {
    forward: '<svg viewBox="0 0 24 24"><path d="M12 3l7 7h-4v11h-6V10H5z"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M8 5L3 10l5 5v-3.2C13 11.8 16 14 17 19c.3-6.5-2.6-10.6-9-11.2V5z"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M16 5l5 5-5 5v-3.2C11 11.8 8 14 7 19c-.3-6.5 2.6-10.6 9-11.2V5z"/></svg>',
  };

  function callLabel(fn) { return FUNCTION_META[fn].icon; }

  // ==========================================================================
  // VIEW SWITCHING
  // ==========================================================================
  function showView(name) {
    Object.values(views).forEach((v) => v.classList.remove('view--active'));
    views[name].classList.add('view--active');
  }

  // ==========================================================================
  // LOCAL RECORD (§11.4 — per-device most-recent-attempt outcome)
  // ==========================================================================
  function loadLastAttempt() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }
  function saveLastAttempt(record) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(record)); } catch (e) { /* ignore */ }
  }
  function renderLastAttempt() {
    const rec = loadLastAttempt();
    if (!rec) { el.lastAttempt.hidden = true; return; }
    el.lastAttempt.hidden = false;
    const when = new Date(rec.timestamp).toLocaleDateString();
    el.lastAttemptValue.textContent =
      `Reached Level ${rec.levelReached} · ${rec.solvedCount} solved · ${when}`;
  }

  // ==========================================================================
  // EXAM CLOCK — §9: 90 minutes, cannot be paused or restarted once started
  // ==========================================================================
  function startExamClock() {
    examEndAt = Date.now() + EXAM_MS;
    if (examTimerHandle) clearInterval(examTimerHandle);
    examTimerHandle = setInterval(tickExamClock, 250);
    tickExamClock();
  }
  function tickExamClock() {
    const remaining = Math.max(0, examEndAt - Date.now());
    const totalSec = Math.floor(remaining / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    el.timerValue.textContent = `${m}m ${s}s`;
    el.timerValue.classList.toggle('is-low', remaining < 5 * 60 * 1000);
    const frac = 1 - remaining / EXAM_MS;
    el.timerDot.style.left = `${Math.min(100, Math.max(0, frac * 100))}%`;
    if (remaining <= 0) {
      clearInterval(examTimerHandle);
      endAttempt();
    }
  }

  function endAttempt() {
    stopAutoRun();
    saveLastAttempt({
      timestamp: Date.now(),
      levelReached: highestLevel || LEVEL_ORDER[0],
      solvedCount,
    });
    el.endSummary.innerHTML =
      `Puzzles solved: <strong>${solvedCount}</strong><br>` +
      `Highest level reached: <strong>Level ${highestLevel || LEVEL_ORDER[0]}</strong>`;
    showView('end');
  }

  // ==========================================================================
  // LEVEL / ENGINE LIFECYCLE
  // ==========================================================================
  function beginAttempt() {
    levelOrderIdx = 0;
    solvedCount = 0;
    highestLevel = 0;
    speedIdx = 0;
    updateSpeedButton();
    startExamClock();
    loadLevel();
    showView('play');
  }

  function loadLevel() {
    const levelNumber = LEVEL_ORDER[levelOrderIdx % LEVEL_ORDER.length];
    highestLevel = Math.max(highestLevel, levelNumber);
    const def = pickLevel(levelNumber);
    engine = new Engine(def);
    armedCommand = null;
    armedCondition = null;
    el.levelLabel.textContent = `Level ${levelNumber}`;
    el.levelName.textContent = def.label;
    renderAll();
  }

  function nextLevel() {
    levelOrderIdx++;
    loadLevel();
  }

  // ==========================================================================
  // RUN CONTROL
  // ==========================================================================
  function stopAutoRun() {
    if (autoRunHandle) { clearInterval(autoRunHandle); autoRunHandle = null; }
    el.btnPlay.classList.remove('is-running');
    el.btnPlay.querySelector('.icon-play').hidden = false;
    el.btnPlay.querySelector('.icon-pause').hidden = true;
  }

  function togglePlay() {
    if (autoRunHandle) {
      engine.pause();
      stopAutoRun();
      renderAll();
      return;
    }
    const ok = engine.start();
    renderAll();
    if (!ok) return;
    el.btnPlay.classList.add('is-running');
    el.btnPlay.querySelector('.icon-play').hidden = true;
    el.btnPlay.querySelector('.icon-pause').hidden = false;
    const interval = Math.max(60, TICK_MS_BASE / SPEEDS[speedIdx]);
    autoRunHandle = setInterval(() => {
      const status = engine.step();
      renderAll();
      if (status !== 'running') {
        stopAutoRun();
        if (status === 'correct') handleSolved();
      }
    }, interval);
  }

  function doStep() {
    engine.step();
    renderAll();
    if (engine.status !== 'running' && engine.status !== 'paused') {
      stopAutoRun();
      if (engine.status === 'correct') handleSolved();
    }
  }

  function handleSolved() {
    solvedCount++;
    setTimeout(() => { if (views.play.classList.contains('view--active')) nextLevel(); }, 900);
  }

  function doReset() {
    stopAutoRun();
    engine.resetRunState();
    renderAll();
  }

  function doClear() {
    stopAutoRun();
    for (const fn of Object.keys(engine.program)) {
      engine.program[fn].fill(null);
    }
    engine.resetRunState();
    armedCommand = null;
    armedCondition = null;
    renderAll();
  }

  function cycleSpeed() {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    updateSpeedButton();
    if (autoRunHandle) { // restart interval at new speed
      clearInterval(autoRunHandle);
      const interval = Math.max(60, TICK_MS_BASE / SPEEDS[speedIdx]);
      autoRunHandle = setInterval(() => {
        const status = engine.step();
        renderAll();
        if (status !== 'running') {
          stopAutoRun();
          if (status === 'correct') handleSolved();
        }
      }, interval);
    }
  }
  function updateSpeedButton() { el.speedValue.textContent = `${SPEEDS[speedIdx]}x`; }

  // ==========================================================================
  // TOOLBAR interaction — two-step "pick a piece, then tap a slot" model
  // ==========================================================================
  function armCommand(cmd) {
    armedCommand = (armedCommand === cmd) ? null : cmd;
    renderToolbar();
  }
  function toggleCondition(color) {
    armedCondition = (armedCondition === color) ? null : color;
    renderToolbar();
  }
  function handleSlotClick(fn, idx) {
    if (engine.status === 'running') return;
    const slots = engine.program[fn];
    if (armedCommand) {
      slots[idx] = { condition: armedCondition, command: armedCommand };
    } else if (slots[idx]) {
      slots[idx] = null; // quick-clear a filled slot when nothing is armed
    }
    renderProgramEditor();
  }

  // ==========================================================================
  // RENDERING
  // ==========================================================================
  function renderAll() {
    renderMessageBar();
    renderBoard();
    renderStackStrip();
    renderProgramEditor();
    renderToolbar();
    el.btnPlay.disabled = false;
  }

  function renderMessageBar() {
    const msg = engine.message;
    if (!msg) { el.messageBar.hidden = true; return; }
    el.messageBar.hidden = false;
    el.messageBar.textContent = msg;
    el.messageBar.className = 'message-bar message-bar--' + engine.status;
  }

  function renderBoard() {
    const { width, height, grid } = engine.level;
    el.board.style.gridTemplateColumns = `repeat(${width}, 1fr)`;
    el.board.style.gridTemplateRows = `repeat(${height}, 1fr)`;
    el.board.innerHTML = '';
    const starSet = new Set(engine.starsRemaining.map((s) => `${s.x},${s.y}`));
    const rot = { up: 0, right: 90, down: 180, left: 270 }[engine.robot.dir];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const color = grid[y][x];
        const tile = document.createElement('div');
        tile.className = 'tile ' + (color ? `tile--${color}` : 'tile--void');
        if (starSet.has(`${x},${y}`)) {
          const star = document.createElement('div');
          star.className = 'tile__star';
          star.textContent = '★';
          tile.appendChild(star);
        }
        if (engine.robot.x === x && engine.robot.y === y) {
          const robot = document.createElement('div');
          robot.className = 'tile__robot';
          robot.style.transform = `rotate(${rot}deg)`;
          tile.appendChild(robot);
        }
        el.board.appendChild(tile);
      }
    }
  }

  function renderStackStrip() {
    const show = engine.status === 'running' || engine.status === 'paused';
    el.stackStrip.hidden = !show;
    if (!show) return;
    const preview = engine.stackPreview(40);
    el.stackStrip.innerHTML = '';
    for (const slot of preview) {
      const node = document.createElement('div');
      const color = slot && slot.condition ? slot.condition : null;
      node.className = 'stack-strip__node';
      node.style.background = color ? `var(--${color})` : 'var(--text-faint)';
      el.stackStrip.appendChild(node);
    }
  }

  function slotInnerHTML(slotData) {
    if (!slotData || !slotData.command) return '';
    const cmd = slotData.command;
    if (COMMAND_ICONS[cmd]) return COMMAND_ICONS[cmd];
    if (cmd.startsWith('call')) {
      const fn = cmd.slice(4);
      return `<span class="slot__label">${callLabel(fn)}</span>`;
    }
    return '';
  }

  function renderProgramEditor() {
    el.programEditor.innerHTML = '';
    for (const fn of engine.visibleFunctions()) {
      const row = document.createElement('div');
      row.className = 'fn-row';
      const label = document.createElement('div');
      label.className = `fn-row__label fn-row__label--${fn}`;
      label.textContent = callLabel(fn);
      row.appendChild(label);
      engine.program[fn].forEach((slotData, idx) => {
        const slotEl = document.createElement('div');
        slotEl.className = 'slot';
        if (slotData && slotData.command) {
          slotEl.classList.add('slot--filled');
          if (slotData.condition) slotEl.classList.add(`slot--cond-${slotData.condition}`);
        }
        slotEl.innerHTML = slotInnerHTML(slotData);
        slotEl.addEventListener('click', () => handleSlotClick(fn, idx));
        row.appendChild(slotEl);
      });
      el.programEditor.appendChild(row);
    }
  }

  function toolBtn({ id, cls, html, label, onClick }) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn ' + (cls || '');
    btn.innerHTML = html + (label ? `<span class="tool-btn__label">${label}</span>` : '');
    btn.addEventListener('click', onClick);
    if (id) btn.dataset.id = id;
    return btn;
  }

  function renderToolbar() {
    el.toolbarRow1.innerHTML = '';
    el.toolbarRow2.innerHTML = '';

    // Row 1: movement commands + condition swatches
    const movementCmds = [
      ['forward', COMMAND_ICONS.forward, 'Fwd'],
      ['left', COMMAND_ICONS.left, 'L'],
      ['right', COMMAND_ICONS.right, 'R'],
    ];
    for (const [cmd, html, label] of movementCmds) {
      const btn = toolBtn({ html, label, onClick: () => armCommand(cmd) });
      if (armedCommand === cmd) btn.classList.add('is-armed');
      el.toolbarRow1.appendChild(btn);
    }
    for (const color of ['purple', 'teal', 'orange']) {
      const btn = toolBtn({
        cls: `tool-btn--swatch-${color}`,
        html: '',
        onClick: () => toggleCondition(color),
      });
      if (armedCondition === color) btn.classList.add('is-armed');
      el.toolbarRow1.appendChild(btn);
    }

    // Row 2: function calls, only for functions with slots configured on this puzzle
    for (const fn of engine.visibleFunctions()) {
      const cmd = 'call' + fn;
      const btn = toolBtn({
        html: `<span class="tool-btn__label">${callLabel(fn)}</span>`,
        label: 'Call',
        onClick: () => armCommand(cmd),
      });
      if (armedCommand === cmd) btn.classList.add('is-armed');
      el.toolbarRow2.appendChild(btn);
    }
  }

  // ==========================================================================
  // EVENT WIRING
  // ==========================================================================
  el.btnStart.addEventListener('click', beginAttempt);
  el.btnRestart.addEventListener('click', beginAttempt);
  el.btnHow.addEventListener('click', () => { el.modalHow.hidden = false; });
  el.btnHowClose.addEventListener('click', () => { el.modalHow.hidden = true; });
  el.modalHow.addEventListener('click', (e) => { if (e.target === el.modalHow) el.modalHow.hidden = true; });

  el.btnPlay.addEventListener('click', togglePlay);
  el.btnStep.addEventListener('click', doStep);
  el.btnReset.addEventListener('click', doReset);
  el.btnClear.addEventListener('click', doClear);
  el.btnSpeed.addEventListener('click', cycleSpeed);
  el.btnQuit.addEventListener('click', () => {
    if (confirm('End this attempt now? Your remaining time will be forfeited.')) {
      examEndAt = Date.now();
      tickExamClock();
    }
  });

  // ==========================================================================
  // PWA install prompt
  // ==========================================================================
  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    el.installBanner.hidden = false;
  });
  el.btnInstall.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    el.installBanner.hidden = true;
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {/* offline install optional */});
    });
  }

  // ---- init ----
  renderLastAttempt();
})();
