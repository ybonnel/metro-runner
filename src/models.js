import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { texture } from './surfaces.js';

const cube = new T.BoxGeometry(1, 1, 1);

export function box(group, material, x, y, z, w, h, d, shadow = false) {
  const mesh = new T.Mesh(cube, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function mesh(group, geometry, material, x, y, z) {
  const result = new T.Mesh(geometry, material);
  result.position.set(x, y, z);
  result.castShadow = true;
  result.receiveShadow = true;
  group.add(result);
  return result;
}

function groupAt(parent, x, y, z) {
  const group = new T.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function batchCubes(group) {
  group.updateMatrixWorld(true);
  const batches = new Map();
  group.traverse(child => {
    if (child.geometry !== cube || child.material.transparent) return;
    let byShadow = batches.get(child.material);
    if (!byShadow) batches.set(child.material, byShadow = [[], []]);
    byShadow[Number(child.castShadow)].push(child);
  });
  for (const [material, byShadow] of batches) byShadow.forEach((cubes, shadow) => {
    if (cubes.length < 3) return;
    const batch = new T.InstancedMesh(cube, material, cubes.length);
    batch.castShadow = Boolean(shadow);
    batch.receiveShadow = true;
    cubes.forEach((child, index) => {
      batch.setMatrixAt(index, child.matrixWorld);
      child.removeFromParent();
    });
    group.add(batch);
  });
}

export function sign(label, options = {}) {
  const map = texture(options.width ?? 512, options.height ?? 128, (ctx, w, h) => {
    ctx.fillStyle = options.background ?? '#171f23';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = options.border ?? '#a58250';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.font = `bold ${options.fontSize ?? 57}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = options.color ?? '#ffd479';
    ctx.fillText(label, w / 2, h / 2 + 2, w - 24);
    if (options.led) {
      ctx.fillStyle = '#080d10bc';
      for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
      for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 2, h);
    }
  });
  return new T.MeshBasicMaterial({ map, color: options.led ? new T.Color().setRGB(2.7, 2.25, 1.7) : 0xffffff });
}

export function buildModels(m, rules) {
  const trainSign = sign('08  GARE CENTRALE', { led: true, background: '#14131a', border: '#292522', color: '#ffbf69' });
  const warnSign = sign('▼  ▼  ▼', { background: '#a8531c', color: '#fff5cd' });
  const glowMap = texture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (const [stop, alpha] of [[0, .92], [.14, .38], [.36, .13], [.7, .03], [1, 0]]) {
      g.addColorStop(stop, `rgba(255,213,161,${alpha})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const glowMaterial = new T.SpriteMaterial({ map: glowMap, transparent: true, depthWrite: false, blending: T.AdditiveBlending });

  function glow(group, x, y, z, size) {
    const sprite = new T.Sprite(glowMaterial);
    sprite.position.set(x, y, z);
    sprite.scale.set(size, size, 1);
    group.add(sprite);
  }

  function beam(group, x, y, z, length, radius, warm = false) {
    const geo = new T.CylinderGeometry(radius, .038, length, 24, 1, true);
    geo.translate(0, length / 2, 0);
    const shaft = new T.Mesh(geo, new T.ShaderMaterial({
      uniforms: {
        tint: { value: new T.Color(warm ? 0xffa552 : 0xffe5b0) },
        density: { value: warm ? .065 : .087 },
      },
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: `
        varying vec3 normalV, view;
        varying vec2 st;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          view = -mv.xyz;
          normalV = normalMatrix * normal;
          st = uv;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 tint;
        uniform float density;
        varying vec3 normalV, view;
        varying vec2 st;
        void main() {
          float angle = pow(abs(dot(normalize(normalV), normalize(view))), .8);
          float falloff = smoothstep(0., .21, st.y) * (1. - smoothstep(.83, 1., st.y));
          gl_FragColor = vec4(tint, angle * falloff * density);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }));
    shaft.position.set(x, y, z);
    shaft.rotation.x = warm ? Math.PI : Math.PI / 2 + .043;
    group.add(shaft);
  }

  function train(moving) {
    const g = new T.Group(), length = moving ? rules.movingLength : rules.trainLength;
    const half = length / 2;
    box(g, m.black, 0, .47, 0, 2.32, .43, length - .54, true);
    mesh(g, new RoundedBoxGeometry(2.62, 2.32, length - .12, 3, .19), m.cream, 0, 1.79, 0);
    mesh(g, new RoundedBoxGeometry(2.642, .61, length - .39, 2, .06), m.siding, 0, 1.09, 0);
    box(g, m.navy, 0, 1.495, 0, 2.646, .147, length - .46);
    box(g, m.teal, 0, 1.393, 0, 2.652, .065, length - .47);
    box(g, m.siding, 0, 2.811, 0, 2.50, .1, length - .3);
    for (const side of [-1, 1]) {
      for (const ratio of [-.35, -.18, .02, .21, .38]) {
        const z = ratio * length;
        if (ratio === -.18 || ratio === .21) {
          box(g, m.rubber, side * 1.316, 1.62, z, .026, 1.93, 1.69);
          box(g, m.silver, side * 1.329, 1.62, z, .035, 1.86, 1.61);
          box(g, m.black, side * 1.36, 1.62, z, .018, 1.87, .025);
          box(g, m.rust, side * 1.341, .68, z, .12, .042, 1.60);
          for (const offset of [-.39, .39]) {
            mesh(g, new RoundedBoxGeometry(.041, .72, .57, 2, .059), m.black, side * 1.351, 2.04, z + offset);
            box(g, m.cabin, side * 1.373, 2.30, z + offset, .008, .057, .445);
            box(g, m.glass, side * 1.382, 2.04, z + offset, .012, .646, .49);
            box(g, m.black, side * 1.367, 1.41, z + offset / 2, .022, .11, .07);
          }
        } else {
          mesh(g, new RoundedBoxGeometry(.052, .81, 1.72, 3, .081), m.black, side * 1.322, 2.106, z);
          box(g, m.cabin, side * 1.353, 2.416, z, .008, .052, 1.5);
          for (const dz of [-.44, .44]) {
            box(g, m.navy, side * 1.354, 1.89, z + dz, .009, .29, .39);
            box(g, m.glass, side * 1.366, 2.11, z + dz, .019, .675, .748);
          }
          box(g, m.rubber, side * 1.363, 2.11, z, .022, .69, .059);
          box(g, m.silver, side * 1.326, 1.69, z, .028, .021, 1.68);
        }
      }
    }
    for (const z of [-half + 2, half - 2]) {
      box(g, m.rubber, 0, .53, z, 2.07, .5, 1.72);
      for (const dx of [-.92, .92]) for (const dz of [-.59, .59]) {
        const wheel = mesh(g, new T.CylinderGeometry(.34, .328, .16, 24), m.silver, dx, .36, z + dz);
        wheel.rotation.z = Math.PI / 2;
        const hub = mesh(g, new T.CylinderGeometry(.162, .18, .19, 14), m.rust, dx * 1.05, .36, z + dz);
        hub.rotation.z = Math.PI / 2;
        box(g, m.rust, dx, .54, z + dz * .58, .13, .33, .17);
      }
    }
    for (const z of [-half, half]) {
      const face = Math.sign(z);
      const cab = groupAt(g, 0, 0, z);
      cab.rotation.y = face > 0 ? 0 : Math.PI;
      mesh(cab, new RoundedBoxGeometry(2.56, 2.21, .49, 4, .223), m.navy, 0, 1.76, -.075);
      mesh(cab, new RoundedBoxGeometry(2.47, .71, .333, 3, .137), m.cream, 0, 1.046, .083);
      const windshield = groupAt(cab, 0, 2.16, .159);
      windshield.rotation.x = -.17;
      mesh(windshield, new RoundedBoxGeometry(2.16, .83, .096, 3, .085), m.black, 0, 0, 0);
      box(windshield, m.cabin, 0, .31, .058, 1.45, .05, .012);
      box(windshield, m.navy, 0, -.24, .058, 1.86, .12, .012);
      for (const x of [-.485, .485]) {
        mesh(windshield, new RoundedBoxGeometry(.93, .665, .029, 2, .055), m.glass, x, 0, .075);
        const wiper = box(windshield, m.rubber, x - .115, -.084, .105, .052, .46, .024);
        wiper.rotation.z = .63;
        box(windshield, m.black, x - .19, -.014, .111, .035, .35, .028).rotation.z = 1.13;
      }
      const board = new T.Mesh(new T.PlaneGeometry(1.65, .32), trainSign);
      board.position.set(0, 2.675, .181);
      cab.add(board);
      box(cab, m.teal, 0, 1.395, .245, 2.28, .059, .031);
      box(cab, m.black, 0, .66, .229, 2.27, .145, .211);
      mesh(cab, new RoundedBoxGeometry(.38, .20, .34, 2, .043), m.rust, 0, .61, .37);
      box(cab, m.black, 0, .61, .55, .24, .13, .12);
      for (const x of [-.91, .91]) {
        const headlight = moving && face > 0;
        mesh(cab, new RoundedBoxGeometry(.39, .196, .073, 3, .053), m.rubber, x, 1.15, .243);
        for (const dx of [-.081, .081]) {
          const lamp = mesh(cab, new T.CylinderGeometry(.064, .064, .032, 20), headlight ? m.white : m.red, x + dx, 1.15, .293);
          lamp.rotation.x = Math.PI / 2;
        }
        glow(cab, x, 1.15, .319, headlight ? .87 : .2);
        if (headlight) beam(cab, x, 1.145, .31, 10, 1.12);
      }
    }
    for (const k of [-.27, .28]) {
      mesh(g, new RoundedBoxGeometry(1.39, .16, 1.9, 2, .057), m.silver, 0, 3.015, k * length);
      for (const side of [-1, 1]) for (let i = 0; i < 12; i++) {
        box(g, m.rubber, side * .438, 3.1, k * length + (i - 5.5) * .124, .39, .018, .046);
      }
    }
    if (moving) {
      for (const x of [-.65, .65]) for (let i = 0; i < 4; i++) {
        box(g, m.rust, x, 3.024 + i * .045, -1, .16, .025, .18);
      }
      for (const side of [-1, 1]) {
        box(g, m.silver, side * .23, 3.32, -1, .062, .063, .97).rotation.x = side * .60;
        box(g, m.silver, side * .23, 3.72, -1, .062, .063, .78).rotation.x = side * -.65;
      }
      box(g, m.black, 0, 3.96, -.68, 1.32, .062, .117);
    }
    batchCubes(g);
    return g;
  }

  function ramp() {
    const g = new T.Group();
    const length = rules.rampLength, height = rules.roof;
    const shape = new T.Shape();
    shape.moveTo(length / 2, 0);
    shape.lineTo(-length / 2, 0);
    shape.lineTo(-length / 2, height);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: 2.34, bevelEnabled: false });
    geo.translate(0, 0, -1.17);
    mesh(g, geo, m.navy, 0, 0, 0).rotation.y = -Math.PI / 2;
    const angle = Math.atan2(height, length), span = Math.hypot(length, height);
    box(g, m.siding, 0, height / 2, 0, 2.39, .08, span, true).rotation.x = angle;
    for (const x of [-1.08, 1.08]) {
      box(g, m.yellow, x, height / 2 + .06, 0, .12, .05, span).rotation.x = angle;
    }
    for (let i = 1; i < 6; i++) {
      const t = i / 7;
      box(g, m.black, 0, t * height + .055, (.5 - t) * length, 1.9, .028, .092).rotation.x = angle;
    }
    return g;
  }

  const barrier = new T.Group(), low = rules.barrierTop;
  box(barrier, m.orange, 0, low / 2, 0, 2.18, low, .43, true);
  for (const x of [-.82, .82]) box(barrier, m.black, x, .07, 0, .35, .14, .84, true);
  for (const x of [-.72, 0, .72]) {
    box(barrier, m.cream, x, low * .58, .226, .27, low * .64, .024).rotation.z = -.38;
  }
  for (const x of [-.74, .74]) box(barrier, m.amber, x, low - .045, .233, .13, .14, .026);

  const gantry = new T.Group();
  for (const x of [-1.3, 1.3]) box(gantry, m.steel, x, 1.01, 0, .12, 2.03, .22, true);
  box(gantry, m.orange, 0, rules.gantryBottom + .42, 0, 2.64, .84, .31, true);
  const warning = new T.Mesh(new T.PlaneGeometry(2.3, .59), warnSign);
  warning.position.set(0, rules.gantryBottom + .42, .171);
  gantry.add(warning);
  for (const x of [-1.16, 1.16]) {
    box(gantry, m.red, x, rules.gantryBottom + .32, .185, .108, .12, .04);
    glow(gantry, x, rules.gantryBottom + .32, .21, .49);
  }

  const coin = new T.Group();
  mesh(coin, new T.CylinderGeometry(.25, .25, .085, 24), m.coin, 0, 0, 0).rotation.x = Math.PI / 2;
  for (const z of [-.048, .048]) {
    mesh(coin, new T.TorusGeometry(.186, .021, 6, 24), m.coin, 0, 0, z);
    box(coin, m.coin, 0, 0, z, .083, .22, .027);
  }
  function power(type) {
    const g = new T.Group(), color = type === 'shield' ? m.aqua : m.violet;
    mesh(g, new T.IcosahedronGeometry(.42, 0), color, 0, 0, 0);
    for (const tilt of [-.47, .47]) {
      const ring = mesh(g, new T.TorusGeometry(.58, .025, 8, 24), color, 0, 0, 0);
      ring.rotation.x = tilt;
      ring.rotation.y = .7;
    }
    return g;
  }
  return {
    prototypes: { train: train(false), moving: train(true), ramp: ramp(), barrier, gantry, coin, magnet: power('magnet'), shield: power('shield') },
    glow, beam,
  };
}

function cut(rings) {
  const positions = [], uv = [], index = [], steps = 20;
  for (let r = 0; r < rings.length; r++) {
    const [y, width, depth, center = 0] = rings[r];
    for (let j = 0; j <= steps; j++) {
      const angle = j / steps * Math.PI * 2;
      positions.push(Math.cos(angle) * width, y, Math.sin(angle) * depth + center);
      uv.push(j / steps, r / (rings.length - 1));
      if (r && j) {
        const b = r * (steps + 1) + j, a = b - steps - 1;
        index.push(a - 1, b - 1, b, a - 1, b, a);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  for (let r = 0; r < rings.length; r++) {
    const a = r * (steps + 1), b = a + steps;
    const mid = new T.Vector3(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
    normal.setXYZ(a, mid.x, mid.y, mid.z);
    normal.setXYZ(b, mid.x, mid.y, mid.z);
  }
  return geometry;
}

export function buildRunner(m) {
  const root = new T.Group(), body = groupAt(root, 0, .972, 0);
  const textile = color => {
    const cloth = m.fabric.clone();
    cloth.color.setHex(color);
    return cloth;
  };
  const jacket = textile(0x394640), stitching = textile(0x485e55), cuff = textile(0x232a2a);
  const jeans = textile(0x282e35), cargo = textile(0x38444a), pack = textile(0x283332), straps = textile(0x3f4945);
  const skin = new T.MeshStandardMaterial({ color: 0xb87c57, roughness: .62 });
  const hair = new T.MeshStandardMaterial({ color: 0x261d19, roughness: .9 });
  const sole = new T.MeshStandardMaterial({ color: 0x806d55, roughness: .91 });
  const ball = new T.SphereGeometry(1, 24, 16);
  const form = (parent, mat, x, y, z, sx, sy, sz) => {
    const obj = mesh(parent, ball, mat, x, y, z);
    obj.scale.set(sx, sy, sz);
    return obj;
  };
  const shape = (parent, mat, rings) => mesh(parent, cut(rings), mat, 0, 0, 0);
  const tailored = (parent, mat, x, y, z, w, h, d, radius) =>
    mesh(parent, new RoundedBoxGeometry(w, h, d, 3, radius), mat, x, y, z);
  shape(body, jacket, [
    [.035, .11, .083], [.062, .168, .119], [.135, .175, .126], [.216, .155, .119],
    [.32, .171, .134], [.418, .202, .145, -.01], [.493, .229, .126], [.532, .179, .103],
    [.576, .08, .079, -.011], [.584, .039, .04],
  ]);
  shape(body, jeans, [[-.105, .10, .082], [-.066, .163, .116], [.011, .171, .125], [.146, .15, .122], [.153, .09, .077]]);
  form(body, cuff, 0, .574, .077, .145, .09, .11);
  form(body, jacket, 0, .584, .142, .102, .067, .079);
  form(body, skin, 0, .623, -.027, .060, .090, .060);
  const head = groupAt(body, 0, .651, -.034);
  head.scale.setScalar(1.09);
  shape(head, skin, [
    [0, .036, .041, -.024], [.03, .061, .061, -.017], [.077, .077, .076, -.009], [.126, .086, .084],
    [.165, .082, .087], [.197, .061, .064, .003], [.211, .02, .023, .004], [.215, 0, 0],
  ]);
  shape(head, hair, [
    [.098, .074, .058, .031], [.126, .086, .062, .027], [.16, .086, .084, .005],
    [.197, .069, .072, .003], [.218, .038, .045, .001], [.223, 0, 0],
  ]);
  form(head, skin, 0, .097, -.085, .021, .033, .023);
  for (const x of [-.083, .083]) form(head, skin, x, .105, .002, .017, .029, .015);
  tailored(body, pack, 0, .332, .191, .326, .398, .178, .084);
  tailored(body, straps, 0, .266, .273, .278, .194, .069, .034);
  tailored(body, cuff, 0, .296, .311, .236, .013, .011, .004);
  box(body, m.silver, .079, .287, .318, .012, .025, .007);
  box(body, m.orange, -.091, .344, .305, .052, .025, .008);
  for (const x of [-.143, .143]) {
    tailored(body, straps, x, .472, .112, .039, .213, .16, .019).rotation.x = -.36;
    tailored(body, straps, x, .335, -.122, .035, .333, .026, .012).rotation.z = x * .82;
    tailored(body, cuff, x, .277, -.139, .039, .042, .027, .009);
  }
  const limbs = [-1, 1].map(side => {
    const arm = groupAt(body, side * .206, .469, -.002);
    arm.rotation.z = side * .15;
    shape(arm, jacket, [[-.315,.037,.044],[-.28,.049,.057],[-.193,.058,.064],[-.091,.069,.069],[-.014,.083,.079],[.04,.065,.062],[.062,.027,.032]]);
    const elbow = groupAt(arm, 0, -.281, 0);
    shape(elbow, jacket, [[-.254,.032,.035],[-.21,.039,.043],[-.132,.048,.051],[-.066,.053,.054],[0,.046,.048],[.044,.028,.028]]);
    form(elbow, cuff, 0, -.239, 0, .037, .032, .042);
    form(elbow, skin, 0, -.285, 0, .036, .047, .039);
    form(elbow, skin, side * -.025, -.274, -.023, .019, .029, .021);
    const leg = groupAt(body, side * .096, .015, 0);
    shape(leg, jeans, [[-.468,.043,.054],[-.421,.055,.062],[-.308,.067,.078],[-.196,.084,.092],[-.073,.099,.102],[.024,.093,.092],[.074,.049,.051]]);
    tailored(leg, cargo, side * .078, -.166, .031, .044, .139, .109, .019).rotation.z = side * -.073;
    box(leg, cuff, side * .102, -.105, .032, .015, .018, .071);
    const knee = groupAt(leg, 0, -.424, .014);
    shape(knee, jeans, [[-.436,.043,.04],[-.396,.044,.043],[-.309,.046,.055],[-.222,.066,.072,.011],[-.136,.069,.071,.008],[-.048,.058,.059],[.055,.048,.045]]);
    form(knee, cuff, 0, -.422, 0, .046, .034, .047);
    tailored(knee, sole, 0, -.497, -.068, .125, .032, .254, .016);
    tailored(knee, cuff, 0, -.465, -.068, .12, .054, .245, .026);
    form(knee, stitching, 0, -.448, -.063, .057, .045, .095);
    for (let i = 0; i < 4; i++) box(knee, straps, 0, -.413 - i * .004, -.054 - i * .016, .061, .006, .008);
    return { arm, elbow, leg, knee };
  });
  const aura = new T.Mesh(new T.SphereGeometry(1.18, 20, 12), new T.MeshBasicMaterial({
    color: 0x5be9c7, wireframe: true, transparent: true, opacity: .17, depthWrite: false,
  }));
  aura.position.y = .89;
  root.add(aura);
  aura.visible = false;

  function pose(state, time) {
    const { x, y, lean, sliding, airborne, playing, shield } = state;
    root.position.set(x, y, 0);
    root.rotation.z = lean * -.21;
    const stride = time * (playing ? 11.5 + state.speed * .11 : 2);
    const motion = playing ? 1 : .07;
    body.position.y = sliding ? .41 : .95 + Math.cos(stride * 2) * .043 * motion;
    body.rotation.x = sliding ? -.91 : airborne ? -.06 : playing ? -.23 : -.058;
    body.rotation.y = Math.sin(stride) * .13 * motion;
    aura.visible = shield;
    aura.rotation.y = time;
    for (let i = 0; i < limbs.length; i++) {
      const { arm, elbow, leg, knee } = limbs[i];
      const wave = Math.sin(stride + i * Math.PI);
      arm.rotation.x = sliding ? -.75 : airborne ? -.48 + i * .4 : wave * .91 * motion;
      elbow.rotation.x = sliding ? -.5 : -.41 - (.48 + Math.max(0, -wave) * .67) * motion;
      leg.rotation.x = sliding ? -.96 + i * .19 : airborne ? -.82 + i * 1.03 : -wave * .98 * motion;
      knee.rotation.x = sliding ? 1.22 : airborne ? .86 + i * .34 : (.16 + Math.max(0, -wave) * 1.55) * motion;
    }
  }
  return { root, pose };
}
