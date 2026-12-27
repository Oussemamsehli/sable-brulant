// Décor : ciel au coucher du soleil, mer, sable, terrain en planches, palmiers, panier.
import * as THREE from 'three';
import { BALL, COURT, HOOP } from './config.js';

const SUN_DIR = new THREE.Vector3(-0.32, 0.13, -0.94).normalize();

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

function mesh(geometry, material, { x = 0, y = 0, z = 0, cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// Générateur pseudo-aléatoire fixe : le décor est le même à chaque partie.
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sunDir: { value: SUN_DIR }, night: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 sunDir;
      uniform float night;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(vec3(1.0, 0.62, 0.28), vec3(0.93, 0.30, 0.38), smoothstep(0.0, 0.16, h));
        col = mix(col, vec3(0.36, 0.17, 0.45), smoothstep(0.14, 0.42, h));
        col = mix(col, vec3(0.07, 0.07, 0.22), smoothstep(0.40, 0.9, h));
        float a = acos(clamp(dot(d, sunDir), -1.0, 1.0));
        col += vec3(1.0, 0.55, 0.2) * exp(-a * 7.0) * 0.45;
        // Soleil rayé, façon affiche.
        float disc = smoothstep(0.094, 0.090, a);
        float rel = (d.y - sunDir.y) / 0.094;
        float stripes = rel < 0.1 ? step(0.34 + rel * 0.3, fract(rel * 5.0)) : 1.0;
        vec3 sun = mix(vec3(1.0, 0.45, 0.25), vec3(1.0, 0.93, 0.62), smoothstep(-1.0, 1.0, rel));
        col = mix(col, sun, disc * stripes);
        // Bandes de nuages bas.
        float wave = sin(d.x * 9.0 + sin(d.z * 7.0) * 2.0) * 0.012;
        float cloud = smoothstep(0.55, 1.0, sin((d.y + wave) * 95.0)) * smoothstep(0.05, 0.1, d.y) * smoothstep(0.32, 0.16, d.y);
        cloud *= smoothstep(-0.1, 0.8, sin(d.x * 4.0 + 1.3) + sin(d.z * 5.0));
        col = mix(col, vec3(1.0, 0.55, 0.48), cloud * 0.55);
        // Nuit : ciel profond, étoiles, soleil devenu lune pâle.
        vec3 dark = mix(vec3(0.05, 0.035, 0.13), vec3(0.004, 0.006, 0.03), smoothstep(0.0, 0.5, h));
        vec3 cell = floor(d * 160.0);
        float star = step(0.995, fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453)) * smoothstep(0.04, 0.2, d.y);
        star *= smoothstep(0.45, 0.1, length(fract(d * 160.0) - 0.5));
        dark += vec3(star) + vec3(0.4, 0.46, 0.62) * disc;
        col = mix(col, dark, night);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(180, 32, 24), material);
}

function createSea(time) {
  const material = new THREE.ShaderMaterial({
    uniforms: { time, sunDir: { value: SUN_DIR }, night: { value: 0 } },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float time;
      uniform float night;
      uniform vec3 sunDir;
      varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz;
        float w = sin(p.x * 0.9 + time) * sin(p.y * 1.7 - time * 1.3) + sin(p.x * 0.23 - p.y * 0.61 + time * 0.7);
        float far = smoothstep(10.0, 110.0, -p.y);
        vec3 col = mix(vec3(0.05, 0.22, 0.30), vec3(0.62, 0.27, 0.36), far);
        col += w * 0.025;
        vec2 toSun = normalize(sunDir.xz);
        vec2 rel = p - cameraPosition.xz;
        float side = abs(rel.x * toSun.y - rel.y * toSun.x);
        float glint = exp(-side * side / (3.0 + far * 40.0)) * smoothstep(0.2, 1.2, w + sin(p.y * 4.0 + time * 2.0));
        col += vec3(1.0, 0.66, 0.3) * glint * 0.85;
        float foam = smoothstep(0.45, 0.0, abs(p.y + 9.6 + sin(p.x * 0.5 + time) * 0.35));
        col = mix(col, vec3(1.0, 0.86, 0.75), foam * 0.7);
        col = mix(col, col * vec3(0.18, 0.24, 0.45), night);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 180), material);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.05, -99);
  return sea;
}

function createSand() {
  const rand = seeded(7);
  const geometry = new THREE.PlaneGeometry(90, 50, 180, 100);
  const pos = geometry.attributes.position;
  const colors = [];
  const base = new THREE.Color('#d9a066');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const outside = Math.abs(x) > 10 || y < -14;
    pos.setZ(i, outside ? Math.sin(x * 0.7) * Math.cos(y * 0.5) * 0.12 + rand() * 0.04 : 0);
    c.copy(base).offsetHSL(0, 0, (rand() - 0.5) * 0.07);
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const sand = new THREE.Mesh(geometry, mat('#ffffff', { vertexColors: true, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.02, 16); // le bord lointain touche la mer vers z = -9
  sand.receiveShadow = true;
  return sand;
}

// Terrain peint sur des planches : texture dessinée dans un canvas.
function createCourt() {
  const x0 = -COURT.halfWidth - 0.5;
  const x1 = COURT.halfWidth + 0.5;
  const z0 = -1.6;
  const z1 = COURT.maxZ + 0.6;
  const px = 96; // pixels par mètre
  const canvas = document.createElement('canvas');
  canvas.width = (x1 - x0) * px;
  canvas.height = Math.round((z1 - z0) * px);
  const g = canvas.getContext('2d');
  const X = (x) => (x - x0) * px;
  const Z = (z) => (z - z0) * px;
  const rand = seeded(11);

  for (let z = z0; z < z1; z += 0.3) {
    g.fillStyle = `hsl(184, 42%, ${30 + rand() * 7}%)`;
    g.fillRect(0, Z(z), canvas.width, 0.3 * px);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, Z(z), canvas.width, 3);
    g.fillRect(rand() * canvas.width, Z(z), 3, 0.3 * px);
  }

  // Raquette corail.
  g.fillStyle = 'rgba(232, 102, 70, 0.88)';
  g.fillRect(X(-2.45), Z(z0), 4.9 * px, (4.6 - z0) * px);

  g.strokeStyle = '#ffe9c4';
  g.lineWidth = 0.07 * px;
  g.strokeRect(X(-2.45), Z(z0), 4.9 * px, (4.6 - z0) * px);
  g.beginPath();
  g.arc(X(0), Z(4.6), 1.8 * px, 0, Math.PI);
  g.stroke();
  // Ligne à 3 points.
  g.beginPath();
  g.arc(X(0), Z(0), COURT.threePointRadius * px, 0, Math.PI);
  g.stroke();
  g.strokeRect(X(-COURT.halfWidth), Z(z0 + 0.4), 2 * COURT.halfWidth * px, (COURT.maxZ - z0 - 0.2) * px);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const court = mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat('#ffffff', { map: texture }), {
    z: (z0 + z1) / 2,
    y: 0,
    cast: false,
    receive: true,
  });
  court.rotation.x = -Math.PI / 2;
  return court;
}

function createPalm(x, z, height, lean, seed) {
  const rand = seeded(seed);
  const palm = new THREE.Group();
  const trunk = mat('#6b4430');
  const segments = 8;
  let tx = 0;
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const h = height / segments;
    const nx = lean * ((i + 1) / segments) ** 2;
    const s = mesh(new THREE.CylinderGeometry(0.2 - t * 0.09, 0.23 - t * 0.09, h * 1.08, 8), trunk, {
      x: (tx + nx) / 2,
      y: h * (i + 0.5),
    });
    s.rotation.z = -Math.atan2(nx - tx, h);
    palm.add(s);
    tx = nx;
  }
  const leafMat = mat('#1f5c43', { side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const len = 2.4 + rand() * 0.9;
    const geo = new THREE.PlaneGeometry(len, 0.75, 10, 2);
    geo.translate(len / 2, 0, 0);
    const p = geo.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j) / len;
      const v = p.getY(j);
      const width = Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.05)) * (j % 2 ? 1 : 0.72);
      p.setXYZ(j, p.getX(j), 0.8 * u - 1.7 * u * u - Math.abs(v) * 0.35, v * width);
    }
    geo.computeVertexNormals();
    const leaf = mesh(geo, leafMat, { x: tx, y: height });
    leaf.rotation.y = (i / 9) * Math.PI * 2 + rand() * 0.4;
    palm.add(leaf);
  }
  for (let i = 0; i < 3; i++) {
    palm.add(mesh(new THREE.SphereGeometry(0.16, 10, 8), mat('#4a2e1c'), { x: tx + Math.cos(i * 2.1) * 0.2, y: height - 0.2, z: Math.sin(i * 2.1) * 0.2 }));
  }
  palm.position.set(x, 0, z);
  return palm;
}

function createProps() {
  const group = new THREE.Group();
  group.add(
    createPalm(-10, -4, 6.2, 1.4, 3),
    createPalm(-12.5, 3, 5.0, -0.8, 5),
    createPalm(10.5, -3, 5.6, -1.5, 9),
    createPalm(11.5, 7, 6.6, 0.9, 13),
    createPalm(-11, 11, 5.8, 1.1, 17),
  );
  // Parasol et serviette.
  const parasol = new THREE.Group();
  parasol.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8), mat('#f4e3c1'), { y: 1.1 }));
  for (let i = 0; i < 8; i++) {
    const slice = new THREE.ConeGeometry(1.4, 0.55, 3, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4);
    parasol.add(mesh(slice, mat(i % 2 ? '#f26a4b' : '#ffe2b0', { side: THREE.DoubleSide }), { y: 2.3 }));
  }
  parasol.position.set(-9.4, 0, 5.5);
  parasol.rotation.z = 0.14;
  group.add(parasol, mesh(new THREE.BoxGeometry(1, 0.03, 1.9), mat('#3b7f9e'), { x: -9, z: 6.4, y: 0.03 }));

  // Torches aux coins.
  for (const [x, z] of [[-8.4, -1.4], [8.4, -1.4], [-8.4, 11.6], [8.4, 11.6]]) {
    group.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 8), mat('#5a3a25'), { x, z, y: 0.75 }));
    group.add(mesh(new THREE.ConeGeometry(0.12, 0.4, 8), new THREE.MeshBasicMaterial({ color: '#ffb347' }), { x, z, y: 1.7, cast: false }));
  }

  const rand = seeded(23);
  const rock = mat('#7a5560', { flatShading: true });
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const r = 0.2 + rand() * 0.5;
    const m = mesh(new THREE.DodecahedronGeometry(r), rock, { x: side * (10 + rand() * 8), y: r * 0.3, z: -8 + rand() * 14 });
    m.scale.y = 0.6;
    group.add(m);
  }
  return group;
}

function createHoop() {
  const hoop = new THREE.Group();
  const wood = mat('#8a5a35');
  hoop.add(mesh(new THREE.CylinderGeometry(HOOP.poleRadius, HOOP.poleRadius * 1.25, HOOP.poleHeight, 12), wood, { z: HOOP.poleZ, y: HOOP.poleHeight / 2 }));
  const armLength = HOOP.boardZ - HOOP.poleZ;
  hoop.add(mesh(new THREE.BoxGeometry(0.1, 0.1, armLength), wood, { z: HOOP.poleZ + armLength / 2, y: 3.2 }));

  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 420;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff0d2';
  g.fillRect(0, 0, 720, 420);
  g.strokeStyle = '#e8664a';
  g.lineWidth = 26;
  g.strokeRect(13, 13, 694, 394);
  g.lineWidth = 16;
  g.strokeRect(244, 190, 232, 170);
  g.fillStyle = '#1f6f78';
  g.font = '900 62px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('SABLE BRÛLANT', 360, 120);
  const face = new THREE.CanvasTexture(canvas);
  face.colorSpace = THREE.SRGBColorSpace;
  const side = mat('#e8664a');
  const front = mat('#ffffff', { map: face });
  hoop.add(
    mesh(
      new THREE.BoxGeometry(HOOP.boardHalfWidth * 2, HOOP.boardTop - HOOP.boardBottom, HOOP.boardThickness),
      [side, side, side, side, front, side],
      { z: HOOP.boardZ, y: (HOOP.boardTop + HOOP.boardBottom) / 2 },
    ),
  );

  const orange = mat('#ff5a1f', { roughness: 0.4, metalness: 0.3 });
  const rim = mesh(new THREE.TorusGeometry(HOOP.rimRadius, HOOP.rimTube * 1.4, 10, 36), orange, { y: HOOP.rimHeight });
  rim.rotation.x = Math.PI / 2;
  hoop.add(rim);
  const gap = -HOOP.boardZ - HOOP.rimRadius;
  hoop.add(mesh(new THREE.BoxGeometry(0.12, 0.03, gap), orange, { y: HOOP.rimHeight, z: -HOOP.rimRadius - gap / 2 }));

  const netGeo = new THREE.CylinderGeometry(HOOP.rimRadius, HOOP.rimRadius * 0.62, 0.4, 14, 4, true);
  netGeo.translate(0, -0.2, 0);
  const net = new THREE.LineSegments(new THREE.WireframeGeometry(netGeo), new THREE.LineBasicMaterial({ color: '#fff6e6' }));
  net.position.y = HOOP.rimHeight;
  hoop.add(net);
  return { hoop, net };
}

export function createBallMesh() {
  const group = new THREE.Group();
  group.add(mesh(new THREE.SphereGeometry(BALL.radius, 24, 18), mat('#f08a24', { roughness: 0.6 })));
  const seam = mat('#1d3b47');
  const ring = new THREE.TorusGeometry(BALL.radius * 1.001, 0.006, 6, 36);
  for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) {
    const r = mesh(ring, seam, { cast: false });
    r.rotation.set(rx, ry, 0);
    group.add(r);
  }
  return group;
}

export function createWorld() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#c9606a', 45, 140);
  const time = { value: 0 };

  const sky = createSky();
  const sea = createSea(time);
  const { hoop, net } = createHoop();
  scene.add(sky, sea, createSand(), createCourt(), createProps(), hoop);

  const ambient = new THREE.HemisphereLight('#ffc4a0', '#6a4a63', 1.5);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#ffb070', 2.3);
  sun.position.set(-9, 9, -3);
  sun.target.position.set(0, 0, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  const fill = new THREE.DirectionalLight('#8fb6ff', 0.6);
  fill.position.set(6, 5, 10);
  scene.add(sun, sun.target, fill);

  function setNight(on) {
    sky.material.uniforms.night.value = sea.material.uniforms.night.value = on ? 1 : 0;
    ambient.color.set(on ? '#8ea2ff' : '#ffc4a0');
    ambient.intensity = on ? 0.85 : 1.5;
    sun.color.set(on ? '#aabbff' : '#ffb070');
    sun.intensity = on ? 1.1 : 2.3;
    scene.fog.color.set(on ? '#141433' : '#c9606a');
  }

  return { scene, net, time, setNight };
}
