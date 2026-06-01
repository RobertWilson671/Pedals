/**
 * ui.js — Pure DOM utilities for Loop-1.
 *
 * No state, no audio. Every function receives the DOM elements it needs
 * so there are no hidden global dependencies.
 */
'use strict';

// ── Knobs ─────────────────────────────────────────────────────────────────────

function rotDeg(v, mn, mx) { return ((v - mn) / (mx - mn)) * 270 - 135; }

/**
 * Bind a continuous drag-knob to a paired text <input>.
 * Dragging up increases value; editing the input and pressing Enter also works.
 *
 * @param {HTMLElement} knobEl
 * @param {HTMLInputElement} inputEl
 * @param {number} mn        - minimum value
 * @param {number} mx        - maximum value
 * @param {number} init      - initial value
 * @param {function} onChange - called with the new numeric value
 */
export function setupKnob(knobEl, inputEl, mn, mx, init, onChange) {
  let drag = false, startY = 0, startVal = init, cur = init;

  const set = (v, fromInput) => {
    cur = Math.max(mn, Math.min(mx, v));
    knobEl.style.transform = `rotate(${rotDeg(cur, mn, mx)}deg)`;
    if (!fromInput) inputEl.value = Math.round(cur);
    onChange(cur);
  };

  set(init, false);

  knobEl.addEventListener('mousedown', e => { drag = true; startY = e.clientY; startVal = cur; e.preventDefault(); });
  knobEl.addEventListener('touchstart', e => { drag = true; startY = e.touches[0].clientY; startVal = cur; e.preventDefault(); }, { passive: false });
  document.addEventListener('mousemove', e => { if (!drag) return; set(startVal + (startY - e.clientY) / 150 * (mx - mn)); });
  document.addEventListener('touchmove', e => { if (!drag) return; set(startVal + (startY - e.touches[0].clientY) / 150 * (mx - mn)); }, { passive: false });
  document.addEventListener('mouseup',  () => drag = false);
  document.addEventListener('touchend', () => drag = false);

  inputEl.addEventListener('change', () => {
    const v = parseFloat(inputEl.value);
    if (!isNaN(v)) set(v, true); else inputEl.value = Math.round(cur);
  });
  inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); inputEl.blur(); } });
}

/**
 * Bind a discrete snap-knob for time signature selection.
 * Dragging 40px per step; typing "3/4" also works.
 *
 * @param {HTMLElement}     knobEl
 * @param {HTMLInputElement} inputEl
 * @param {Array}           sigs      - array of { l: '4/4', b: 4 } objects
 * @param {number}          initIdx   - starting index into sigs
 * @param {function}        onSigChange - called with the new index
 */
export function setupSigKnob(knobEl, inputEl, sigs, initIdx, onSigChange) {
  const mx = sigs.length - 1;
  let drag = false, startY = 0, dragStartIdx = 0, curIdx = initIdx;

  const set = (i, fromInput) => {
    curIdx = Math.max(0, Math.min(mx, Math.round(i)));
    knobEl.style.transform = `rotate(${rotDeg(curIdx, 0, mx)}deg)`;
    if (!fromInput) inputEl.value = sigs[curIdx].l;
    onSigChange(curIdx);
  };

  set(initIdx, false);

  knobEl.addEventListener('mousedown', e => { drag = true; startY = e.clientY; dragStartIdx = curIdx; e.preventDefault(); });
  knobEl.addEventListener('touchstart', e => { drag = true; startY = e.touches[0].clientY; dragStartIdx = curIdx; e.preventDefault(); }, { passive: false });
  document.addEventListener('mousemove', e => { if (!drag) return; set(dragStartIdx + (startY - e.clientY) / 40); });
  document.addEventListener('touchmove', e => { if (!drag) return; set(dragStartIdx + (startY - e.touches[0].clientY) / 40); }, { passive: false });
  document.addEventListener('mouseup',  () => drag = false);
  document.addEventListener('touchend', () => drag = false);

  inputEl.addEventListener('change', () => {
    const match = sigs.findIndex(s => s.l === inputEl.value.trim());
    if (match >= 0) set(match, true); else inputEl.value = sigs[curIdx].l;
  });
  inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); inputEl.blur(); } });
}

// ── Beat LEDs ─────────────────────────────────────────────────────────────────

/** Rebuild LED dots to match the current time signature beat count. */
export function buildBeatLeds(container, count) {
  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const d = document.createElement('div');
    d.className = 'bld' + (i === 0 ? ' acc' : '');
    container.appendChild(d);
  }
}

/** Light the LED at beatInBar index; extinguish the previous one. */
export function lightBeatLed(container, idx) {
  container.querySelectorAll('.bld.on').forEach(l => l.classList.remove('on'));
  const leds = container.querySelectorAll('.bld');
  if (idx < leds.length) leds[idx].classList.add('on');
}

export function clearBeatLeds(container) {
  container.querySelectorAll('.bld.on').forEach(l => l.classList.remove('on'));
}

// ── LCD ───────────────────────────────────────────────────────────────────────

export function setLcd(el, text) { el.textContent = text.toUpperCase(); }

// ── Loop list ─────────────────────────────────────────────────────────────────

/**
 * Re-render the loop list panel.
 *
 * @param {HTMLElement} container - .lp-list element
 * @param {HTMLElement} emptyEl   - "no loops" placeholder
 * @param {Array}       loops     - from store.loops
 * @param {number|null} activeId
 * @param {{onLoad, onExport, onDelete, onRename}} callbacks
 */
export function renderLoopList(container, emptyEl, loops, activeId, { onLoad, onExport, onDelete, onRename }) {
  if (loops.length === 0) {
    emptyEl.style.display = 'block';
    container.innerHTML   = '';
    return;
  }
  emptyEl.style.display = 'none';
  container.innerHTML   = '';

  // Most-recent first
  [...loops].reverse().forEach(lp => {
    const item = document.createElement('div');
    item.className = 'lp-item' + (lp.id === activeId ? ' active' : '');
    item.innerHTML = `
      <div class="lp-name-row">
        <span class="lp-num">#${lp.id}</span>
        <input class="lp-name-inp" type="text" value="${lp.name}" spellcheck="false">
      </div>
      <div class="lp-meta">${lp.bpm} BPM &middot; ${lp.sig} &middot; ${lp.dur}s</div>
      <div class="lp-actions">
        <button class="lp-btn load">LOAD</button>
        <button class="lp-btn wav">WAV</button>
        <button class="lp-btn del">&#x2715;</button>
      </div>`;
    container.appendChild(item);

    item.querySelector('.lp-name-inp').addEventListener('change', e => onRename(lp.id, e.target.value.trim()));
    item.querySelector('.lp-btn.load').addEventListener('click', e => { e.stopPropagation(); onLoad(lp.id); });
    item.querySelector('.lp-btn.wav').addEventListener('click',  e => { e.stopPropagation(); onExport(lp.id); });
    item.querySelector('.lp-btn.del').addEventListener('click',  e => { e.stopPropagation(); onDelete(lp.id); });
  });
}
