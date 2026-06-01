/**
 * loops.js — Loop data store and audio-buffer operations for Loop-1.
 *
 * Pure data module — no DOM, no AudioContext.
 * All mutations go through the exported functions so callers stay consistent.
 */
'use strict';

export const store = {
  loops:        [],
  masterSamples: null,   // Float32Array currently in use
  activeLoopId:  null,
  counter:       0,
};

// ── Buffer utilities ──────────────────────────────────────────────────────────

/** Concatenate an array of Float32Arrays into one. */
export function merge(chunks) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out   = new Float32Array(total);
  let offset  = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}

/**
 * Mix newSamples into store.masterSamples starting at startOffset (wraps).
 * Applies soft-clip (Math.tanh) to prevent harsh digital clipping.
 */
export function mixIn(newSamples, startOffset) {
  const L = store.masterSamples.length;
  for (let i = 0; i < newSamples.length; i++) {
    const p = (startOffset + i) % L;
    store.masterSamples[p] = Math.tanh(store.masterSamples[p] + newSamples[i]);
  }
}

// ── Loop registry ─────────────────────────────────────────────────────────────

/**
 * Save the current masterSamples as a new loop entry.
 * @param {number} bpm
 * @param {string} sig  - e.g. "4/4"
 * @param {number} sr   - sample rate
 * @returns {number} the new loop id
 */
export function addLoop(bpm, sig, sr) {
  const id  = ++store.counter;
  store.loops.push({
    id,
    name:    'LOOP ' + id,
    samples: store.masterSamples.slice(),
    bpm,
    sig,
    dur:     (store.masterSamples.length / sr).toFixed(1),
  });
  store.activeLoopId = id;
  return id;
}

/**
 * Load a loop by id into masterSamples.
 * @returns {Float32Array|null}
 */
export function loadLoop(id) {
  const lp = store.loops.find(l => l.id === id);
  if (!lp) return null;
  store.masterSamples = lp.samples.slice();
  store.activeLoopId  = id;
  return store.masterSamples;
}

/**
 * Delete a loop by id.
 * @returns {boolean} true if the deleted loop was the active one
 */
export function deleteLoop(id) {
  const idx = store.loops.findIndex(l => l.id === id);
  if (idx >= 0) store.loops.splice(idx, 1);
  if (store.activeLoopId === id) {
    store.masterSamples = null;
    store.activeLoopId  = null;
    return true;
  }
  return false;
}

export function renameLoop(id, name) {
  const lp = store.loops.find(l => l.id === id);
  if (lp && name) lp.name = name;
}

/** Sync the stored loop entry with the current (post-overdub) masterSamples. */
export function syncActiveLoop() {
  const lp = store.loops.find(l => l.id === store.activeLoopId);
  if (lp && store.masterSamples) lp.samples = store.masterSamples.slice();
}
