/**
 * main.js — App entry point for Loop-1.
 *
 * Owns the state machine and wires audio, metronome, loop store, and UI
 * together. Nothing else should import from this file.
 */
import { audio, initAudio, killLoop, startLoopPlayback } from './audio.js';
import * as Metro  from './metronome.js';
import * as Store  from './loops.js';
import { setupKnob, setupSigKnob, buildBeatLeds, lightBeatLed, clearBeatLeds, setLcd, renderLoopList } from './ui.js';
import { exportWav } from '../../../shared/js/wav-export.js';

// ── Constants ─────────────────────────────────────────────────────────────────
const SIGS = [
  { l: '2/4', b: 2 },
  { l: '3/4', b: 3 },
  { l: '4/4', b: 4 },
  { l: '5/4', b: 5 },
  { l: '6/8', b: 6 },
];

const S = { IDLE: 'idle', CI: 'ci', REC: 'rec', PLAY: 'play', OVD: 'ovd' };

// ── App state ─────────────────────────────────────────────────────────────────
let state     = S.IDLE;
let bpm       = 120;
let sigI      = 2;      // index into SIGS — default 4/4
let barsCount = 4;
let inVol     = 0.8;
let loopVol   = 0.8;

// Recording
let chunks     = [];
let capturing  = false;
let ovdOffset  = 0;
let ciEndBeat  = 0;
let recTimer   = null;
let ovdTimer   = null;

// ── DOM refs ──────────────────────────────────────────────────────────────────
const lcdEl      = document.getElementById('lcd');
const beatLedsEl = document.getElementById('beatLeds');
const btnRec     = document.getElementById('btnRec');
const btnPlay    = document.getElementById('btnPlay');
const btnClear   = document.getElementById('btnClear');
const btnExp     = document.getElementById('btnExp');
const lblRec     = document.getElementById('lblRec');
const lblPlay    = document.getElementById('lblPlay');
const indRec     = document.getElementById('indRec');
const indPlay    = document.getElementById('indPlay');
const ledRec     = document.getElementById('ledRec');
const ledOvd     = document.getElementById('ledOvd');
const ledPlay    = document.getElementById('ledPlay');
const monCk      = document.getElementById('monCk');
const warnEl     = document.getElementById('warn');
const lpListEl   = document.getElementById('lpList');
const lpEmptyEl  = document.getElementById('lpEmpty');

// ── Audio process callback ────────────────────────────────────────────────────
function onAudioProcess(e) {
  if (!capturing) return;
  chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
}

// ── Metronome beat callback ───────────────────────────────────────────────────
function onBeat(b, bInBar) {
  lightBeatLed(beatLedsEl, bInBar);

  if (state === S.CI) {
    setLcd(lcdEl, 'COUNT IN  ' + (bInBar + 1));
    if (b >= ciEndBeat) beginRec();
  } else if (state === S.REC && barsCount > 0) {
    const bar = Math.floor((b - ciEndBeat) / SIGS[sigI].b) + 1;
    setLcd(lcdEl, 'REC  BAR ' + Math.min(bar, barsCount) + ' / ' + barsCount);
  }
}

// ── State machine ─────────────────────────────────────────────────────────────
async function pressRec() {
  switch (state) {
    case S.IDLE: await doCountIn(); break;
    case S.CI:   cancelCI();        break;
    case S.REC:  finishRec();       break;
    case S.PLAY: startOvd();        break;
    case S.OVD:  finishOvd();       break;
  }
}

async function doCountIn() {
  const ok = await initAudio(onAudioProcess, inVol, loopVol);
  if (!ok) { showWarn(); return; }
  chunks    = [];
  ciEndBeat = SIGS[sigI].b;   // 1 bar count-in
  setState(S.CI);
  Metro.start(audio.ctx, () => bpm, () => SIGS[sigI].b, onBeat);
  setLcd(lcdEl, 'COUNT IN  1');
}

function cancelCI() {
  Metro.stop();
  clearTimeout(recTimer);
  clearBeatLeds(beatLedsEl);
  setState(S.IDLE);
  setLcd(lcdEl, 'LOOP-1  READY');
}

function beginRec() {
  if (state !== S.CI) return;
  setState(S.REC);
  chunks    = [];
  capturing = true;
  clearTimeout(recTimer);
  if (barsCount > 0) {
    const ms = barsCount * SIGS[sigI].b * (60000 / bpm);
    recTimer = setTimeout(finishRec, ms);
    setLcd(lcdEl, 'REC  BAR 1 / ' + barsCount);
  } else {
    setLcd(lcdEl, 'REC  FREE');
  }
}

function finishRec() {
  if (state !== S.REC) return;
  clearTimeout(recTimer);
  capturing = false;
  if (!chunks.length) { setState(S.IDLE); setLcd(lcdEl, 'LOOP-1  READY'); return; }
  Store.store.masterSamples = Store.merge(chunks);
  chunks = [];
  Metro.stop();
  clearBeatLeds(beatLedsEl);
  Store.addLoop(bpm, SIGS[sigI].l, audio.sr);
  refreshLoopList();
  playLoop();
}

function playLoop() {
  startLoopPlayback(Store.store.masterSamples);
  setState(S.PLAY);
  setLcd(lcdEl, 'PLAYING');
}

function startOvd() {
  if (state !== S.PLAY) return;
  const elapsed = audio.ctx.currentTime - audio.loopStartT;
  ovdOffset = Math.round(elapsed * audio.sr) % Store.store.masterSamples.length;
  chunks    = [];
  capturing = true;
  clearTimeout(ovdTimer);
  // Overdub auto-ends after exactly one loop length so timing stays tight
  ovdTimer  = setTimeout(finishOvd, (Store.store.masterSamples.length / audio.sr) * 1000);
  setState(S.OVD);
  setLcd(lcdEl, 'OVERDUBBING');
}

function finishOvd() {
  if (state !== S.OVD) return;
  clearTimeout(ovdTimer);
  capturing = false;
  const ns  = Store.merge(chunks);
  chunks    = [];
  Store.mixIn(ns, ovdOffset);
  Store.syncActiveLoop();
  refreshLoopList();
  playLoop();
}

function pressPlay() {
  if (state === S.PLAY) {
    killLoop();
    setState(S.IDLE);
    setLcd(lcdEl, 'STOPPED');
  } else if (state === S.IDLE && Store.store.masterSamples) {
    if (!audio.ctx) {
      initAudio(onAudioProcess, inVol, loopVol).then(ok => { if (ok) playLoop(); });
    } else {
      playLoop();
    }
  }
}

function pressClear() {
  clearTimeout(recTimer);
  clearTimeout(ovdTimer);
  capturing = false;
  chunks    = [];
  killLoop();
  Metro.stop();
  clearBeatLeds(beatLedsEl);
  Store.store.masterSamples = null;
  Store.store.activeLoopId  = null;
  refreshLoopList();
  setState(S.IDLE);
  setLcd(lcdEl, 'LOOP-1  READY');
}

// ── UI state renderer ─────────────────────────────────────────────────────────
function setState(s) {
  state = s;

  btnRec.className  = 'stomp srec';
  btnPlay.className = 'stomp splay';
  if (s === S.CI)   btnRec.classList.add('ci');
  if (s === S.REC)  btnRec.classList.add('rec');
  if (s === S.OVD)  btnRec.classList.add('ovd');
  if (s === S.PLAY) btnPlay.classList.add('playing');

  const recLabel = { [S.IDLE]: 'RECORD', [S.CI]: 'CANCEL', [S.REC]: 'FINISH', [S.PLAY]: 'OVERDUB', [S.OVD]: 'FINISH' };
  lblRec.textContent = recLabel[s] || 'RECORD';

  if (s === S.IDLE) { btnPlay.disabled = !Store.store.masterSamples; lblPlay.textContent = 'PLAY'; }
  else if (s === S.PLAY) { btnPlay.disabled = false; lblPlay.textContent = 'STOP'; }
  else { btnPlay.disabled = true; lblPlay.textContent = 'STOP'; }

  btnClear.disabled = !(s === S.IDLE || s === S.PLAY) || !Store.store.masterSamples;
  btnExp.disabled   = !Store.store.masterSamples;

  ledRec.classList.toggle('on',  s === S.REC);
  ledOvd.classList.toggle('on',  s === S.OVD);
  ledPlay.classList.toggle('on', s === S.PLAY);

  const recC = s === S.REC || s === S.CI ? '#ff2200' : s === S.OVD ? '#ff8800' : null;
  indRec.style.cssText  = recC ? `background:${recC};box-shadow:0 0 6px ${recC};border-color:${recC}` : 'background:#111;box-shadow:none;border-color:#252525';
  indPlay.style.cssText = s === S.PLAY ? 'background:#2255ee;box-shadow:0 0 6px #2255ee;border-color:#2255ee' : 'background:#111;box-shadow:none;border-color:#252525';
}

// ── Loop list ─────────────────────────────────────────────────────────────────
function refreshLoopList() {
  renderLoopList(lpListEl, lpEmptyEl, Store.store.loops, Store.store.activeLoopId, {
    onLoad(id) {
      const samples = Store.loadLoop(id);
      if (!samples) return;
      refreshLoopList();
      if (!audio.ctx) initAudio(onAudioProcess, inVol, loopVol).then(ok => { if (ok) playLoop(); });
      else playLoop();
    },
    onExport(id) {
      const lp = Store.store.loops.find(l => l.id === id);
      if (lp) exportWav(lp.samples, audio.sr || 44100, lp.name.toLowerCase().replace(/\s+/g, '_') + '.wav');
    },
    onDelete(id) {
      const wasActive = Store.deleteLoop(id);
      if (wasActive) {
        clearTimeout(ovdTimer);
        killLoop();
        setState(S.IDLE);
        setLcd(lcdEl, 'LOOP-1  READY');
      }
      refreshLoopList();
      if (!wasActive) setState(state); // refresh button states
    },
    onRename(id, name) { Store.renameLoop(id, name); },
  });
}

// ── Warning banner ────────────────────────────────────────────────────────────
function showWarn() {
  warnEl.style.display = 'block';
  setTimeout(() => warnEl.style.display = 'none', 5000);
}

// ── Knob setup ────────────────────────────────────────────────────────────────
setupKnob(document.getElementById('kBpm'), document.getElementById('vBpm'), 40, 240, bpm, v => {
  bpm = Math.round(v);
});

setupSigKnob(document.getElementById('kSig'), document.getElementById('vSig'), SIGS, sigI, idx => {
  sigI = idx;
  buildBeatLeds(beatLedsEl, SIGS[sigI].b);
});

setupKnob(document.getElementById('kIn'), document.getElementById('vIn'), 0, 100, inVol * 100, v => {
  inVol = v / 100;
  if (audio.inGain) audio.inGain.gain.value = inVol;
});

setupKnob(document.getElementById('kLoop'), document.getElementById('vLoop'), 0, 100, loopVol * 100, v => {
  loopVol = v / 100;
  if (audio.loopGain) audio.loopGain.gain.value = loopVol;
});

// ── Bars selector ─────────────────────────────────────────────────────────────
document.querySelectorAll('.bb').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.bb').forEach(b => b.classList.remove('act'));
    btn.classList.add('act');
    barsCount = parseInt(btn.dataset.b, 10);
  });
});

// ── Button handlers ───────────────────────────────────────────────────────────
btnRec.addEventListener('click',   pressRec);
btnPlay.addEventListener('click',  pressPlay);
btnClear.addEventListener('click', pressClear);
btnExp.addEventListener('click',   () => {
  if (Store.store.masterSamples) exportWav(Store.store.masterSamples, audio.sr, 'loop_current.wav');
});
monCk.addEventListener('change', () => {
  if (audio.monGain) audio.monGain.gain.value = monCk.checked ? 1 : 0;
});

// ── Back to board ─────────────────────────────────────────────────────────────
document.getElementById('btnHome')?.addEventListener('click', () => {
  window.location.href = '../../index.html';
});

// ── Boot ──────────────────────────────────────────────────────────────────────
buildBeatLeds(beatLedsEl, SIGS[sigI].b);
setState(S.IDLE);
refreshLoopList();
setLcd(lcdEl, 'LOOP-1  READY');
