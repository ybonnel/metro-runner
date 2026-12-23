import * as T from 'three';
import { box, sign } from './models.js';
import { rng, texture } from './surfaces.js';
import { segmentLength as span, zoneLength, zoneIndex } from './zones.js';

const half = span / 2;
const signs = {
  tunnel: 'TUNNEL CENTRAL',
  bridge: 'VIADUC DU FLEUVE',
  station: 'GARE NOCTURNE',
};

function marker(parent, material, x, y, z, angle = 0, w = 3.3) {
  const board = new T.Mesh(new T.PlaneGeometry(w, .54), material);
  board.position.set(x, y, z);
  board.rotation.y = angle;
  parent.add(board);
}

function brace(group, material, x, y0, z0, y1, z1, width = .14) {
  const dy = y1 - y0, dz = z1 - z0;
  box(group, material, x, (y0 + y1) / 2, (z0 + z1) / 2, width, Math.hypot(dy, dz), width)
    .rotation.x = Math.atan2(dz, dy);
}

function arch() {
  const points = [], uv = [], indices = [];
  const count = 32;
  for (let i = 0; i <= count; i++) {
    const angle = Math.PI * i / count;
    const x = 9 * Math.cos(angle), y = 2.4 + 5.5 * Math.sin(angle);
    points.push(x, y, -half, x, y, half);
    uv.push(i / count, 0, i / count, 1);
    if (i) {
      const p = 2 * i;
      indices.push(p - 2, p - 1, p, p, p - 1, p + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function rib(size, depth) {
  const shape = new T.Shape();
  for (let i = 0; i <= 64; i++) {
    const angle = Math.PI * (i < 33 ? i : 64 - i) / (i < 33 ? 32 : 31);
    const outer = i < 33 ? size : -size;
    const x = (9 + outer) * Math.cos(angle), y = 2.4 + (5.5 + outer) * Math.sin(angle);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

export function trackside(m, glow) {
  const amber = m.amber;
  const emit = (color, intensity) => new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity });
  const led = emit(0xc8edff, 3.1), cyan = emit(0x24cfff, 2.8), pink = emit(0xf755bc, 2.3);
  const tunnelSign = sign(signs.tunnel, { led: true, color: '#c9f4ff', border: '#557981' });
  const bridgeSign = sign(signs.bridge, { color: '#e5f0fa', background: '#203d54', border: '#8daab8' });
  const stationSign = sign(signs.station, { led: true, color: '#75edff', background: '#111e34', border: '#1b5d81' });
  const panelSign = sign('08   QUAI', { led: true, color: '#ffce83', background: '#25202a', border: '#6a5a5b' });
  const railSteel = new T.MeshStandardMaterial({ color: 0x3c505e, metalness: .73, roughness: .36, normalMap: m.steel.normalMap, normalScale: new T.Vector2(.45, .45) });
  const vault = m.wall.clone();
  vault.side = T.DoubleSide;
  vault.color.setHex(0x78818b);
  const tileMap = texture(512, 256, (ctx, w, h) => {
    const random = rng(2943), width = w / 16, height = h / 8;
    ctx.fillStyle = '#293137';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 16; col++) {
      const gray = Math.round(104 + random() * 34);
      const x = (col + (row % 2) * .5) * width, y = row * height;
      ctx.fillStyle = `rgb(${gray},${gray + 7},${gray + 8})`;
      ctx.fillRect(x + 1, y + 1, width - 2, height - 2);
      ctx.fillStyle = '#d6e4d51c';
      ctx.fillRect(x + 2, y + 2, width - 4, 2);
    }
  });
  tileMap.repeat.set(3, 1);
  const tile = new T.MeshStandardMaterial({ map: tileMap, roughnessMap: m.wall.roughnessMap, roughness: .72 });
  const shell = arch(), archRib = rib(.13, .19), portalRib = rib(.39, .66);
  const waterNormal = texture(512, 512, (ctx, w, h) => {
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const wave = Math.sin(y * 0.184 + Math.sin(x * .061) * 2.2) + Math.sin(y * .43 - x * .024) * .32;
      image.data[i] = 128 + wave * 5 + Math.cos(x * .078) * 5;
      image.data[i + 1] = 128 + wave * 17;
      image.data[i + 2] = 252;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, false);
  waterNormal.repeat.set(12, 8);
  const water = new T.MeshPhysicalMaterial({
    color: 0x395b7e, normalMap: waterNormal, roughness: .17, metalness: .39, clearcoat: .72, clearcoatRoughness: .22,
  });
  const platform = m.wall.clone();
  platform.color.setHex(0x737687);
  platform.roughness = .56;
  const canopy = m.navy.clone();
  canopy.color.setHex(0x263247);

  function tunnel() {
    const group = new T.Group();
    const roof = new T.Mesh(shell, vault);
    roof.receiveShadow = true;
    group.add(roof);
    for (const side of [-1, 1]) {
      const x = side * 9;
      box(group, tile, x, 1.12, 0, .38, 2.61, span);
      box(group, m.navy, side * 8.78, 2.16, 0, .035, .19, span);
      box(group, m.rust, side * 8.48, -.006, 0, .73, .34, span);
      box(group, m.cable, side * 8.76, 2.81, 0, .15, .13, span);
      box(group, m.cable, side * 8.76, 3.14, 0, .12, .078, span);
      for (const z of [-10.5, -3.5, 3.5, 10.5]) {
        box(group, m.black, side * 4.1, 6.71, z, .42, .17, 4.9);
        box(group, led, side * 4.1, 6.61, z, .28, .083, 4.64);
        box(group, m.wall, side * 8.74, 1.09, z, .28, 2.65, .28);
      }
      const turn = -side * Math.PI / 2;
      marker(group, tunnelSign, side * 8.78, 1.67, 3.5, turn, 2.3);
    }
    for (const z of [-7, 7]) {
      const rib = new T.Mesh(archRib, vault);
      rib.position.z = z;
      group.add(rib);
    }
    return group;
  }

  function viaduct() {
    const group = new T.Group();
    box(group, railSteel, 0, -.54, 0, 19.1, .47, span);
    box(group, water, 0, -7.8, 0, 158, .09, span);
    box(group, m.wall, 0, -4.13, -7, 4.9, 7.3, 2.5);
    for (const side of [-1, 1]) {
      const x = side * 8.7;
      box(group, railSteel, x, .19, 0, .39, .32, span);
      box(group, railSteel, x, 2.07, 0, .32, .31, span);
      box(group, m.silver, x - side * .19, 1.16, 0, .07, .08, span);
      for (let i = 0; i < 8; i++) {
        const z = i * 3.5 - half;
        box(group, railSteel, x, 1.11, z, .23, 1.84, .23);
        brace(group, railSteel, x, i % 2 ? 1.95 : .35, z, i % 2 ? .35 : 1.95, z + 3.5, .19);
      }
      box(group, railSteel, x, 3.31, 5, .15, 2.55, .18);
      box(group, led, x - side * .19, 4.55, 5, .43, .11, .22);
      marker(group, bridgeSign, x - side * .22, 1.54, 3.9, -side * Math.PI / 2, 2.75);
      const farX = side * 28;
      box(group, railSteel, farX, -1.56, 0, 3.1, .36, span);
      box(group, m.wall, farX, -4.76, -half, 3.35, 6.43, 1.25);
      for (let j = 0; j < 7; j++) {
        const z = -half + 4 * j;
        const height = t => .56 + Math.sin(Math.PI * t / span) * 3.85;
        brace(group, railSteel, farX, height(4 * j) - 1.39, z, height(4 * (j + 1)) - 1.39, z + 4, .35);
        box(group, m.cable, farX, (height(4 * j) - 3) / 2, z, .079, height(4 * j), .079);
        if (j % 2 === 0) box(group, amber, farX - side * 1.48, -1.3, z, .16, .12, .18);
      }
    }
    return group;
  }

  function station() {
    const group = new T.Group();
    for (const side of [-1, 1]) {
      const x = side * 8.45;
      box(group, platform, x, .22, 0, 6.45, .90, span);
      box(group, m.wall, side * 5.16, .38, 0, .14, .53, span);
      box(group, m.yellow, side * 5.42, .68, 0, .34, .024, span);
      box(group, canopy, x, 4.82, 0, 6.85, .37, span, true);
      box(group, railSteel, side * 5.17, 4.62, 0, .27, .34, span);
      box(group, cyan, side * 5.02, 4.61, 0, .065, .067, span);
      box(group, pink, side * 11.73, 4.54, 0, .14, .125, span);
      box(group, tile, side * 11.57, 2.41, 0, .34, 3.42, span);
      for (const z of [-9, 0, 9]) {
        for (const column of [6.12, 10.77]) {
          box(group, railSteel, side * column, 2.64, z, .29, 4.03, .29, true);
          box(group, m.wall, side * column, .79, z, .46, .24, .46);
        }
        box(group, m.black, side * 7.68, 4.48, z, 3.94, .14, .22);
        box(group, led, side * 7.68, 4.38, z, 3.84, .065, .135);
      }
      box(group, m.black, side * 9.75, 1.93, 3.5, .17, 2.45, 4.85);
      box(group, pink, side * 9.64, 3.17, 3.5, .065, .071, 4.84);
      marker(group, stationSign, side * 9.64, 2.59, 3.5, -side * Math.PI / 2, 4.5);
      marker(group, panelSign, side * 6.7, 3.35, -2.8, 0, 1.46);
      box(group, m.rust, side * 8.21, 1.09, -5.9, .58, .15, 2.82);
      for (const z of [-6.8, -5]) box(group, railSteel, side * 8.21, .89, z, .44, .41, .16);
      glow(group, side * 5.13, 4.55, 1.8, .4);
    }
    return group;
  }

  const prototypes = [null, tunnel(), viaduct(), station()];
  function portal(z, isEntry) {
    const group = new T.Group();
    const mesh = new T.Mesh(portalRib, m.wall);
    mesh.castShadow = true;
    mesh.position.z = z;
    group.add(mesh);
    for (const side of [-1, 1]) box(group, m.wall, side * 9.14, 1.18, z, .65, 2.56, .69, true);
    if (isEntry) marker(group, tunnelSign, 0, 7.69, z + .41, 0, 3.8);
    return group;
  }
  return (zone, chunk) => {
    if (zone === 0) return null;
    const group = prototypes[zone].clone();
    if (zone === 1 && chunk === 0) group.add(portal(half, true));
    if (zone === 1 && chunk === zoneLength / span - 1) group.add(portal(-half, false));
    return group;
  };
}

export function rain(scene) {
  const random = rng(6481);
  const drops = Array.from({ length: 300 }, () => [random() * 21 - 10.5, random(), random() * 46]);
  const points = new Float32Array(drops.length * 6);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage));
  const material = new T.LineBasicMaterial({ color: 0xacc8f8, transparent: true, depthWrite: false });
  const lines = new T.LineSegments(geometry, material);
  lines.frustumCulled = false;
  scene.add(lines);
  return (time, distance, opacity) => {
    lines.visible = opacity > .02;
    if (!lines.visible) return;
    material.opacity = opacity * .24;
    for (let i = 0; i < drops.length; i++) {
      const [x, seed, offset] = drops[i];
      const y = 9 - ((seed * 10 + time * (10 + seed * 4)) % 10);
      const z = 10 - ((offset + distance * .17) % 46);
      const j = i * 6;
      const drift = y * .04;
      points[j] = x + drift;
      points[j + 1] = y;
      points[j + 2] = z;
      points[j + 3] = x + drift + .015;
      points[j + 4] = y + (zoneIndex(distance - z) === 3 ? .24 + seed * .22 : 0);
      points[j + 5] = z - .029;
    }
    geometry.attributes.position.needsUpdate = true;
  };
}
