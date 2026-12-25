// Records the highlights: every drawn frame is copied to a canvas with its captions and handed to the browser's own video encoder
import { captions, fill } from './card.js';
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
export const canFilm = () => typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream && TYPES.some(t => MediaRecorder.isTypeSupported(t));
export function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
export function makeFilm({ big, sound, ready, failed }) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }); [c.width, c.height] = big ? [1920, 1080] : [1280, 720];
  const type = TYPES.find(t => MediaRecorder.isTypeSupported(t)), st = c.captureStream(30), parts = []; let on = true; sound?.getAudioTracks().forEach(t => st.addTrack(t));
  const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: big ? 11e6 : 7e6, audioBitsPerSecond: 160e3 }), ext = type.startsWith('video/mp4') ? 'mp4' : 'webm', free = () => { on = false; st.getVideoTracks().forEach(t => t.stop()); document.removeEventListener('visibilitychange', hide); };
  // nothing is drawn while the tab is hidden, so the film waits too
  const hide = () => { try { if (document.hidden && rec.state === 'recording') rec.pause(); else if (!document.hidden && rec.state === 'paused') rec.resume(); } catch { /* already stopped */ } }; document.addEventListener('visibilitychange', hide);
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; rec.onerror = () => { if (on) { free(); failed(); } }; rec.onstop = () => { const ok = on; free(); if (ok) { const b = new Blob(parts, { type: type.split(';')[0] }); if (b.size) ready(b, ext); else failed(); } };
  let begun = false; return {
    canvas: c, frame(src, info, t) { if (!on) return; fill(g, src, c.width, c.height); captions(g, c.width, c.height, info, t); if (!begun) { begun = true; rec.start(1000); } },
    stop() { if (rec.state !== 'inactive') rec.stop(); else if (on) { free(); failed(); } }, cancel() { on = false; if (rec.state !== 'inactive') rec.stop(); free(); } };
}
