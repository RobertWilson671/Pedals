/**
 * metronome.js — Visual-only beat scheduler for Loop-1.
 *
 * Uses AudioContext.currentTime for drift-free scheduling.
 * No audio clicks are emitted — the beat is communicated via the onBeat callback
 * so the UI can flash LEDs.
 */
'use strict';

let _ctx       = null;
let _getBpm    = null;   // () => number
let _getSigB   = null;   // () => number  (beats per bar)
let _onBeat    = null;   // (globalBeat, beatInBar) => void

let metroOn    = false;
let nextBeat   = 0;
let gBeat      = 0;
let timer      = null;

const LOOKAHEAD_S  = 0.15;   // schedule this far ahead (seconds)
const SCHEDULE_MS  = 25;     // polling interval (ms)

/**
 * Start the metronome.
 * @param {AudioContext} ctx
 * @param {function} getBpm      - live getter so BPM changes take effect immediately
 * @param {function} getSigBeats - live getter for beats-per-bar
 * @param {function} onBeat      - fired at visual beat time: (globalBeat, beatInBar)
 */
export function start(ctx, getBpm, getSigBeats, onBeat) {
  _ctx     = ctx;
  _getBpm  = getBpm;
  _getSigB = getSigBeats;
  _onBeat  = onBeat;
  if (metroOn) return;
  gBeat    = 0;
  nextBeat = ctx.currentTime + 0.04;
  metroOn  = true;
  schedule();
}

/** Stop the metronome. Safe to call when already stopped. */
export function stop() {
  metroOn = false;
  clearTimeout(timer);
}

export function isRunning() { return metroOn; }

function schedule() {
  if (!metroOn) return;
  const interval = 60 / _getBpm();
  const sigBeats = _getSigB();

  while (nextBeat < _ctx.currentTime + LOOKAHEAD_S) {
    const b      = gBeat;
    const t      = nextBeat;
    const bInBar = b % sigBeats;
    const delay  = Math.max(0, (t - _ctx.currentTime) * 1000);

    setTimeout(() => { if (_onBeat) _onBeat(b, bInBar); }, delay);

    gBeat++;
    nextBeat += interval;
  }

  timer = setTimeout(schedule, SCHEDULE_MS);
}
