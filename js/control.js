// Roll-axis control loop: PD controller, lagging and limited aileron, light damping.
const LEVEL = 1.5 * Math.PI / 180;

export function createControl({ onAttitude }) {
  const $ = id => document.getElementById(id);
  const kp = $('kp'), kd = $('kd'), trace = $('trace'), g = trace.getContext('2d'), verdict = $('verdict');
  let roll = 0, rate = 0, ail = 0, gust = 0, held = false, log = [], clock = 0, since = null, said = '', settled = 0, cross = 0, w = 0, h = 0;

  const say = s => { if (s !== said) verdict.textContent = said = s; };
  const labels = () => { $('kp-o').value = (+kp.value).toFixed(1); $('kd-o').value = (+kd.value).toFixed(1); };
  const disturb = () => { since = clock; settled = 0; cross = 0; say('Correcting.'); };
  for (const s of [kp, kd]) s.addEventListener('input', () => { labels(); if (Math.abs(roll) > LEVEL) disturb(); });
  $('gust').addEventListener('click', () => { gust = .28; disturb(); });
  $('reset').addEventListener('click', () => { kp.value = 6; kd.value = 3; labels(); if (Math.abs(roll) > LEVEL) disturb(); });
  labels();

  const grab = $('grab'); let gx = 0, r0 = 0;
  grab.addEventListener('pointerdown', e => { held = true; gx = e.clientX; r0 = roll; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', e => { if (held) { roll = Math.max(-1.5, Math.min(1.5, r0 - (e.clientX - gx) / 170)); rate = 0; say('Let go to hand over control.'); } });
  const drop = () => { if (held) { held = false; disturb(); } };
  grab.addEventListener('pointerup', drop); grab.addEventListener('pointercancel', drop); grab.addEventListener('lostpointercapture', drop);

  function step(dt) {
    clock += dt;
    if (held) { ail += (Math.max(-1, Math.min(1, -roll)) - ail) * dt * 10; return; }
    const ask = Math.max(-1, Math.min(1, (-kp.value * roll - kd.value * rate) / 6));
    ail += (ask - ail) * dt / .09;
    const push = gust > 0 ? 9 : 0; gust -= dt;
    const before = roll;
    rate += (ail * 9 - rate * .35 + push) * dt; roll += rate * dt;
    if (before * roll < 0 && Math.abs(rate) > .25) cross++;
    if (Math.abs(roll) > Math.PI) roll -= Math.sign(roll) * 2 * Math.PI;
    if (since === null) return;
    settled = Math.abs(roll) < LEVEL && Math.abs(rate) < .06 ? settled + dt : 0;
    const took = clock - since;
    if (settled > .5) { say(`Level again after ${(took - .5).toFixed(1)} s${cross > 1 ? `, with ${cross} swings past level` : ''}.`); since = null; }
    else if (took > 7) say(+kp.value === 0 ? 'Correction is off, so nothing pulls it back to level.' : cross > 6 ? 'Oscillating. Add wobble resistance or correct less hard.' : 'Still settling.');
  }

  function size() {
    const d = Math.min(devicePixelRatio || 1, 2); w = trace.clientWidth; h = trace.clientHeight;
    trace.width = w * d; trace.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
  }
  function draw() {
    const left = 38, mid = h / 2, y = v => mid - v / 2 * (h / 2 - 6);
    g.clearRect(0, 0, w, h); g.font = '12px B612, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#10181f';
    for (const deg of [90, 0, -90]) {
      const yy = y(deg * Math.PI / 180); g.fillText(`${deg}°`, 0, yy);
      g.strokeStyle = deg ? 'rgba(16,24,31,.22)' : '#10181f'; g.lineWidth = 1; g.beginPath(); g.moveTo(left, yy); g.lineTo(w, yy); g.stroke();
    }
    g.strokeStyle = '#0a66c2'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); let prev = null;
    for (const [t, v] of log) { const x = w - (clock - t) / 6 * (w - left); if (prev === null || Math.abs(prev - v) > 3) g.moveTo(x, y(v)); else g.lineTo(x, y(v)); prev = v; }
    g.stroke();
  }

  return {
    size,
    tick(dt) {
      for (let n = Math.max(1, Math.round(dt / .004)), i = 0; i < n; i++) step(dt / n);
      log.push([clock, roll]); while (log.length && clock - log[0][0] > 6) log.shift();
      onAttitude(roll, ail); draw();
    }
  };
}
