import { createControl } from './control.js';

const $ = id => document.getElementById(id), all = s => [...document.querySelectorAll(s)];
const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
root.classList.add('js');

/* Illustrations drawn from numbers */
{
  const y = i => i < 40 ? 285 - i * 3.6 - Math.sin(i * .55) * 13 - Math.sin(i * 1.7) * 6 : 130 + (1 - Math.exp(-(i - 39) / 5)) * 150 + Math.sin(i * 1.3) * 5;
  const run = (a, b) => 'M' + Array.from({ length: b - a + 1 }, (_, k) => `${(40 + (a + k) * 6.6).toFixed(1)} ${y(a + k).toFixed(1)}`).join('L');
  $('guard').innerHTML = `<path class="ghost" d="M30 125H470"/><path d="${run(0, 39)}"/><path class="hit" d="${run(39, 64)}"/><circle class="dot" cx="${40 + 39 * 6.6}" cy="${y(39)}" r="10"/>`;
}

/* Ground support panel, following the Arduino sketch */
{
  const S = [['Pressure', 'PSI', 14.7, .4], ['Temperature', '°C', 21, .2], ['Flow', 'L/min', 0, .1], ['Voltage', 'V', 12.1, .03], ['Load cell', 'kg', 0, .3]];
  const open = { Main: false, Fuel: false, Oxidizer: false, Purge: false }, log = $('gse-log');
  $('sensors').innerHTML = S.map(([n, u], i) => `<li>${n}<b id="s${i}"></b></li>`).join('');
  $('servos').innerHTML = ['Gimbal X', 'Gimbal Y', 'Throttle'].map((n, i) => `<li>${n}<b id="v${i}"></b></li>`).join('');
  $('valves').innerHTML = Object.keys(open).map(n => `<button type="button" aria-pressed="false" data-v="${n}"><span>${n}</span><span>Closed</span></button>`).join('');
  const servo = [90, 90, 0], goal = [90, 90, 0]; let flow = 0, load = 0, seen = false;
  const paint = () => all('[data-v]').forEach(b => { const o = open[b.dataset.v]; b.setAttribute('aria-pressed', o); b.lastChild.textContent = o ? 'Open' : 'Closed'; });
  const read = () => {
    const n = Object.values(open).filter(Boolean).length, burn = open.Main && open.Fuel && open.Oxidizer;
    flow += ((open.Main ? n * 7 : open.Purge ? 4 : 0) - flow) * .2; load += ((burn ? 640 : 0) - load) * .12;
    goal[2] = burn ? 80 : 0; if (burn) { goal[0] = 90 + Math.sin(performance.now() / 900) * 6; goal[1] = 90 + Math.cos(performance.now() / 1100) * 6; } else goal[0] = goal[1] = 90;
    const v = [14.7 + flow * 3.1, 21 + load * .05, flow, 12.1 - n * .08, load];
    S.forEach(([, u, , j], i) => { $('s' + i).textContent = `${Math.max(0, v[i] + (v[i] > .5 ? (Math.random() - .5) * j : 0)).toFixed(i === 3 ? 2 : 1)} ${u}`; });
    servo.forEach((_, i) => { servo[i] += (goal[i] - servo[i]) * .35; $('v' + i).textContent = i < 2 ? `${Math.round(servo[i])}°` : `${Math.round(servo[i])}%`; });
  };
  $('valves').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return; const n = b.dataset.v; open[n] = !open[n]; paint();
    log.textContent = open.Main && open.Fuel && open.Oxidizer ? 'Main, fuel and oxidizer open. Load is rising.' : `${n} valve ${open[n] ? 'opened' : 'closed'}.`;
  });
  $('estop').addEventListener('click', () => { for (const k in open) open[k] = false; servo[0] = servo[1] = 90; servo[2] = 0; paint(); read(); log.textContent = 'Stopped. Valves closed, gimbal centred, throttle at zero.'; });
  read(); setInterval(() => seen && read(), 250);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe($('gse'));
}

/* Things that rise into place once */
{
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  const mark = (s, d = 0) => all(s).forEach(e => { e.classList.add('in'); if (d) e.style.setProperty('--d', d + 's'); io.observe(e); });
  mark('.head h2'); mark('.vision>.grid'); mark('.areas'); mark('.group'); mark('.launch'); mark('.launch-copy', .08); mark('.gse-copy', .06); mark('.rigbox', .1); mark('.more'); mark('.works>.w7'); mark('.works>.w5', .09); mark('.b5'); mark('.b7', .09);
}

$('copy').addEventListener('click', async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText('vedip295@gmail.com'); b.textContent = 'Copied'; } catch { b.textContent = 'Couldn’t copy'; }
  setTimeout(() => { b.textContent = 'Copy email'; }, 2000);
});

/* Bar, section state and the robot's path */
const bar = document.querySelector('.bar'), papers = all('.paper'), sheet = document.querySelector('.panel'), links = all('.bar nav a'), robot = document.querySelector('.robot'), path = robot.querySelector('.run'), bot = robot.querySelector('.bot'), len = path.getTotalLength();
function chrome(day) {
  const probe = 32, narrow = getComputedStyle(sheet).backgroundColor !== 'rgba(0, 0, 0, 0)', solid = (narrow ? [...papers, sheet] : papers).some(p => { const r = p.getBoundingClientRect(); return r.top < probe && r.bottom > probe; });
  bar.classList.toggle('solid', solid); bar.classList.toggle('day', solid || day > .4);
  let now = null; for (const l of links) if (document.querySelector(l.hash).getBoundingClientRect().top < innerHeight * .4) now = l;
  for (const l of links) l === now ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current');
  const r = robot.getBoundingClientRect(), k = reduced ? .7 : Math.min(1, Math.max(0, (innerHeight * .9 - r.top) / (innerHeight * .75)));
  if (r.bottom > 0 && r.top < innerHeight || reduced) {
    const a = path.getPointAtLength(len * k), b = path.getPointAtLength(Math.min(len, len * k + 2)), c = path.getPointAtLength(Math.max(0, len * k - 2));
    path.style.setProperty('--k', k); bot.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${Math.atan2(b.y - c.y, b.x - c.x) * 57.2958})`);
  }
}

let stage = null;
try { const { createScene } = await import('./scene.js'); stage = createScene($('stage'), { reduced }); }
catch (err) { console.warn('3D scene unavailable, using the flat version.', err); root.classList.add('flat'); }

const control = createControl({ onAttitude: (r, a) => stage?.attitude(r, a) }), zone = $('control');
let vis = true, inZone = false, prev = 0;
new IntersectionObserver(([e]) => { inZone = e.isIntersecting; if (!inZone) stage?.attitude(0, 0); }).observe(zone);
const covered = () => papers.some(p => { const r = p.getBoundingClientRect(); return r.top <= 0 && r.bottom >= innerHeight; });
const layout = () => { stage?.measure(); control.size(); };
layout(); addEventListener('resize', layout); new ResizeObserver(layout).observe(document.querySelector('main')); document.fonts?.ready.then(layout);

const core = $('core'), hold = on => { core.classList.toggle('on', on); stage?.hold(on); };
core.addEventListener('pointerdown', () => hold(true)); core.addEventListener('contextmenu', e => e.preventDefault());
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => hold(false));
core.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') hold(true); }); core.addEventListener('keyup', () => hold(false)); core.addEventListener('blur', () => hold(false));
if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => stage?.point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });

requestAnimationFrame(function loop(now) {
  const dt = Math.min(.05, (now - prev) / 1000 || .016); prev = now;
  if (inZone) control.tick(dt);
  vis = !covered();
  const pose = stage?.frame(now, vis);
  chrome(pose ? pose.day : scrollY > innerHeight * 2 ? 1 : 0);
  requestAnimationFrame(loop);
});
