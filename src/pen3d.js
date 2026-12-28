// 3D tetovací pero v úvodu. Procedurální model (žádný externí soubor), Three.js.
// Sestavení do assets/pen3d.min.js je popsané v README.md.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color,
  ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator,
  RepeatWrapping, Scene, TubeGeometry, Vector3, WebGLRenderer
} from 'three';

const root = document.documentElement;
const fallback = () => { root.classList.add('pen-fallback'); root.classList.remove('pen-3d'); };

/* ---------- Model: osa pera = +Y, hrot v počátku. Míry odpovídají referenčnímu renderu. ---------- */
const LENGTH = 1848;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Plocha z příčných řezů; section(s, a, row) vrací [x, z], shade(...) míru zastínění 0–1.
function loft(stations, segments, section, shade) {
  const pos = [], uv = [], ao = [], idx = [], cols = segments + 1;
  stations.forEach((s, row) => {
    for (let i = 0; i < cols; i++) {
      const a = (i % segments) / segments * Math.PI * 2, [x, z] = section(s, a, row);
      pos.push(x, s, z); uv.push(i / segments, s / 480); ao.push(shade ? shade(s, a, row) : 1);
      if (i < segments && row < stations.length - 1) {
        const p = row * cols + i, q = p + cols;
        idx.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('penAo', new BufferAttribute(new Float32Array(ao), 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Sjednotit normály na švu
  const n = g.attributes.normal;
  stations.forEach((_, row) => {
    const p = row * cols, q = p + segments;
    const x = n.getX(p) + n.getX(q), y = n.getY(p) + n.getY(q), z = n.getZ(p) + n.getZ(q), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(p, x / l, y / l, z / l); n.setXYZ(q, x / l, y / l, z / l);
  });
  return g;
}
// Rotační těleso z profilu [s, poloměr, zastínění?].
function turned(profile, segments = 128) {
  return loft(profile.map(p => p[0]), segments, (s, a, row) => {
    const r = profile[row][1];
    return [Math.cos(a) * r, Math.sin(a) * r];
  }, (s, a, row) => profile[row][2] ?? 1);
}

// Jemná struktura povrchu: zrno plastu, nebo téměř neviditelné podélné škrábance laku.
function surface(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  if (kind === 'grain') {
    const img = x.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) { const v = 90 + rnd() * 130; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0);
  } else {
    x.fillStyle = 'rgb(150,150,150)'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const v = 95 + rnd() * 150 | 0, px = rnd() * 256, py = rnd() * 256;
      x.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',.35)'; x.lineWidth = .4 + rnd() * 1.1;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - .5) * 60, py + (rnd() - .5) * 26); x.stroke();
    }
  }
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4;
  t.repeat.set(kind === 'grain' ? 3 : 2, kind === 'grain' ? 3 : 1.4);
  return t;
}

// Doplní materiálu zastínění spár, případně výřez a okrajovou průhlednost (Fresnel).
function shaded(material, { cut = '', glass = false } = {}) {
  material.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float penAo; varying float vPenAo; varying vec3 vPen;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPenAo = penAo; vPen = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPenAo; varying vec3 vPen;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + (cut ? 'if (' + cut + ') discard;' : ''))
      .replace('#include <opaque_fragment>', 'outgoingLight *= vPenAo;\n' + (glass
        ? 'float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4);\n' +
          'diffuseColor.a = clamp(mix(.06, .62, rim) + dot(outgoingLight, vec3(.3)) * .55, 0., .94);\n' : '') + '#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => cut + glass;
  return material;
}

function buildPen() {
  const pen = new Group(), grain = surface('grain'), wear = surface('wear');
  const gloss = shaded(new MeshPhysicalMaterial({ color: 0x17171a, metalness: .35, roughness: .42, roughnessMap: wear, clearcoat: 1, clearcoatRoughness: .085, envMapIntensity: 1.25 }));
  const matteSettings = { color: 0x1d1d1f, metalness: 0, roughness: .58, bumpMap: grain, bumpScale: 1.1, envMapIntensity: 1.35 };
  const matte = shaded(new MeshStandardMaterial(matteSettings));
  const shellCut = shaded(new MeshStandardMaterial(matteSettings), { cut: 'vPen.z > 0. && length(vec2(vPen.x / 42., (vPen.y - 326.) / 55.)) < 1.' });
  const inner = shaded(new MeshStandardMaterial({ color: 0x19191a, roughness: .8, side: BackSide, envMapIntensity: .5 }));
  const gold = shaded(new MeshStandardMaterial({ color: 0xffb655, metalness: 1, roughness: .24, envMapIntensity: 2.1, emissive: 0xa85a0a, emissiveIntensity: .55 }));
  const steel = new MeshStandardMaterial({ color: 0xdfe3e6, metalness: 1, roughness: .24, envMapIntensity: 1.7 });
  const rod = shaded(new MeshStandardMaterial({ color: 0xd5d8da, metalness: 1, roughness: .25, envMapIntensity: 1.5 }));
  const dark = new MeshBasicMaterial({ color: 0x020202 });
  const plastic = (cut) => shaded(new MeshPhysicalMaterial({ color: 0x8d9497, metalness: 0, roughness: .1, transparent: true, side: DoubleSide, depthWrite: false, envMapIntensity: 1.5 }), { cut, glass: true });
  const add = (g, m) => {
    if (!g.attributes.penAo) g.setAttribute('penAo', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
    const o = new Mesh(g, m); pen.add(o); return o;
  };

  // Úchop: tři oblé drážky, hloubka se po obvodu jemně mění
  const grooves = [540, 628, 718];
  const stations = [440, 441, 443, 446];
  for (let s = 452; s <= 488; s += 9) stations.push(s);
  for (let s = 490; s <= 800; s += 2.5) stations.push(s);
  stations.push(840, 880, 890, 893, 895, 896.5);
  const dip = s => { let v = 0; for (const g of grooves) { const d = (s - g) / 19; v += Math.exp(-d * d * (1 + d * d * .6)); } return v; };
  add(loft(stations, 192, (s, a) => {
    let r = s < 441 ? 100 : s < 492 ? 117 + (s - 441) / 51 * 36 : 153 + 4 * smooth(492, 503, s);
    if (s >= 441 && s < 444) r -= (444 - s) * .8;
    r -= 2 * smooth(740, 800, s) + dip(s) * (11 + 7 * (.5 + .5 * Math.cos(a * 3)));
    if (s > 893) r -= (s - 893) * 1.2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }, s => (1 - .5 * dip(s)) * (1 - .75 * smooth(891, 896, s)) * (s < 443 ? .35 : 1)), gloss);

  add(turned([[895, 149, .1], [896.5, 154, .5], [898, 157, 1], [900, 157.8], [917, 157.8], [919, 157, 1], [920.5, 154, .5], [922, 149, .1]]), gold);
  add(turned([[920, 148, .08], [922, 152, .3], [924, 154.4, .85], [927, 155], [1000, 155], [1100, 155], [1200, 155], [1290, 155], [1295, 154.5, .85], [1297.5, 152.5, .35], [1299, 149, .05], [1301, 149, .05], [1302.5, 152.5, .35], [1305, 154.5, .85], [1310, 155],
    [1400, 155], [1500, 155], [1584, 155], [1589, 154.5, .85], [1591.5, 152.5, .35], [1593, 149, .05], [1595, 149, .05], [1596.5, 153, .35], [1599, 156, .85], [1603, 157], [1624, 157], [1629, 156], [1634, 153], [1682, 110], [1688, 104, .8], [1691, 98, .4], [1692, 91, .15]]), gloss);
  add(turned([[1684, 92, .15], [1694, 92, .55], [1712, 92, 1], [1760, 92], [1834, 92], [1840, 91], [1845, 88], [1848, 83], [1848, 74], [1845, 70, .7], [1838, 68, .35], [1790, 67, .05]]), gloss);
  const socket = add(new CylinderGeometry(68, 68, 2, 48), dark); socket.position.y = 1800;
  // Klip na zadním kroužku
  const clip = add(new CylinderGeometry(169, 169, 26, 48, 1, false, -.26, .52), gloss); clip.position.y = 1613;

  // Cartridge s opravdu vyříznutým okénkem
  const around = (s) => .25 + .75 * smooth(446, 385, s);
  const profile = [[243, 62, .4], [244.5, 74, .7], [248, 77.5], [252, 78.5]];
  for (let s = 262; s <= 392; s += 5) profile.push([s, 79, around(s)]);
  profile.push([398, 80.5, around(398)], [406, 85, around(406)], [418, 93, around(418)], [432, 103, around(432)], [441, 109, .25], [446, 111, .12]);
  add(turned(profile, 192), shellCut);
  add(turned([[250, 71, .12], [300, 71, .4], [350, 71, .4], [400, 71, .1]]), inner);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    if (Math.sin(a) > .5) continue;
    const rib = add(new CylinderGeometry(3.2, 3.2, 122, 8), matte);
    rib.position.set(Math.cos(a) * 78, 318, Math.sin(a) * 78);
  }
  // Oválný límec okénka: vnější bok, oblá hrana, vnitřní stěna dovnitř těla
  const rim = [[44, 1.02, .55], [72, 1.01, .75], [82, 1, 1], [88, .975], [91, .93], [92, .885], [91, .845], [88, .815, .9], [82, .8, .6], [70, .79, .3], [52, .785, .08]];
  const collar = add(loft(rim.map(p => p[0]), 96, (s, a, row) => [Math.cos(a) * 53 * rim[row][1], Math.sin(a) * 69 * rim[row][1]], (s, a, row) => rim[row][2] ?? 1), matte);
  collar.rotation.x = Math.PI / 2; collar.position.y = 326;
  matte.side = DoubleSide;
  const bar = new Group(); // táhlo jehel, pohybuje se s nimi
  const shaft = new Mesh(turned([[215, 8.5], [300, 8.5, .8], [420, 8.5, .35]], 24), rod); bar.add(shaft);

  // Špička z čirého plastu: ploché zkosené dláto s otevřenou horní stranou
  const tip = [];
  for (let s = 0; s <= 246; s += 3) tip.push(s);
  const power = s => 5 - 3 * smooth(120, 226, s);
  const size = s => {
    const k = smooth(120, 226, s);
    return [43 + 5 * smooth(0, 120, s) + 28 * k, 11 + 27 * smooth(10, 175, s) + 38 * k];
  };
  const tipSection = (s, a) => {
    const [w, h] = size(s), n = 2 / power(s), c = Math.cos(a), q = Math.sin(a);
    return [Math.sign(c) * Math.abs(c) ** n * w, Math.sign(q) * Math.abs(q) ** n * h];
  };
  const opening = 'vPen.z > 1. && abs(vPen.x) < 35. && vPen.y < 132. - vPen.x * vPen.x / 34.';
  add(loft(tip, 96, tipSection), plastic(opening)).renderOrder = 3;
  add(loft(tip.filter(s => s > 6), 96, (s, a) => tipSection(s, a).map(v => v * .88)), plastic(opening)).renderOrder = 2;
  // Tloušťka stěny kolem otvoru chytá světlo
  const edge = [], top = (x, s) => { const [w, h] = size(s), p = power(s); return h * (1 - Math.abs(x / w) ** p) ** (1 / p); };
  for (let s = 0; s <= 96; s += 12) edge.push(new Vector3(-35, s, top(35, s) * .95));
  for (let x = -30; x <= 30; x += 6) { const s = 132 - x * x / 34; edge.push(new Vector3(x, s, top(x, s) * .95)); }
  for (let s = 96; s >= 0; s -= 12) edge.push(new Vector3(35, s, top(35, s) * .95));
  const lipMaterial = new MeshPhysicalMaterial({ color: 0xc4cbce, roughness: .12, transparent: true, opacity: .62, envMapIntensity: 1.6 });
  add(new TubeGeometry(new CatmullRomCurve3(edge), 90, 2.5, 8), lipMaterial).renderOrder = 4;
  add(loft([0, 2, 5], 96, (s, a) => tipSection(s, a).map(v => v * 1.012), null), plastic(opening)).renderOrder = 4;
  // Objímka mezi špičkou a tělem
  add(turned([[226, 74], [229, 77.5], [243, 78.5], [246, 77]]), new MeshPhysicalMaterial({ color: 0x9aa1a4, roughness: .3, transparent: true, opacity: .5, envMapIntensity: 1.3 })).renderOrder = 2;

  // Jehly magnum ve dvou přesazených řadách, spojené příčkou
  const needles = new Group(), count = 25, m = new Matrix4();
  const shafts = new InstancedMesh(new CylinderGeometry(1.75, 1.75, 200, 10), steel, count);
  const points = new InstancedMesh(new ConeGeometry(1.75, 40, 10).rotateX(Math.PI), steel, count);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 2.9, z = i % 2 ? 2.6 : -2.6, y = i % 2 ? 0 : 5;
    shafts.setMatrixAt(i, m.makeTranslation(x, 138 + y, z));
    points.setMatrixAt(i, m.makeTranslation(x, 18 + y, z));
    const tone = new Color().setScalar(i % 2 ? 1 : .38);
    shafts.setColorAt(i, tone); points.setColorAt(i, tone);
  }
  const brace = new Mesh(new BoxGeometry(80, 11, 13), new MeshStandardMaterial({ color: 0xaeb4b6, metalness: .6, roughness: .35 }));
  brace.position.y = 112;
  needles.add(shafts, points, brace, bar); pen.add(needles);
  return { pen, needles };
}

/* ---------- Studiové světlo: softboxy s měkkým náběhem kreslí na laku přechody jako na fotce ---------- */
function softbox(edgeA, edgeB) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d'), img = x.createImageData(128, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const u = i / 127, v = j / 127;
    const k = smooth(0, edgeA, u) * smooth(0, edgeB, 1 - u) * smooth(0, .16, v) * smooth(0, .16, 1 - v);
    const o = (j * 128 + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255 * k; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return new CanvasTexture(c);
}
function studio(renderer) {
  const env = new Scene(), pm = new PMREMGenerator(renderer);
  env.background = new Color(0x0b0b0c);
  // Poloha je daná úhlem kolem osy pera (osa míří šikmo doprava nahoru), proto odlesky běží podél těla.
  const axis = new Vector3(.70, .71, .12).normalize(), front = new Vector3(0, 0, 1);
  const side = new Vector3().crossVectors(axis, front).normalize(), up = new Vector3().crossVectors(side, axis).normalize();
  const strip = (deg, width, power, map, tint = 0xffffff, length = 15, along = 0) => {
    const a = deg * Math.PI / 180;
    const o = new Mesh(new PlaneGeometry(width, length), new MeshBasicMaterial({ map, color: new Color(tint).multiplyScalar(power), blending: AdditiveBlending, side: DoubleSide, depthWrite: false }));
    const dir = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    o.matrixAutoUpdate = false;
    const xAxis = new Vector3().crossVectors(axis, dir).normalize();
    o.matrix.makeBasis(xAxis, axis, dir).setPosition(dir.multiplyScalar(8).addScaledVector(axis, along));
    env.add(o);
  };
  strip(-58, 7, 7.5, softbox(.75, .12));            // hlavní softbox vlevo nahoře, jedna hrana ostrá
  strip(-108, 2.2, 9, softbox(.3, .3));             // tenká obrysová linka vlevo
  strip(58, 2.4, 3, softbox(.2, .6), 0xfff6ea);   // teplejší pás vpravo
  strip(112, 3, 8.5, softbox(.35, .35), 0xfff1de);    // obrys vpravo, oddělí pero od tmy
  strip(0, 9, .5, softbox(.5, .5));                // slabé čelní vyplnění
  const cap = new Mesh(new PlaneGeometry(6, 6), new MeshBasicMaterial({ map: softbox(.4, .4), color: new Color(3, 3, 3), blending: AdditiveBlending, side: DoubleSide }));
  cap.position.copy(axis).multiplyScalar(-8); cap.lookAt(0, 0, 0); env.add(cap);
  const texture = pm.fromScene(env, 0, .1, 100, { size: 512 }).texture;
  pm.dispose();
  return texture;
}

/* ---------- Scéna ---------- */
const VIEW = 425, FX = .27, FY = .84;         // čtverec v jednotkách SVG a poloha hrotu v něm
const PEN = 325, DIST = 1050;                 // délka pera, vzdálenost kamery
const BASE = { lean: -.80, tilt: .16, roll: .30 };

function start() {
  const stage = document.querySelector('.signature-stage'), svg = document.querySelector('#signature');
  if (!stage || !svg) return;
  const canvas = document.createElement('canvas');
  canvas.id = 'pen3d'; canvas.setAttribute('aria-hidden', 'true');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  scene.environment = studio(renderer);
  const key = new DirectionalLight(0xfff1df, .8); key.position.set(-300, 400, 500); scene.add(key);

  const { pen, needles } = buildPen();
  pen.scale.setScalar(PEN / LENGTH);
  const pose = new Group(); pose.rotation.order = 'ZXY'; pose.add(pen); scene.add(pose);

  // Měkký stín na „kůži“, aby se černé pero oddělilo od podpisu
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(.45, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const shadow = new Mesh(new PlaneGeometry(100, PEN * 1.02), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false }));
  shadow.geometry.translate(16, PEN * .5, 0); shadow.renderOrder = -1; scene.add(shadow);

  // Mimoosý jehlan: počátek (hrot) se vždy promítne přesně do bodu FX/FY.
  const camera = new PerspectiveCamera(); camera.position.z = DIST;
  const near = 200, n = near / DIST;
  camera.projectionMatrix.makePerspective(-VIEW * FX * n, VIEW * (1 - FX) * n, VIEW * FY * n, -VIEW * (1 - FY) * n, near, 2200);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

  let width = 0, state = null, last = null, frame = 0;
  const now = { lean: BASE.lean, tilt: BASE.tilt }, goal = { ...now };

  function place() {
    const box = svg.viewBox.baseVal, k = width / box.width, size = VIEW * k * state.scale;
    if (canvas.dataset.size !== size.toFixed(1)) {
      canvas.dataset.size = size.toFixed(1);
      // I na běžném monitoru se kreslí ve dvojnásobku, aby hrany a jehly nebyly zubaté.
      renderer.setPixelRatio(2);
      renderer.setSize(size, size);
    }
    canvas.style.transform = 'translate3d(' + ((state.x - box.x) * k - size * FX).toFixed(2) + 'px,' + ((state.y - box.y) * k - size * FY).toFixed(2) + 'px,0)';
    canvas.style.opacity = state.opacity;
  }
  function draw() {
    pose.rotation.set(now.tilt, BASE.roll - state.progress * .6, now.lean);
    shadow.rotation.z = now.lean - .05;
    needles.position.y = state.lift > 1 ? 14 : Math.sin(state.distance * 1.9) * 6;
    renderer.render(scene, camera);
  }
  function tick() {
    frame = 0;
    now.lean += (goal.lean - now.lean) * .14;
    now.tilt += (goal.tilt - now.tilt) * .14;
    draw();
    // Smyčka běží jen do ustálení náklonu, potom stránka nic nepřekresluje.
    if (Math.abs(goal.lean - now.lean) + Math.abs(goal.tilt - now.tilt) > .002) frame = requestAnimationFrame(tick);
  }
  function update(next) {
    state = next;
    const shown = next.visible && width > 0;
    canvas.style.visibility = shown ? 'visible' : 'hidden';
    if (!shown) { last = null; return; }
    if (last) {
      const dx = next.x - last.x, dy = next.y - last.y, d = Math.hypot(dx, dy);
      // Pero se jemně pokládá podle směru tahu jako v ruce.
      if (d > .3) { goal.lean = BASE.lean - dx / d * .11; goal.tilt = BASE.tilt + dy / d * .10; }
    }
    last = { x: next.x, y: next.y };
    place();
    if (!frame) frame = requestAnimationFrame(tick);
  }

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.remove(); window.SidorPen.update = () => {}; fallback(); });
  stage.append(canvas);
  width = svg.clientWidth || stage.clientWidth;
  new ResizeObserver(() => { width = stage.clientWidth; if (state) update(state); }).observe(stage);
  // Statický snímek pera pro kroky „Jak to probíhá“ (bez druhého WebGL kontextu).
  renderer.setPixelRatio(2); renderer.setSize(300, 300);
  pose.rotation.set(.12, .3, -.5); shadow.rotation.z = -.55;
  renderer.render(scene, camera);
  const sprite = canvas.toDataURL('image/png');
  const api = window.SidorPen = window.SidorPen || {};
  api.sprite = { src: sprite, fx: FX, fy: FY };
  dispatchEvent(new Event('sidorpen'));
  api.update = update;
  root.classList.add('pen-3d');
  if (api.state) update(api.state);
}

try { start(); } catch (e) { fallback(); }
