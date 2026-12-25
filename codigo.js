(function () {
'use strict';
const contenedor = document.getElementById('escena');
const titulo = document.getElementById('titulo');

function fallo(msg) {
  titulo.style.cssText = 'opacity:1;animation:none;font:18px Georgia;top:45%';
  titulo.textContent = msg;
}
if (!window.THREE) return fallo('No se pudo cargar Three.js. Revisa tu conexión a internet.');

let renderer;
try { renderer = new THREE.WebGLRenderer({alpha: true, powerPreference: 'high-performance'}); }
catch (e) { return fallo('Este dispositivo no permite gráficos 3D (WebGL).'); }

const movil = Math.min(innerWidth, innerHeight) < 700;
const Q = movil ? 0.55 : 1;               // cantidad de partículas según el equipo
const DPR = Math.min(devicePixelRatio || 1, movil ? 1.75 : 2);
contenedor.appendChild(renderer.domElement);
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
const arbol = new THREE.Group();
escena.add(arbol);

/* Atlas de formas: punto, destello, copo y caracteres */
function crearAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  function halo(x, y, r, a) {
    const d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, 'rgba(255,255,255,' + a + ')');
    d.addColorStop(0.25, 'rgba(255,255,255,' + a * 0.6 + ')');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  halo(64, 64, 60, 1);
  halo(192, 64, 34, 1);
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath();
  g.moveTo(132, 64); g.lineTo(252, 64); g.moveTo(192, 4); g.lineTo(192, 124); g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '100px serif';
  g.fillText('❄', 64, 192); g.fillText('✦', 192, 192);
  return new THREE.CanvasTexture(c);
}

const uniforms = { uT: {value: 0}, uEscala: {value: 1}, uMapa: {value: crearAtlas()} };

/* La GPU mueve cada partícula: vuela desde su origen hasta su lugar */
const material = new THREE.ShaderMaterial({
  uniforms: uniforms,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: [
    'attribute vec3 origen; attribute vec3 tinte;',
    'attribute float talla; attribute float inicio; attribute float fase; attribute float forma; attribute float flota;',
    'uniform float uT; uniform float uEscala;',
    'varying vec3 vC; varying float vA; varying float vF;',
    'void main(){',
    ' float k = clamp((uT - inicio) / 3.0, 0.0, 1.0);',
    ' float e = 1.0 - pow(1.0 - k, 3.0);',
    ' vec3 p = mix(origen, position, e);',
    ' float giro = (1.0 - e) * 3.0;',
    ' p.xz = mat2(cos(giro), -sin(giro), sin(giro), cos(giro)) * p.xz;',
    ' float a = 0.035 + flota * 0.7;',
    ' p += a * vec3(sin(uT*0.7+fase), sin(uT*0.9+fase*2.0), cos(uT*0.6+fase));',
    ' vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    ' gl_Position = projectionMatrix * mv;',
    ' float titila = 0.75 + 0.25 * sin(uT*2.5 + fase*7.0);',
    ' titila += pow(max(0.0, sin(uT*1.3 + fase*13.0)), 30.0) * 1.5;',
    ' gl_PointSize = talla * uEscala * titila / -mv.z;',
    ' float onda = smoothstep(9.0, 12.0, uT);',
    ' vC = tinte * (0.8 + 0.35 * onda) * titila;',
    ' vA = smoothstep(0.0, 0.25, k); vF = forma;',
    '}'].join('\n'),
  fragmentShader: [
    'uniform sampler2D uMapa; varying vec3 vC; varying float vA; varying float vF;',
    'void main(){',
    ' vec2 celda = vec2(mod(vF, 2.0), 1.0 - floor(vF / 2.0));',
    ' vec2 uv = (vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) + celda) * 0.5;',
    ' float a = texture2D(uMapa, uv).a * vA;',
    ' if (a < 0.02) discard;',
    ' gl_FragColor = vec4(vC, a * 0.85);',
    '}'].join('\n')
});

const R = (a, b) => a + Math.random() * (b - a);
const elegir = l => l[Math.floor(Math.random() * l.length)];
const ORO = 0xffc34d, VERDE = 0x1fbf6a, VERDE2 = 0x0c7a46, ROJO = 0xff3048, BLANCO = 0xfff4dc;

function nube(padre, n, generar) {
  const d = {position: [], origen: [], tinte: [], talla: [], inicio: [], fase: [], forma: [], flota: []};
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const p = generar(i, n);
    const a = R(0, 6.283), r = R(12, 26);
    d.position.push(p.x, p.y, p.z);
    d.origen.push(Math.cos(a) * r, R(-8, 22), Math.sin(a) * r);
    col.set(p.c); d.tinte.push(col.r, col.g, col.b);
    d.talla.push(p.s); d.inicio.push(p.t); d.fase.push(R(0, 6.283));
    d.forma.push(p.f || 0); d.flota.push(p.v || 0);
  }
  const geo = new THREE.BufferGeometry();
  Object.keys(d).forEach(k => geo.setAttribute(k,
    new THREE.Float32BufferAttribute(d[k], k === 'position' || k === 'origen' || k === 'tinte' ? 3 : 1)));
  const puntos = new THREE.Points(geo, material);
  puntos.frustumCulled = false;
  padre.add(puntos);
  return puntos;
}

const radio = h => (3.9 * (1 - h) + 0.12) * (0.7 + 0.3 * (1 - (h * 9) % 1));

/* Follaje, construido de abajo hacia arriba */
nube(arbol, Math.round(13000 * Q), () => {
  const h = Math.pow(Math.random(), 1.3), a = R(0, 6.283);
  const r = radio(h) * Math.pow(Math.random(), 0.3);
  return {x: Math.cos(a) * r, y: 0.9 + h * 8.6 - r * 0.12, z: Math.sin(a) * r,
    c: elegir([VERDE, VERDE, VERDE2, VERDE2, ORO]), s: R(0.08, 0.2),
    t: 2 + h * 6 + R(0, 1), f: Math.random() < 0.12 ? 3 : 0};
});
/* Guirnaldas de luz en espiral */
nube(arbol, Math.round(2400 * Q), (i, n) => {
  const h = i / n, a = h * 6.283 * 7, r = radio(h) * 1.04 + 0.08;
  return {x: Math.cos(a) * r, y: 0.9 + h * 8.6, z: Math.sin(a) * r,
    c: elegir([ORO, BLANCO]), s: R(0.14, 0.26), t: 5 + h * 4};
});
/* Esferas y adornos */
nube(arbol, Math.round(260 * Q), () => {
  const h = R(0, 0.92), a = R(0, 6.283), r = radio(h);
  return {x: Math.cos(a) * r, y: 0.9 + h * 8.6, z: Math.sin(a) * r,
    c: elegir([ROJO, ROJO, ORO, BLANCO]), s: R(0.35, 0.6), t: 7 + R(0, 3), f: elegir([0, 0, 1, 2])};
});
/* Tronco */
nube(arbol, Math.round(600 * Q), () => {
  const a = R(0, 6.283);
  return {x: Math.cos(a) * 0.45, y: R(0, 1.1), z: Math.sin(a) * 0.45, c: 0xa8672c, s: 0.15, t: 2 + R(0, 1)};
});
/* Suelo luminoso */
nube(arbol, Math.round(2500 * Q), () => {
  const a = R(0, 6.283), r = Math.sqrt(Math.random()) * 6;
  return {x: Math.cos(a) * r, y: R(-0.1, 0.05), z: Math.sin(a) * r,
    c: elegir([ORO, BLANCO, 0x4a78ff]), s: R(0.05, 0.14), t: 1 + r * 0.3};
});
/* Regalos con cinta y lazo */
[[0.3, 1.2, ROJO], [1.35, 0.9, 0x2fae66], [2.3, 1.1, 0xe8efff], [3.4, 1.3, ROJO],
 [4.4, 0.85, ORO], [5.35, 1.05, 0x3d7bff]].forEach((g, j) => {
  const ang = g[0], l = g[1], cx = Math.cos(ang) * 4.3, cz = Math.sin(ang) * 4.3;
  nube(arbol, Math.round(800 * Q), i => {
    const q = [R(-0.5, 0.5), R(-0.5, 0.5), R(-0.5, 0.5)];
    q[i % 3] = i % 2 ? 0.5 : -0.5;
    let cinta = Math.abs(q[0]) < 0.08 || Math.abs(q[2]) < 0.08;
    if (i % 9 === 0) { // lazo
      const u = R(0, 6.283);
      q[0] = Math.sin(u) * 0.35; q[1] = 0.5 + Math.abs(Math.sin(2 * u)) * 0.22; q[2] = R(-0.05, 0.05);
      cinta = true;
    }
    return {x: cx + q[0] * l, y: (q[1] + 0.5) * l, z: cz + q[2] * l,
      c: cinta ? (g[2] === ORO ? ROJO : ORO) : g[2], s: R(0.08, 0.15), t: 9 + j * 0.4 + R(0, 0.5)};
  });
});

/* Estrella de la punta */
const estrella = new THREE.Group();
estrella.position.y = 10.1;
arbol.add(estrella);
nube(estrella, 700, i => {
  const a = R(0, 6.283), sector = ((a / 6.283) * 10) % 2;
  const borde = 0.35 + 0.65 * Math.abs(sector - 1);
  const r = borde * (i % 2 ? 1 : Math.sqrt(Math.random()));
  return {x: Math.sin(a) * r, y: Math.cos(a) * r, z: R(-0.12, 0.12),
    c: elegir([ORO, BLANCO]), s: R(0.14, 0.26), t: 8.5 + R(0, 0.8)};
});

/* Polvo mágico y nieve que flotan siempre */
const polvo = nube(escena, Math.round(1800 * Q), i => ({
  x: R(-16, 16), y: R(-2, 18), z: R(-16, 10),
  c: elegir([ORO, ORO, BLANCO, ROJO, VERDE]), s: R(0.06, 0.2),
  t: i < 400 ? R(0, 1) : R(1, 9), v: 1, f: elegir([0, 0, 0, 1, 2])
}));

/* Resplandores y rayos de luz volumétrica */
function textura(dibujar) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  dibujar(c.getContext('2d'));
  return new THREE.CanvasTexture(c);
}
const brillo = textura(g => {
  const d = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.3, 'rgba(255,255,255,.3)');
  d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, 256, 256);
});
const rayos = textura(g => {
  g.translate(128, 128);
  for (let i = 0; i < 12; i++) {
    g.rotate(Math.PI / 6);
    const largo = i % 3 ? 70 : 126;
    const d = g.createLinearGradient(0, 0, largo, 0);
    d.addColorStop(0, 'rgba(255,255,255,.9)'); d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d; g.beginPath(); g.moveTo(0, -3); g.lineTo(largo, 0); g.lineTo(0, 3); g.fill();
  }
});
function luz(mapa, color, x, y, z, ancho, alto, padre) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: mapa, color: color, opacity: 0,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending}));
  s.position.set(x, y, z); s.scale.set(ancho, alto, 1); padre.add(s);
  return s;
}
const aura = luz(brillo, 0x2a9a70, 0, 4.5, 0, 13, 14, escena);
const halo = luz(brillo, ORO, 0, 10.1, 0, 5, 5, escena);
const destello = luz(rayos, 0xffedb0, 0, 10.1, 0, 6, 6, escena);
const haces = [-5, 0, 5].map((x, i) => {
  const h = luz(brillo, i === 1 ? ORO : 0x4f78ff, x, 8, -7, 4, 26, escena);
  h.material.rotation = x * -0.06;
  return h;
});

/* Adaptación a cualquier pantalla sin deformar */
let distancia = 20;
function ajustar() {
  const w = contenedor.clientWidth || innerWidth, h = contenedor.clientHeight || innerHeight;
  renderer.setPixelRatio(DPR);
  renderer.setSize(w, h);
  camara.aspect = w / h;
  camara.updateProjectionMatrix();
  const tg = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
  distancia = Math.max(7.6 / tg, 5.6 / (tg * camara.aspect));
  uniforms.uEscala.value = h * DPR / (2 * tg);
}
addEventListener('resize', ajustar);
ajustar();

let inicio = performance.now();
const suave = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);

function cuadro(ahora) {
  const t = Math.max(0, (ahora - inicio) / 1000);
  uniforms.uT.value = t;
  arbol.rotation.y = t * 0.18;
  polvo.rotation.y = -t * 0.015;

  // cámara cinematográfica: acercamiento y vaivén
  const d = distancia * (1 + 0.35 * (1 - suave(0, 11, t)));
  camara.position.set(Math.sin(t * 0.12) * 2.5, 6.5 + Math.sin(t * 0.17), d);
  camara.lookAt(0, 5.6, 0);

  const e = suave(9, 11, t), pulso = 1 + Math.sin(t * 3) * 0.12;
  estrella.rotation.y = -arbol.rotation.y + Math.sin(t * 0.8) * 0.4;
  halo.material.opacity = e * 0.8; halo.scale.setScalar(5 * pulso);
  destello.material.opacity = e * (0.55 + 0.4 * Math.sin(t * 4.3));
  destello.material.rotation = t * 0.25;
  aura.material.opacity = suave(4, 12, t) * 0.2;
  haces.forEach((h, i) => { h.material.opacity = suave(1, 8, t) * (0.09 + 0.04 * Math.sin(t * 0.6 + i * 2)); });

  renderer.render(escena, camara);
  requestAnimationFrame(cuadro);
}
requestAnimationFrame(cuadro);

document.getElementById('repetir').addEventListener('click', () => {
  inicio = performance.now();
  titulo.style.animation = 'none';
  void titulo.offsetWidth;
  titulo.style.animation = '';
});
})();