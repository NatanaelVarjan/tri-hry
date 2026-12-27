// Spoločná 3D vrstva: renderer, žiara, načítanie modelov, oheň, pomôcky.
{
const T3 = THREE, V = (x, y, z) => new T3.Vector3(x, y, z); G.V = V;
// Lineárna hmla sa meria od stredu sveta, nie od kamery: tak vzniká kruh svetla okolo ohňa.
T3.ShaderChunk.fog_vertex = `#ifdef USE_FOG
#ifdef FOG_EXP2
vFogDepth = -mvPosition.z;
#else
vec4 fwp = vec4(transformed, 1.);
#ifdef USE_INSTANCING
fwp = instanceMatrix * fwp;
#endif
fwp = modelMatrix * fwp; float fan = atan(fwp.z, fwp.x); vFogDepth = length(fwp.xz) + sin(fan * 5.) * .22 + sin(fan * 11. + 1.) * .16;
#endif
#endif`;
// Šetrný režim (telefóny): bez dodatočných prechodov cez celý obraz, menej bodov, lacnejšie tiene.
T3.ShaderChunk.tonemapping_fragment += '\n#if defined( TONE_MAPPING )\ngl_FragColor.rgb = max(vec3(0.), mix(vec3(dot(gl_FragColor.rgb, vec3(.3, .59, .11))), gl_FragColor.rgb, 1.08));\n#endif';
let R, comp, bloom, pass, grade, env, q = 1, slow = 0, warm = 0, odd = 0; const libs = {};
G.gfx = async () => {
  if (R) return; R = G.R = new T3.WebGLRenderer({ canvas: $('gl'), antialias: G.eco, powerPreference: G.eco ? 'default' : 'high-performance' });
  R.toneMapping = T3.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = G.eco ? T3.PCFShadowMap : T3.PCFSoftShadowMap; G.aniso = Math.min(G.eco ? 2 : 8, R.capabilities.getMaxAnisotropy());
  const p = new T3.PMREMGenerator(R); env = G.env = p.fromScene(new T3.RoomEnvironment(), .04).texture;
  if (G.eco) { G.grade = { vig: { value: .3 }, flash: { value: 0 } }; return; }
  comp = new T3.EffectComposer(R, new T3.WebGLRenderTarget(4, 4, { type: T3.HalfFloatType, samples: 4 })); pass = new T3.RenderPass(new T3.Scene(), new T3.PerspectiveCamera()); bloom = new T3.UnrealBloomPass(new T3.Vector2(4, 4), .5, .6, .85);
  grade = new T3.ShaderPass({ uniforms: { tDiffuse: { value: null }, vig: { value: .3 }, flash: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;uniform float vig,flash;varying vec2 u;void main(){vec4 c=texture2D(tDiffuse,u);vec2 d=u-.5;c.rgb*=1.-vig*smoothstep(.12,.62,dot(d,d)*1.5);float l=dot(c.rgb,vec3(.3,.59,.11));c.rgb=mix(vec3(l),c.rgb,1.1);c.rgb=mix(c.rgb,vec3(1.,.96,.86),flash);gl_FragColor=c;}' });
  comp.addPass(pass); comp.addPass(bloom); comp.addPass(new T3.OutputPass()); comp.addPass(grade); G.grade = grade.uniforms;
};
G.fit = (w, h) => { if (!R) return; const d = Math.min(G.eco ? 1.5 : 2, devicePixelRatio || 1) * q; R.setPixelRatio(d); R.setSize(w, h, false); if (!comp) return; comp.setPixelRatio(d); comp.setSize(w, h); bloom.setSize(w * d / 2, h * d / 2); };
G.render = (v, dt, goal) => {
  // Tiene posúvajú počítadlo snímok; bez tohto by Three.js po snímke s tieňmi vynechal posun kostry (telo mešká za čiapkou).
  R.info.render.frame++;
  if (!comp) {
    if (vg !== v.vig) { vg = v.vig; $('cv').style.background = `radial-gradient(farthest-corner,#0000 42%,rgba(0,0,0,${(vg ?? .3) * .8}))`; }
    R.toneMappingExposure = v.exp ?? 1; R.shadowMap.autoUpdate = false; if (!(odd++ % (v.sh ?? 3))) R.shadowMap.needsUpdate = true; R.render(v.scene, v.cam); tune(dt, goal); return;
  }
  pass.scene = v.scene; pass.camera = v.cam; bloom.strength = v.bloom ?? .4; bloom.threshold = v.thr ?? .9; bloom.radius = .65; R.toneMappingExposure = v.exp ?? 1; G.grade.vig.value = v.vig ?? .3;
  bloom.enabled = q > .6; R.shadowMap.autoUpdate = false; if (!v.half || (odd ^= 1)) R.shadowMap.needsUpdate = true; comp.render(dt);
  tune(dt, goal);
};
// slabší telefón: postupne zníž rozlíšenie, nikdy nie počas načítania
let vg; const tune = (dt, goal) => { if (!goal) { slow = 0; return; } if ((warm += dt) > 2 && dt < .12) { slow += dt > goal * 1.45 ? 1 : -2; slow = Math.max(0, slow); if (slow > 45 && q > .55) { q -= .15; slow = 0; G.fit(G.W, G.H); } } };
G.resetWarm = () => { warm = slow = 0; };

// --- modely ---
const useImg = () => { const k = self.createImageBitmap; self.createImageBitmap = undefined; const l = new T3.GLTFLoader(); return { l, done: () => { self.createImageBitmap = k; } }; };
const bin = n => new Promise((ok, no) => { const t = document.createElement('script'); t.src = 'm/' + n + '.js'; t.onerror = () => no(Error('model ' + n)); t.onload = () => { const q = atob(self.MODELS[n]), u = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) u[i] = q.charCodeAt(i); delete self.MODELS[n]; t.remove(); ok(u.buffer); }; document.head.append(t); });
G.lib = async (...names) => { const { l, done } = useImg(); try { await Promise.all(names.map(async n => { if (libs[n]) return; const b = await bin(n); const g = await l.parseAsync(b, ''); g.map = {}; g.scene.updateMatrixWorld(true); for (const c of g.scene.children) g.map[c.name.replace('@', '')] = c; g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material; m.metalness = 0; m.roughness = .78; m.envMapIntensity = .5; if (m.map) m.map.anisotropy = G.aniso; } }); libs[n] = g; G.tickLoad?.(); })); } finally { done(); } };
G.loadAll = async (names, cb) => { let k = 0; G.tickLoad = () => cb(++k / names.length); cb(.05); await G.lib(...names); await Promise.all([document.fonts?.load('800 20px "Baloo 2"', 'Áčťž'), document.fonts?.load('700 16px Nunito', 'Áčťž')]).catch(() => {}); };
G.raw = n => libs[n];
G.model = (lib, name, s = 1, x = 0, y = 0, z = 0, ry = 0) => { const p = libs[lib].map[name]; if (!p) throw Error('model ' + name); const o = p.clone(); o.scale.setScalar(s); o.position.set(x, y, z); o.rotation.y = ry; return o; };
// jedna geometria z modelu (vhodná pre InstancedMesh)
G.geo = (lib, name) => { const p = libs[lib].map[name], L = []; let mat; p.updateMatrixWorld(true); p.traverse(o => { if (!o.isMesh) return; mat = o.material; const s = o.geometry, g = new T3.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = s.attributes[k], f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); g.setAttribute(k, new T3.BufferAttribute(f, a.itemSize)); } g.setIndex(s.index ? s.index.clone() : null); g.applyMatrix4(o.matrixWorld); L.push(g.index ? g.toNonIndexed() : g); }); return { g: L.length > 1 ? T3.mergeGeometries(L) : L[0], m: mat }; };
G.inst = (g, m, n, cast = true) => { const i = new T3.InstancedMesh(g, m, n); i.castShadow = cast; i.receiveShadow = true; i.frustumCulled = false; i.count = 0; return i; };
const _m = new T3.Matrix4(), _q = new T3.Quaternion(), _e = new T3.Euler(), _p = new T3.Vector3(), _s = new T3.Vector3();
G.put = (im, i, x, y, z, rx, ry, rz, s, sy = s, sz = s) => { _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(s, sy, sz)); im.setMatrixAt(i, _m); };
G.flush = (im, n) => { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; };
// sneh na všetkom, čo smeruje hore
G.snowy = (m, lo = .35, hi = .75) => { const c = m.clone(); c.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat snw = smoothstep(${lo.toFixed(2)}, ${hi.toFixed(2)}, inverseTransformDirection(normal, viewMatrix).y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .88, 1.), snw);`); }; c.customProgramCacheKey = () => 'snow' + lo + hi; return c; };
G.reskin = (o, f) => { const M = new Map(); o.traverse(q => { if (q.isMesh) { if (!M.has(q.material)) M.set(q.material, f(q.material)); q.material = M.get(q.material); } }); return o; };

// --- plameň ---
const FG = new T3.PlaneGeometry(1, 1.5); FG.translate(0, .62, 0);
G.flame = (s = 1) => { const m = new T3.ShaderMaterial({ transparent: true, depthWrite: false, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, uniforms: { t: { value: 0 }, k: { value: Math.random() * 9 } }, vertexShader: 'varying vec2 u;void main(){u=uv;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);float sx=length(modelMatrix[0].xyz),sy=length(modelMatrix[1].xyz);p.xy+=position.xy*vec2(sx,sy);p.z+=.3;gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform float t,k;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fb(vec2 p){return n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15;}
void main(){vec2 p=u;p.x=(p.x-.5)*2.;float y=p.y;float w=fb(vec2(p.x*1.6+k,y*2.2-t*2.4));p.x+=(w-.5)*1.1*y;float b=mix(.62,.04,pow(y,.8))*smoothstep(0.,.13,y+.02);float d=1.-smoothstep(b*.25,b,abs(p.x));float e=d*(1.-y*.75)+(w-.52)*.75*(.35+y);float a=smoothstep(.2,.42,e)*smoothstep(0.,.1,y);vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.5,.06),smoothstep(.3,.55,e));c=mix(c,vec3(1.,.82,.32),smoothstep(.55,.95,e));gl_FragColor=vec4(c*a*(1.05+smoothstep(.55,1.,e)*.75),a*.9);}` });
  const o = new T3.Mesh(FG, m); o.scale.set(s, s, s); o.frustumCulled = false; o.renderOrder = 5; o.tick = dt => { m.uniforms.t.value += dt; }; return o; };
G.glowTex = (() => { let t; return () => t ||= (() => { const c = G.layer(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#fff8'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, 1); return new T3.CanvasTexture(c); })(); })();
G.glow = (c, s, o = 1) => { const p = new T3.Sprite(new T3.SpriteMaterial({ map: G.glowTex(), color: c, transparent: true, opacity: o, depthWrite: false, blending: T3.AdditiveBlending, fog: false })); p.scale.setScalar(s); return p; };
G.tex = (w, h, f, rep) => { const t = new T3.CanvasTexture(G.layer(w, h, f, 1)); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = G.aniso; if (rep) { t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(...rep); } return t; };
G.sky = (...c) => G.tex(4, 256, x => { const g = x.createLinearGradient(0, 0, 0, 256); c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k)); x.fillStyle = g; x.fillRect(0, 0, 4, 256); });
G.points = (n, c, s, f, add = true) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(f(i), i * 3); const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(a, 3)); const p = new T3.Points(g, new T3.PointsMaterial({ color: c, size: s, map: G.glowTex(), transparent: true, depthWrite: false, blending: add ? T3.AdditiveBlending : T3.NormalBlending, fog: false })); p.frustumCulled = false; return p; };
G.std = (c, r = .8, o = {}) => new T3.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: .5, ...o });
G.gloss = o => G.eco ? new T3.MeshStandardMaterial((({ clearcoat, clearcoatRoughness, ...r }) => r)(o)) : new T3.MeshPhysicalMaterial(o);
G.mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T3.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
G.box = (w, h, d, m, x, y, z) => G.mesh(new T3.BoxGeometry(w, h, d), m, x, y, z);
G.noise = seed => { const r = rng(seed), P = Array.from({ length: 256 }, () => r()), g = (a, b) => P[(a * 57 + b * 131 & 255)]; return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v); }; };
G.sun = (c, i, x, y, z, w, h = w, map = 2048) => { const l = new T3.DirectionalLight(c, i); l.position.set(x, y, z); l.castShadow = true; if (G.eco) map /= 2; l.shadow.mapSize.set(map, map); Object.assign(l.shadow.camera, { left: -w, right: w, top: h, bottom: -h, near: .5, far: 90 }); l.shadow.bias = -.0006; l.shadow.normalBias = .03; l.shadow.radius = 4; return l; };
}
