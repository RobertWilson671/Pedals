/**
 * audio.js — AudioContext, microphone, and playback nodes for Loop-1.
 *
 * Exports a single mutable `audio` object so all modules share the same
 * node references without circular imports.
 */
'use strict';

export const audio = {
  ctx:       null,
  sr:        44100,
  inGain:    null,   // mic input gain (controls input volume knob)
  loopGain:  null,   // loop playback gain (controls loop volume knob)
  monGain:   null,   // monitor pass-through (default off)
  proc:      null,   // ScriptProcessorNode — captures raw samples
  loopSrc:   null,   // AudioBufferSourceNode currently looping
  loopStartT: 0,     // ctx.currentTime when current loop started
};

/**
 * Initialise AudioContext and request microphone access.
 * Must be called from a user-gesture handler (button click).
 *
 * @param {function} onAudioProcess  - ScriptProcessor onaudioprocess callback
 * @param {number}   initInVol       - initial input gain (0–1)
 * @param {number}   initLoopVol     - initial loop gain (0–1)
 * @returns {boolean} true on success
 */
export async function initAudio(onAudioProcess, initInVol = 0.8, initLoopVol = 0.8) {
  if (audio.ctx) return true;
  try {
    audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    await audio.ctx.resume();
    audio.sr = audio.ctx.sampleRate;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });

    const micSrc    = audio.ctx.createMediaStreamSource(stream);
    audio.inGain    = audio.ctx.createGain();
    audio.inGain.gain.value = initInVol;
    micSrc.connect(audio.inGain);

    // ScriptProcessor must output somewhere to remain active (silent sink)
    audio.proc = audio.ctx.createScriptProcessor(4096, 1, 1);
    audio.proc.onaudioprocess = onAudioProcess;
    audio.inGain.connect(audio.proc);
    const sink = audio.ctx.createGain();
    sink.gain.value = 0;
    audio.proc.connect(sink);
    sink.connect(audio.ctx.destination);

    audio.monGain = audio.ctx.createGain();
    audio.monGain.gain.value = 0;
    audio.inGain.connect(audio.monGain);
    audio.monGain.connect(audio.ctx.destination);

    audio.loopGain = audio.ctx.createGain();
    audio.loopGain.gain.value = initLoopVol;
    audio.loopGain.connect(audio.ctx.destination);

    return true;
  } catch (_) {
    audio.ctx = null;
    return false;
  }
}

/** Stop and discard the currently-playing loop source node. */
export function killLoop() {
  if (audio.loopSrc) {
    try { audio.loopSrc.stop(); } catch (_) {}
    audio.loopSrc.disconnect();
    audio.loopSrc = null;
  }
}

/**
 * Create an AudioBufferSourceNode from samples and start it looping.
 * Caller is responsible for updating state after this returns.
 */
export function startLoopPlayback(samples) {
  killLoop();
  const buf = audio.ctx.createBuffer(1, samples.length, audio.sr);
  buf.copyToChannel(samples, 0);
  audio.loopSrc            = audio.ctx.createBufferSource();
  audio.loopSrc.buffer     = buf;
  audio.loopSrc.loop       = true;
  audio.loopSrc.connect(audio.loopGain);
  audio.loopSrc.start();
  audio.loopStartT         = audio.ctx.currentTime;
}
