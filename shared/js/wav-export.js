/**
 * Encode a mono Float32Array as a 16-bit PCM WAV file and trigger download.
 * @param {Float32Array} samples  - audio samples in [-1, 1]
 * @param {number}       sampleRate
 * @param {string}       filename - e.g. "loop_1.wav"
 */
export function exportWav(samples, sampleRate, filename = 'export.wav') {
  const n   = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v   = new DataView(buf);

  const str = (offset, s) => {
    for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
  };

  str(0,  'RIFF');
  v.setUint32(4,  36 + n * 2, true);
  str(8,  'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16,           true);  // chunk size
  v.setUint16(20, 1,            true);  // PCM
  v.setUint16(22, 1,            true);  // mono
  v.setUint32(24, sampleRate,   true);
  v.setUint32(28, sampleRate*2, true);  // byte rate
  v.setUint16(32, 2,            true);  // block align
  v.setUint16(34, 16,           true);  // bits per sample
  str(36, 'data');
  v.setUint32(40, n * 2, true);

  let off = 44;
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    off += 2;
  }

  const a = document.createElement('a');
  a.href     = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
