// hud.js — everything the pilot reads: the DOM instrument panel (always on in
// chase view) and the painted cockpit dashboard with working gauges (cockpit view).

import { RINGS } from './world.js';

const $ = (id) => document.getElementById(id);
const els = {};

export function initHud() {
  for (const id of ['hud', 'alt', 'spd', 'hdg', 'thr', 'rings', 'time', 'score', 'flash', 'nextring', 'title', 'over', 'done', 'dash', 'status']) {
    els[id] = $(id);
  }
  return els;
}

const pad3 = (n) => String(Math.round(((n % 360) + 360) % 360)).padStart(3, '0');

export function updateHud(flight) {
  els.alt.textContent = Math.max(0, Math.round(flight.pos[1]));
  els.spd.textContent = Math.round(flight.speed * 3.6);
  els.hdg.textContent = pad3(-flight.yaw * 180 / Math.PI);
  els.thr.textContent = Math.round(flight.throttle * 100);
  els.rings.textContent = `${flight.ringsDone} / ${RINGS.length}`;
  const t = Math.max(0, Math.ceil(flight.timeLeft));
  els.time.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  els.score.textContent = flight.score;
  if (flight.ringsDone < RINGS.length) {
    const r = RINGS[flight.ringsDone].pos;
    const d = Math.round(Math.hypot(flight.pos[0] - r[0], flight.pos[1] - r[1], flight.pos[2] - r[2]));
    els.nextring.textContent = `➤ ring ${flight.ringsDone + 1} — ${d} m`;
    els.nextring.style.display = '';
  } else {
    els.nextring.textContent = '➤ all rings done — land on the runway!';
    els.nextring.style.display = '';
  }
}

let flashTimer = null;
export function flash(text) {
  els.flash.textContent = text;
  els.flash.style.opacity = '1';
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { els.flash.style.opacity = '0'; }, 1100);
}

export function setStatus(text) { els.status.textContent = text; }

/* ---------------- the cockpit dashboard ---------------- */

function gauge(ctx, x, y, r, draw) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0a1420'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#3f7fb8'; ctx.stroke();
  ctx.clip();
  draw(ctx, x, y, r);
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(160,220,255,.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

function needle(ctx, x, y, r, angle, colour = '#ffd75e') {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(2.6, 0); ctx.lineTo(0, -r * 0.78); ctx.lineTo(-2.6, 0);
  ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fillStyle = '#dfe9f2'; ctx.fill();
  ctx.restore();
}

function dialText(ctx, x, y, text, size = 11, colour = '#8fd0ff') {
  ctx.fillStyle = colour; ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
}

/** Paint the whole dashboard for this frame of flight. */
export function drawDash(flight) {
  const canvas = els.dash;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  // The coaming: a dark panel with a wood-brown rim, gauges in a row.
  ctx.fillStyle = '#10151d';
  ctx.beginPath(); ctx.roundRect(0, 18, W, H - 18, 26); ctx.fill();
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath(); ctx.roundRect(0, 18, W, 10, 5); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.roundRect(0, H - 16, W, 16, 8); ctx.fill();

  const cy = 118, r = 62;
  // Artificial horizon
  gauge(ctx, 95, cy, r, (c, x, y) => {
    c.save(); c.translate(x, y); c.rotate(-flight.roll);
    const py = Math.max(-46, Math.min(46, flight.pitch * 95));
    c.fillStyle = '#2f7fc4'; c.fillRect(-r, -r + py, r * 2, r);
    c.fillStyle = '#7a5230'; c.fillRect(-r, py, r * 2, r - py + r);
    c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-r, py); c.lineTo(r, py); c.stroke();
    c.restore();
    c.strokeStyle = '#ffd75e'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x - 26, y); c.lineTo(x - 8, y); c.moveTo(x + 8, y); c.lineTo(x + 26, y);
    c.moveTo(x, y); c.lineTo(x, y + 7); c.stroke();
  });
  dialText(ctx, 95, cy + r + 14, 'HORIZON');
  // Airspeed (km/h, 0..260)
  gauge(ctx, 245, cy, r, (c, x, y) => {
    for (let v = 0; v <= 260; v += 40) {
      const a = -Math.PI * 0.75 + (v / 260) * Math.PI * 1.5;
      dialText(c, x + Math.sin(a) * 40, y - Math.cos(a) * 40, String(v), 10, '#cfeaff');
    }
    needle(c, x, y, r, -Math.PI * 0.75 + (flight.speed * 3.6 / 260) * Math.PI * 1.5);
  });
  dialText(ctx, 245, cy + r + 14, 'SPEED km/h');
  // Altimeter (m, 0..400)
  gauge(ctx, 395, cy, r, (c, x, y) => {
    for (let v = 0; v < 400; v += 50) {
      const a = (v / 400) * Math.PI * 2;
      dialText(c, x + Math.sin(a) * 42, y - Math.cos(a) * 42, String(v / 10), 10, '#cfeaff');
    }
    needle(c, x, y, r, (Math.max(0, flight.pos[1]) / 400) * Math.PI * 2);
  });
  dialText(ctx, 395, cy + r + 14, 'ALT ×10 m');
  // Compass
  gauge(ctx, 545, cy, r, (c, x, y) => {
    const hdg = ((-flight.yaw * 180 / Math.PI) % 360 + 360) % 360;
    for (const [deg, label] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
      const a = ((deg - hdg) * Math.PI) / 180;
      dialText(c, x + Math.sin(a) * 42, y - Math.cos(a) * 42, label, 13, deg === 0 ? '#ff5347' : '#cfeaff');
    }
    c.fillStyle = '#ffd75e';
    c.beginPath(); c.moveTo(x, y - r + 6); c.lineTo(x - 6, y - r + 20); c.lineTo(x + 6, y - r + 20); c.closePath(); c.fill();
    dialText(c, x, y + 22, `${String(Math.round(hdg)).padStart(3, '0')}°`, 13, '#eaf6ff');
  });
  dialText(ctx, 545, cy + r + 14, 'HEADING');
  // Ring + time readout block
  ctx.fillStyle = '#0a1420';
  ctx.beginPath(); ctx.roundRect(648, cy - r, 96, r * 2, 12); ctx.fill();
  ctx.strokeStyle = '#3f7fb8'; ctx.lineWidth = 2; ctx.stroke();
  dialText(ctx, 696, cy - 34, 'RINGS', 10);
  dialText(ctx, 696, cy - 12, `${flight.ringsDone} / ${RINGS.length}`, 20, '#ffd75e');
  dialText(ctx, 696, cy + 18, 'TIME', 10);
  const t = Math.max(0, Math.ceil(flight.timeLeft));
  dialText(ctx, 696, cy + 40, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 18, flight.timeLeft < 20 ? '#ff5347' : '#eaf6ff');
}
