import * as T from 'three';

export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function texture(width, height, paint, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  if (color) map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

function surface(kind, seed, repeats, options, depth, size = 1024) {
  const wetGround = kind === 'gravel' || kind === 'concrete';
  const wetWall = kind === 'wall';
  const cement = wetWall || kind === 'concrete';
  const layers = ['color', 'height', 'roughness'].map(channel =>
    texture(size, size, (ctx, w, h) => {
      const random = rng(seed);
      const rgb = (r, g = r, b = r) => `rgb(${r},${g},${b})`;
      const color = channel === 'color', height = channel === 'height';
      const palette = {
        gravel: '#3b3935', concrete: '#77726b', wall: '#696867', steel: '#cbccca',
        siding: '#a3aaad', fabric: '#ebebea', livery: '#c4c9c6',
      };
      const roughness = { gravel: 225, concrete: 218, wall: 216, steel: 34, siding: 78, fabric: 237, livery: 91 };
      ctx.fillStyle = color ? palette[kind] : rgb(height ? 130 : roughness[kind]);
      ctx.fillRect(0, 0, w, h);
      if (kind === 'gravel') {
        for (let i = 0; i < 11700; i++) {
          const x = random() * w, y = random() * h, r = 1 + random() ** 1.6 * 13;
          const v = Math.floor(44 + random() * 105), angle = random() * 6.28;
          const dx = Math.cos(angle) * r, dy = Math.sin(angle) * r;
          const skew = random() * .37 + .5;
          const xs = x < r ? [x, x + w] : x > w - r ? [x, x - w] : [x];
          const ys = y < r ? [y, y + h] : y > h - r ? [y, y - h] : [y];
          for (const px of xs) for (const py of ys) {
            ctx.beginPath();
            ctx.moveTo(px - dx, py - dy);
            ctx.lineTo(px - dx * .28 + dy * skew, py - dy * .28 - dx * skew);
            ctx.lineTo(px + dx * .66 + dy * .49, py + dy * .66 - dx * .49);
            ctx.lineTo(px + dx, py + dy);
            ctx.lineTo(px + dx * .21 - dy * .53, py + dy * .21 + dx * .53);
            ctx.lineTo(px - dx * .65 - dy * .4, py - dy * .65 + dx * .4);
            ctx.closePath();
            ctx.fillStyle = color ? rgb(v + 9, v + 2, v - 3) : rgb(height ? v + 43 : 195 + Math.floor(v / 4));
            ctx.fill();
            ctx.strokeStyle = color ? '#2b262470' : height ? '#2a2a2a9c' : '#cfcfcf99';
            ctx.stroke();
            if (color) {
              ctx.beginPath();
              ctx.moveTo(px - dx, py - dy);
              ctx.lineTo(px - dx * .28 + dy * skew, py - dy * .28 - dx * skew);
              ctx.lineTo(px + dx * .66 + dy * .49, py + dy * .66 - dx * .49);
              ctx.strokeStyle = '#d2c8b755';
              ctx.stroke();
            }
          }
        }
      } else {
        if (kind === 'siding') for (let y = 0; y < h; y += 64) {
          const rib = ctx.createLinearGradient(0, y, 0, y + 64);
          rib.addColorStop(0, color ? '#707a7d' : rgb(height ? 111 : 92));
          rib.addColorStop(.19, color ? '#b7bfc0' : rgb(height ? 163 : 63));
          rib.addColorStop(.54, color ? '#9fa9a9' : rgb(height ? 181 : 54));
          rib.addColorStop(.81, color ? '#8a9699' : rgb(height ? 147 : 74));
          rib.addColorStop(1, color ? '#707a7d' : rgb(height ? 111 : 92));
          ctx.fillStyle = rib;
          ctx.fillRect(0, y, w, 64);
        }
        if (cement || kind === 'livery') for (let i = 0; i < 160; i++) {
          const x = random() * w, y = random() * h, r = 12 + random() * 100;
          const stain = ctx.createRadialGradient(x, y, 0, x, y, r);
          stain.addColorStop(0, color ? (i % 3 ? '#4c433850' : '#c5b99c55') : height ? '#4646461d' : '#b2b2b240');
          stain.addColorStop(1, '#0000');
          ctx.fillStyle = stain;
          ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
        if (wetWall || kind === 'livery') {
          for (let i = 0; i < 190; i++) {
            const x = random() * w, y = (random() ** 4) * h * .8;
            const width = 2 + random() ** 2 * 28, length = 30 + random() ** 2 * h * .8;
            const flow = ctx.createLinearGradient(0, y, 0, y + length);
            flow.addColorStop(0, '#0000');
            flow.addColorStop(.18, color ? '#211d1468' : height ? '#74747420' : '#55555565');
            flow.addColorStop(1, '#0000');
            ctx.fillStyle = flow;
            ctx.fillRect(x, y, width, length);
          }
        }
        if (kind === 'fabric') {
          for (let x = 0; x < w; x += 4) for (let y = 0; y < h; y += 4) {
            const thread = ((x + y) % 8 ? 1 : -1) * 19 + Math.floor(random() * 21);
            ctx.fillStyle = rgb((color ? 197 : height ? 119 : 205) + thread);
            ctx.fillRect(x, y, 4, 4);
            ctx.fillStyle = color ? '#fffa' : height ? '#ffffff50' : '#fff3';
            ctx.fillRect(x + 1, y + 1, 1, 2);
          }
        }
        for (let i = 0; i < 25000; i++) {
          const x = random() * w, y = random() * h, n = random(), stretch = random();
          ctx.fillStyle = n > .46 ? '#fff2' : '#0003';
          ctx.fillRect(x, y, cement ? 1 + stretch * 5 : 1 + stretch * (kind === 'fabric' ? 3 : 95), cement ? 1 + stretch * 3 : 1);
        }
      }
      if (wetGround) {
        const puddles = rng(seed + 183);
        for (let i = 0; i < (kind === 'gravel' ? 12 : 5); i++) {
          const x = puddles() * w, y = puddles() * h;
          const rx = 30 + puddles() * 160, ry = 11 + puddles() * 70, angle = puddles() * Math.PI;
          for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
            const px = x + ox, py = y + oy;
            if (px < -rx || px > w + rx || py < -rx || py > h + rx) continue;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(angle);
            ctx.scale(rx, ry);
            const water = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
            const fill = color ? (i % 3 ? '#181a1bdd' : '#242121df') : height ? '#868686f5' : '#141414';
            water.addColorStop(0, fill);
            water.addColorStop(.37, fill);
            water.addColorStop(.71, color ? '#1c1c1975' : height ? '#86868666' : '#57575791');
            water.addColorStop(1, '#0000');
            ctx.fillStyle = water;
            ctx.fillRect(-1, -1, 2, 2);
            ctx.restore();
          }
        }
      }
    }, channel === 'color'));
  const [map, heightMap, roughnessMap] = layers;
  const pixels = heightMap.image.getContext('2d').getImageData(0, 0, size, size).data;
  const normalMap = texture(size, size, (ctx, w, h) => {
    const image = ctx.createImageData(w, h);
    const sample = (x, y) => pixels[4 * (((y + h) % h) * w + (x + w) % w)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y), r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const nx = (tl + 2 * l + bl - tr - 2 * r - br) * depth / 255;
      const ny = (bl + 2 * b + br - tl - 2 * t - tr) * depth / 255;
      const inv = 127.5 / Math.hypot(nx, ny, 1);
      const i = (y * w + x) * 4;
      image.data[i] = 128 + nx * inv;
      image.data[i + 1] = 128 + ny * inv;
      image.data[i + 2] = 128 + inv;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, false);
  heightMap.dispose();
  for (const layer of [map, normalMap, roughnessMap]) layer.repeat.set(...repeats);
  return new T.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1, ...options });
}

export function materials() {
  const solid = (color, roughness = .8, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const light = (color, intensity) => new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity });
  const paint = surface('livery', 312, [1, 1], { metalness: .43 }, .3, 512);
  const livery = (color, metalness) => {
    const material = paint.clone();
    material.color.setHex(color);
    material.metalness = metalness;
    return material;
  };
  return {
    gravel: surface('gravel', 306, [9, 12], { metalness: .16, envMapIntensity: 1.23 }, .54),
    sleeper: surface('concrete', 83, [1, 1], { color: 0xc0b9ae }, .46),
    wall: surface('wall', 108, [5, 1], { color: 0xbec0bd, metalness: .06 }, .65),
    steel: surface('steel', 37, [1, 19], { color: 0xdad7cf, metalness: .95 }, .09, 512),
    siding: surface('siding', 91, [2, .55], { metalness: .82 }, .32),
    fabric: surface('fabric', 138, [3, 3], {}, .22, 512),
    black: solid(0x171c21), rust: solid(0x49352b, .87, .36),
    navy: livery(0x1c353c, .43), cream: livery(0xb9b9a7, .34), teal: livery(0x27776a, .41),
    yellow: solid(0xe7a63c, .55), orange: solid(0xbb4e27), cable: solid(0x242323),
    glass: new T.MeshPhysicalMaterial({
      color: 0x42606c, roughness: .06, metalness: .32, clearcoat: 1, clearcoatRoughness: .065,
      transparent: true, opacity: .54, depthWrite: false, envMapIntensity: 1.45,
    }),
    cabin: light(0xc5a784, .29), rubber: solid(0x252529),
    white: light(0xffeed3, 5.3), red: light(0xff3318, 3.3), amber: light(0xfcb357, 3.4),
    coin: solid(0xffc44c, .27, .78), silver: solid(0xc4cdd1, .34, .58),
    violet: light(0xaf8bff, .9), aqua: light(0x57e1c7, .9),
  };
}
