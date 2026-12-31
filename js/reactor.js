// The reactor sits inside the jet's nozzle. It is the hero object, and later the engine.
import * as T from '../vendor/three.min.js';

const { cos, sin, PI } = Math;
export const ACCENT = 0x4fb4ff;

const noise = `
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+7.1;a*=.5;}return s;}`;
export { noise };

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.12, 'rgba(190,226,255,.55)'); g.addColorStop(.35, 'rgba(79,180,255,.16)'); g.addColorStop(1, 'rgba(79,180,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new T.CanvasTexture(c);
}

export function buildReactor() {
  const group = new T.Group();
  const steel = new T.MeshStandardMaterial({ color: 0x9aa4ab, metalness: .95, roughness: .28, side: T.DoubleSide });
  const dark = new T.MeshStandardMaterial({ color: 0x1b2024, metalness: .8, roughness: .5, side: T.DoubleSide });
  const copper = new T.MeshStandardMaterial({ color: 0xb8754a, metalness: .95, roughness: .3 });
  const u = { time: { value: 0 }, power: { value: 1 }, tint: { value: new T.Color(ACCENT) } };
  const light = (frag, extra = {}) => new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide, ...extra,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float time,power;uniform vec3 tint;varying vec3 p;${noise}${frag}`
  });
  const mesh = (g, m, z = 0, parent = group) => { const o = new T.Mesh(g, m); o.position.z = z; parent.add(o); return o; };
  const ring = (inner, outer, depth, m, z, parent) => {
    const wall = T.mergeGeometries([
      new T.RingGeometry(inner, outer, 96).translate(0, 0, depth / 2),
      new T.CylinderGeometry(outer, outer, depth, 96, 1, true).rotateX(PI / 2),
      new T.CylinderGeometry(inner, inner, depth, 96, 1, true).rotateX(PI / 2)]);
    return mesh(wall, m, z, parent);
  };

  mesh(new T.CircleGeometry(.86, 96), dark, -.34);

  // Compressor blades turning behind everything
  const fan = new T.Group(); group.add(fan);
  const blades = new T.InstancedMesh(new T.BoxGeometry(.4, .052, .008), steel, 36), o = new T.Object3D();
  for (let i = 0; i < 36; i++) { const a = i / 36 * PI * 2; o.position.set(cos(a) * .56, sin(a) * .56, -.22); o.rotation.set(0, 0, a); o.rotateX(.85); o.updateMatrix(); blades.setMatrixAt(i, o.matrix); }
  fan.add(blades);

  // Lit channel between core and coils
  mesh(new T.RingGeometry(.235, .435, 128), light(`void main(){
    float r=length(p.xy),a=atan(p.y,p.x);
    float band=smoothstep(.235,.27,r)*smoothstep(.435,.38,r);
    float flow=fbm(vec2(a*5.+time*.8,r*18.-time*.6));
    float seg=smoothstep(.02,.07,abs(fract(a/6.28318*30.)-.5));
    gl_FragColor=vec4(mix(tint,vec3(1.),.35+.5*flow)*(.5+.9*flow)*power,band*mix(.45,1.,seg)*min(1.,power));}`), -.08);

  // Core
  mesh(new T.CircleGeometry(.2, 96), light(`void main(){
    float r=length(p.xy)/.2,a=atan(p.y,p.x);
    float fil=fbm(vec2(a*3.,r*3.-time*1.4))+fbm(vec2(-a*4.+2.,r*5.-time));
    float c=1.-smoothstep(.0,1.,r);
    gl_FragColor=vec4(mix(tint,vec3(1.),clamp(c*1.5+fil*.25,0.,1.))*(.7+c*.9+fil*.35)*power,smoothstep(1.,.93,r));}`), .1);

  ring(.198, .232, .16, steel, .06);
  ring(.435, .462, .12, steel, -.02);
  ring(.655, .69, .2, steel, -.04);
  ring(.69, .8, .1, dark, -.1);

  // Ten wound coils around the channel
  const N = 10, windings = 7;
  const wind = new T.InstancedMesh(new T.BoxGeometry(.215, .013, .135), copper, N * windings);
  const block = new T.InstancedMesh(new T.BoxGeometry(.19, .125, .1), dark, N);
  const clamp = new T.InstancedMesh(new T.BoxGeometry(.24, .02, .16), steel, N * 2);
  const bolt = new T.InstancedMesh(new T.CylinderGeometry(.013, .013, .03, 6).rotateX(PI / 2), steel, N * 3);
  for (let i = 0; i < N; i++) {
    const a = (i + .5) / N * PI * 2;
    const put = (m, k, r, t, z) => { o.position.set(cos(a) * r - sin(a) * t, sin(a) * r + cos(a) * t, z); o.rotation.set(0, 0, a); o.updateMatrix(); m.setMatrixAt(k, o.matrix); };
    put(block, i, .558, 0, -.02);
    for (let w = 0; w < windings; w++) put(wind, i * windings + w, .558, (w - (windings - 1) / 2) * .0165, -.02);
    put(clamp, i * 2, .558, .076, -.02); put(clamp, i * 2 + 1, .558, -.076, -.02);
    for (let b = 0; b < 3; b++) put(bolt, i * 3 + b, .745, (b - 1) * .14, -.04);
  }
  group.add(block, wind, clamp, bolt);

  // Light leaking between coils
  mesh(new T.RingGeometry(.462, .655, 160), light(`void main(){
    float r=length(p.xy),a=atan(p.y,p.x);
    float gap=smoothstep(.3,.47,abs(fract(a/6.28318*10.)-.5));
    gl_FragColor=vec4(tint*1.3*power,gap*.8*smoothstep(.66,.5,r)*min(1.,power));}`), -.1);

  // Three struts carrying the core
  for (let i = 0; i < 3; i++) {
    const s = mesh(new T.BoxGeometry(.25, .026, .035), steel, .02), a = PI / 2 + i / 3 * PI * 2;
    s.position.set(cos(a) * .335, sin(a) * .335, .02); s.rotation.z = a;
  }

  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTexture(), blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false }));
  glow.position.z = .3; group.add(glow);
  const lamp = new T.PointLight(ACCENT, 3, 9, 1.6); lamp.position.z = .75; group.add(lamp);

  // Exhaust plume with shock diamonds
  const plumeMat = new T.ShaderMaterial({
    uniforms: { time: u.time, amount: { value: 0 }, tint: u.tint, day: { value: 0 } }, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'varying vec2 q;varying float rim;void main(){q=uv;vec3 n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);rim=abs(dot(n,normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform float time,amount,day;uniform vec3 tint;varying vec2 q;varying float rim;${noise}
      void main(){float l=q.y;float d=pow(.5+.5*cos(l*34.),3.)*(1.-l);
      float n=fbm(vec2(q.x*10.,l*7.-time*7.));
      float a=amount*pow(1.-l,1.7)*(.4+.7*d+.4*n)*pow(rim,1.4);
      vec3 c=mix(mix(tint,vec3(1.),.25+.6*d),mix(vec3(.05,.35,.8),vec3(.75,.92,1.),d),day);
      gl_FragColor=vec4(c,clamp(a,0.,1.));}`
  });
  const plume = new T.Mesh(new T.CylinderGeometry(.18, .62, 6.5, 48, 1, true).rotateX(PI / 2), plumeMat);
  plume.rotation.y = 0; plume.position.z = 3.5; group.add(plume);

  return {
    group,
    update(t, power, plumeAmount, day) {
      u.time.value = t; u.power.value = power;
      fan.rotation.z = -t * .9;
      glow.scale.setScalar(2.1 + power * .7); glow.material.opacity = (1 - day * .75) * Math.min(1, .55 * power);
      lamp.intensity = 2.6 * power * (1 - day * .5);
      plume.visible = plumeAmount > .01; plumeMat.uniforms.amount.value = plumeAmount; plumeMat.uniforms.day.value = day;
      plume.scale.set(1, 1, .8 + power * .2);
    }
  };
}
