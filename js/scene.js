// One fixed canvas behind the page. Markers in the HTML ([data-key]) name a camera pose;
// scrolling blends between the poses on either side of the middle of the screen.
import * as T from '../vendor/three.min.js';
import { buildJet, NOZZLE_Z } from './jet.js';
import { buildReactor, noise } from './reactor.js';

const D = Math.PI / 180;
// az: 0 looks from behind, 90 from the right wing, 180 at the nose. sx/sy shift the subject across the screen.
// day: 0 night, 1 daylight. body: how lit the airframe is. m: overrides for tall, narrow screens.
const base = { az: 0, el: 0, dist: 20, tx: 0, ty: 0, tz: 0, sx: 0, sy: 0, roll: 0, pitch: 0, px: 0, py: 0, pz: 0, day: 1, body: 1, plume: .5, power: 1 };
const POSES = {
  hero:     { az: 6, el: 3, dist: 3.85, tz: NOZZLE_Z, sx: .235, day: 0, body: 0, plume: 0, power: 1, m: { dist: 6.1, sx: 0, sy: .2 } },
  wake:     { az: 14, el: 8, dist: 11.5, tz: 6.5, sx: .28, day: .06, body: .4, plume: .25, power: 1.15, m: { dist: 14, sx: 0, sy: .2 } },
  reveal:   { az: 48, el: 24, dist: 19, tz: 1, sx: .14, roll: -8, day: .75, plume: .9, power: 1.2, m: { dist: 34, sx: 0, sy: .16 } },
  climb:    { az: 150, el: 15, dist: 27, sx: .235, roll: 16, day: 1, plume: .7, m: { dist: 40, sx: 0, sy: .27 } },
  control:  { az: 0, el: 13, dist: 24, tz: 2, sx: .235, sy: .02, day: 1, plume: .55, m: { dist: 27, sx: 0, sy: .2 } },
  passIn:   { az: 78, el: -8, dist: 17, pz: 26, roll: 10, day: 1, plume: 1, m: { dist: 24 } },
  passMid:  { az: 84, el: -6, dist: 18, pz: 0, roll: 24, day: 1, plume: 1, m: { dist: 27 } },
  passOut:  { az: 90, el: -4, dist: 17, pz: -30, roll: 38, day: 1, plume: 1, m: { dist: 24 } },
  topIn:    { az: 0, el: 86, dist: 24, pz: 24, day: 1, plume: 1, m: { dist: 34 } },
  topMid:   { az: 0, el: 80, dist: 19, pz: 0, roll: -6, day: 1, plume: 1, m: { dist: 32 } },
  topOut:   { az: 0, el: 70, dist: 24, pz: -30, roll: -20, day: 1, plume: 1, m: { dist: 34 } },
  away:     { az: -16, el: 7, dist: 18, tz: 5, sx: .27, sy: .04, roll: 12, day: .12, body: .55, plume: .7, power: 1.2, m: { dist: 24, sx: 0, sy: .22 } },
  home:     { az: -5, el: 3, dist: 5.2, tz: NOZZLE_Z, sx: .22, day: 0, body: .1, plume: .08, power: 1.1, m: { dist: 7.4, sx: 0, sy: .24 } }
};

export function createScene(canvas, { reduced }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 200);

  // Sky
  const sky = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { day: { value: 0 }, time: { value: 0 }, asp: { value: 1 }, off: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `varying vec2 v;uniform float day,time,asp,off;${noise}
      void main(){vec2 p=vec2(v.x*asp,v.y);
      vec3 night=mix(vec3(.020,.026,.034),vec3(.030,.044,.060),smoothstep(1.,0.,v.y));
      vec3 dawn=mix(vec3(.10,.22,.36),vec3(.62,.72,.79),smoothstep(1.,-.1,v.y));
      vec3 noon=mix(vec3(.42,.66,.86),vec3(.93,.96,.97),smoothstep(1.05,.1,v.y));
      vec3 c=day<.5?mix(night,dawn,smoothstep(0.,.5,day)):mix(dawn,noon,smoothstep(.5,1.,day));
      float n=fbm(vec2(p.x*1.1+time*.035,p.y*4.2+off+p.x*.25));
      n=smoothstep(.46,.86,n)*smoothstep(1.,.25,v.y);
      c=mix(c,vec3(.98,.99,1.),n*.75*smoothstep(.35,1.,day));
      c+=(hash(gl_FragCoord.xy)-.5)/255.;
      gl_FragColor=vec4(c,1.);}`
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), sky); quad.frustumCulled = false; quad.renderOrder = -1; scene.add(quad);

  // Soft studio reflections for the metal
  const env = new T.Scene(), pm = new T.PMREMGenerator(renderer);
  env.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){float h=p.y;vec3 c=mix(vec3(.16,.19,.22),vec3(.62,.74,.86),smoothstep(-.3,.7,h));c+=vec3(2.4)*smoothstep(.9,.97,dot(p,normalize(vec3(.5,.75,.3))));c+=vec3(.7)*smoothstep(.06,.0,abs(h-.12));gl_FragColor=vec4(c,1.);}'
  })));
  scene.environment = pm.fromScene(env, .02).texture; pm.dispose();
  const hemi = new T.HemisphereLight(0xdcecff, 0x8c9094, 1), sun = new T.DirectionalLight(0xfff4e2, 3);
  sun.position.set(6, 12, 5); scene.add(hemi, sun);

  const rig = new T.Group(), jet = buildJet(), reactor = buildReactor();
  reactor.group.position.z = NOZZLE_Z - .35; reactor.group.scale.setScalar(.98);
  jet.group.add(reactor.group); rig.add(jet.group); scene.add(rig);

  let keys = [], w = 1, h = 1, narrow = false, boost = 0, boostTo = 0, mx = 0, my = 0, px = 0, py = 0, t = 0, last = 0, dirty = true, rollExtra = 0, ailExtra = 0;
  const pose = { ...base };
  const pick = n => { const p = POSES[n]; const q = { ...base, ...p, ...(narrow ? p.m : null) }; if (!narrow) q.dist *= Math.max(1, 1.6 * h / w) ** (q.dist > 8 ? 1.6 : 1); return q; };

  function measure() {
    w = canvas.clientWidth; h = canvas.clientHeight; narrow = w / h < .85;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, narrow ? 1.75 : 2));
    renderer.setSize(w, h, false); cam.aspect = w / h; sky.uniforms.asp.value = w / h;
    keys = [...document.querySelectorAll('[data-key]')].map(e => ({ y: e.getBoundingClientRect().top + scrollY - innerHeight / 2, p: pick(e.dataset.key), name: e.dataset.key })).sort((a, b) => a.y - b.y);
    // On phones, fit the reactor into the space above the words, whatever height the browser leaves.
    if (narrow) for (const [name, box, copy] of [['hero', '.hero', '.hero-copy'], ['home', '.contact>.grid', '.contact-copy']]) {
      const top = document.querySelector(copy).getBoundingClientRect().top - document.querySelector(box).getBoundingClientRect().top;
      const bottom = top - (name === 'hero' ? 44 : 20), size = Math.max(150, Math.min(bottom - 60, w * 1.12)), mid = bottom - size / 2;
      for (const k of keys) if (k.name === name) { k.p.dist = 1.02 * h / (size * Math.tan(16 * D)); k.p.sy = .5 - mid / h; }
      if (name === 'hero') { const c = document.getElementById('core').style; c.setProperty('--y', mid + 'px'); c.setProperty('--d', size * .78 + 'px'); c.setProperty('--s', size * .5 + 12 + 'px'); }
    }
    dirty = true;
  }

  function blend(y) {
    let i = 0; while (i < keys.length - 2 && y > keys[i + 1].y) i++;
    const a = keys[i], b = keys[i + 1]; if (!b) return a?.name;
    let k = Math.min(1, Math.max(0, (y - a.y) / Math.max(1, b.y - a.y)));
    // These two changes happen while a reading section covers the sky, so cut instead of flying.
    if (reduced || a.name === 'passOut' || a.name === 'topOut') k = Math.round(k); else k = k * k * (3 - 2 * k);
    for (const f in base) pose[f] = a.p[f] + (b.p[f] - a.p[f]) * k;
    return k < .5 ? a.name : b.name;
  }

  function frame(now, visible) {
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    if (!visible && !dirty) return pose;
    dirty = false; if (!reduced) t += dt;
    const e = r => 1 - Math.exp(-dt * r);
    boost += (boostTo - boost) * e(boostTo ? 2.2 : 3.5); px += (mx - px) * e(4); py += (my - py) * e(4);
    const name = blend(scrollY), close = pose.dist < 8 ? 1 : .35, idle = reduced ? 0 : 1;

    const az = (pose.az + px * 9 * close) * D, el = (pose.el - py * 6 * close) * D;
    cam.position.set(pose.tx + Math.sin(az) * Math.cos(el) * pose.dist, pose.ty + Math.sin(el) * pose.dist, pose.tz + Math.cos(az) * Math.cos(el) * pose.dist);
    cam.up.set(0, 1, 0); cam.lookAt(pose.tx, pose.ty, pose.tz);
    cam.setViewOffset(w, h, -pose.sx * w, pose.sy * h, w, h);

    const far = pose.dist > 8 ? idle : 0;
    rig.position.set(pose.px, pose.py + Math.sin(t * .9) * .09 * far, pose.pz);
    rig.rotation.set(pose.pitch * D + Math.sin(t * .7) * .008 * far, 0, pose.roll * D + Math.sin(t * .6) * .014 * far + rollExtra, 'YXZ');
    jet.deflect(ailExtra + Math.sin(t * 1.3) * .05 * far, Math.sin(t * .7) * .1 * far);

    const day = pose.day, lit = pose.body;
    sky.uniforms.day.value = day; sky.uniforms.time.value = t; sky.uniforms.off.value = scrollY / h * .12;
    scene.environmentIntensity = .16 + lit * (.35 + day * .5);
    hemi.intensity = lit * (.15 + day * 1.1); sun.intensity = lit * (.5 + day * 2.7);
    jet.line.opacity = .1 + .3 * day;
    const hum = reduced ? 1 : 1 + Math.sin(t * 2.1) * .035 + Math.sin(t * 13) * .012;
    reactor.update(t * (1 + boost * .2), pose.power * hum + boost * .55, Math.min(1.2, pose.plume + boost * .4), day);
    renderer.render(scene, cam);
    pose.name = name;
    return pose;
  }

  return {
    measure, frame,
    point(x, y) { if (!reduced) { mx = x; my = y; } },
    hold(on) { boostTo = on ? 1 : 0; },
    attitude(roll, ail) { rollExtra = roll; ailExtra = ail; }
  };
}
