import * as T from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { materials, rng, texture } from './surfaces.js';
import { box, buildModels, buildRunner, sign } from './models.js';
import { rain, trackside } from './landscapes.js';
import { RULES } from './runner.js';
import { segmentLength, zoneBlend, zoneIndex, zoneLength, zones } from './zones.js';

const segmentCount = 12;
const matrix = new T.Matrix4();
const daylight = zones[0];
const blend = T.MathUtils.lerp;
const colors = zones.map(zone => ({
  fog: new T.Color(zone.fog), skyTint: new T.Color(zone.skyTint), sunlight: new T.Color(zone.sunlight),
  skyLight: new T.Color(zone.skyLight), groundLight: new T.Color(zone.groundLight), lamp: new T.Color(zone.lamp),
  sun: new T.Vector3(...zone.sun).normalize(),
}));

function instances(group, material, transforms, shadow = false) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), material, transforms.length);
  transforms.forEach(([x, y, z, w, h, d], i) => {
    matrix.makeScale(w, h, d).setPosition(x, y, z);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function atmosphere(renderer, scene) {
  const dome = new Sky();
  dome.frustumCulled = false;
  dome.scale.setScalar(360);
  dome.renderOrder = -1;
  const uniforms = dome.material.uniforms;
  const settings = { turbidity: 2.7, rayleigh: 1.62, mieCoefficient: .0032, mieDirectionalG: .79,
    cloudScale: .00036, cloudCoverage: .68, cloudDensity: 1, cloudElevation: .57, time: 47 };
  for (const [name, value] of Object.entries(settings)) uniforms[name].value = value;
  uniforms.sunPosition.value.copy(colors[0].sun);
  uniforms.routeSkyTint = { value: new T.Color(0xffffff) };
  uniforms.routeNight = { value: 0 };
  dome.material.fragmentShader = dome.material.fragmentShader
    .replace('varying vec3 vSunDirection;', 'varying vec3 vSunDirection; uniform vec3 routeSkyTint; uniform float routeNight;')
    .replace('L0 += ( vSunE * 19000.0 * Fex ) * sundisk;', 'L0 += vec3(87.0, 43.0, 16.0) * sundisk;')
    .replace('smoothstep( 0.0, 0.1 + 0.2 * cloudElevation, direction.y )', 'smoothstep( .004, .10, direction.y )')
    .replace('texColor = mix( texColor, cloudColor, cloudMask * cloudDensity );',
    `
      float litEdge = clamp((fbm(cloudUV * 1000.0 + vec2(.10, .07)) - cloudNoise + .27) * 2.2, 0.0, 1.0);
      vec3 silver = mix(vec3(.034,.043,.067), vec3(.45,.23,.13), sunInfluence);
      vec3 underside = mix(vec3(.029,.046,.078), texColor * vec3(.32,.34,.41), .49);
      cloudColor = mix(underside, texColor * .73 + silver * .58, litEdge * .78);
      texColor = mix(texColor, cloudColor, clamp(cloudMask * cloudDensity, 0.0, .97));
    `,
    )
    .replace('gl_FragColor = vec4( texColor, 1.0 );', `
      vec3 day = texColor / (1.0 + .34 * max(max(texColor.r, texColor.g), texColor.b));
      vec3 night = mix(vec3(.079, .083, .134), vec3(.009, .018, .047), smoothstep(.015, .69, direction.y));
      night += vec3(.035,.049,.093) * pow(max(dot(direction, vSunDirection), 0.0), 9.0);
      gl_FragColor = vec4(mix(day * routeSkyTint, night, routeNight), 1.0);
    `);

  const probe = new T.Scene();
  probe.add(dome);
  const groundGeometry = new T.PlaneGeometry(200, 200);
  const groundMaterial = new T.MeshBasicMaterial({ color: 0x373a43 });
  const floor = new T.Mesh(groundGeometry, groundMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.1;
  probe.add(floor);
  const emitterGeometry = new T.PlaneGeometry();
  const emitterMaterial = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(10, 4.2, 1.28), side: T.DoubleSide,
  });
  for (const x of [-7.2, 7.2]) for (const z of [-11, 1, 13]) {
    const lamp = new T.Mesh(emitterGeometry, emitterMaterial);
    lamp.scale.set(.68, .26, 1);
    lamp.rotation.x = Math.PI / 2 + .15 * Math.sign(x);
    lamp.position.set(x, 4.33, z);
    probe.add(lamp);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(probe, .016, .1, 400, { size: 256 }).texture;
  pmrem.dispose();
  for (const resource of [groundGeometry, groundMaterial, emitterGeometry, emitterMaterial]) resource.dispose();
  scene.add(dome);
  return uniforms;
}

function buildInfrastructure(scene, m, glow, beam) {
  const mark = sign('M  /  TRIAGE EST', { background: '#143137', color: '#e4d9be' });
  const caution = sign('ZONE FERROVIAIRE', { background: '#352925', border: '#80593b', color: '#e4c89c' });
  const sections = [];
  const wet = new T.MeshPhysicalMaterial({
    color: 0x21201c, roughness: .09, metalness: .32, clearcoat: 1,
    clearcoatRoughness: .08, envMapIntensity: 1.55, transparent: true, opacity: .81, depthWrite: false,
  });
  const puddleGeometry = [];
  for (let i = 0; i < 5; i++) {
    const random = rng(6517 + i * 43);
    const outline = new T.Shape();
    for (let j = 0; j < 20; j++) {
      const angle = j / 20 * Math.PI * 2;
      const radius = .83 + Math.sin(angle * 3 + i) * .13 + random() * .25;
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
      if (!j) outline.moveTo(x, y);
      else outline.lineTo(x, y);
    }
    outline.closePath();
    puddleGeometry.push(new T.ShapeGeometry(outline).rotateX(-Math.PI / 2));
  }
  for (let i = 0; i < segmentCount; i++) {
    const g = new T.Group();
    const yard = new T.Group();
    g.add(yard);
    const c = segmentLength;
    const random = rng(456 + i * 53);
    box(g, m.gravel, 0, -.285, 0, 18.5, .23, c);
    const rail = [], railSides = [], sleepers = [], hardware = [], structure = [], covers = [], rust = [], bolts = [], insulators = [];
    for (const x of [-6.35, -5.18, -1.73, 1.73, 5.18, 6.26]) {
      const puddle = new T.Mesh(puddleGeometry[Math.floor(random() * 5)], wet);
      puddle.position.set(x + (random() - .5) * .54, -.165, (random() - .5) * 24);
      puddle.rotation.y = (random() - .5) * .37;
      puddle.scale.set(.31 + random() * .46, 1, .52 + random() * 1.4);
      g.add(puddle);
    }
    for (const lane of [-RULES.laneWidth, 0, RULES.laneWidth]) {
      for (const side of [-.89, .89]) {
        rail.push([lane + side, .014, 0, .14, .045, c]);
        railSides.push([lane + side, -.048, 0, .081, .105, c]);
        railSides.push([lane + side, -.094, 0, .187, .032, c]);
      }
      for (let j = 0; j < 34; j++) {
        const z = ((j + .5) / 34 - .5) * c;
        sleepers.push([lane, -.131, z, 2.35, .12, .31]);
        for (const side of [-.89, .89]) {
          hardware.push([lane + side, -.08, z, .269, .073, .21]);
          rust.push([lane + side - .102, -.043, z, .053, .049, .10], [lane + side + .102, -.043, z, .053, .049, .10]);
          bolts.push([lane + side - .106, -.014, z, .049, .023, .05], [lane + side + .106, -.014, z, .049, .023, .05]);
        }
      }
      for (const x of [lane - .55, lane + .55]) {
        structure.push([x, 6.58, 0, .022, .025, c]);
        structure.push([x, 6.84, 0, .026, .024, c]);
      }
      for (const z of [-c / 4, c / 4]) structure.push([lane, 6.71, z, .019, .24, .02]);
    }
    for (const side of [-1, 1]) {
      const x = side * 8.75;
      box(yard, m.wall, x, 1.55, 0, .54, 3.45, c, true);
      covers.push([x, 3.35, 0, .77, .17, c]);
      covers.push([x - side * .88, -.063, 0, 1.1, .22, c]);
      structure.push([x - side * .39, 2.71, 0, .073, .087, c]);
      structure.push([x - side * .36, 2.54, 0, .04, .04, c]);
      for (const z of [-10.5, -3.5, 3.5, 10.5]) {
        covers.push([x - side * .21, 1.6, z, .29, 3.45, .45]);
      }
      if (i % 3 !== 2) {
        box(yard, m.navy, side * 8.2, .46, 8.8, .61, 1.03, .76, true);
        box(yard, m.rust, side * 7.88, .48, 8.8, .044, .88, .59);
        box(yard, m.silver, side * 7.85, .54, 8.64, .023, .055, .12);
        box(yard, m.yellow, side * 7.85, .705, 8.82, .021, .115, .15);
      }
      structure.push([side * 7.6, 3.33, 4.2, .22, 6.91, .23]);
      covers.push([side * 7.6, .06, 4.2, .72, .36, .72]);
      insulators.push([side * 7.6, 6.74, 4.2, .38, .3, .38]);
      structure.push([side * 7.85, 2.18, -8.9, .085, 4.47, .085]);
      structure.push([side * 7.51, 4.44, -8.9, .77, .092, .09]);
      box(yard, m.black, side * 7.17, 4.41, -8.9, .39, .145, .264);
      box(yard, m.amber, side * 7.18, 4.33, -8.9, .32, .065, .21);
      glow(yard, side * 7.18, 4.31, -8.84, 1.45);
      beam(yard, side * 7.18, 4.29, -8.9, 4.3, 2.86, true);
      const board = new T.Mesh(new T.PlaneGeometry(i % 2 ? 2.5 : 2.9, .65), i % 2 ? caution : mark);
      board.position.set(x - side * .29, 2.08, 2.1);
      board.rotation.y = -side * Math.PI / 2;
      yard.add(board);
    }
    structure.push([0, 6.93, 4.2, 15.38, .18, .2], [0, 7.46, 4.2, 15.38, .12, .16]);
    for (let j = -7; j <= 7; j++) {
      structure.push([j, 7.17, 4.2, .081, .51, .11]);
      box(yard, m.cable, j, 7.19, 4.19, .064, .72, .069, true).rotation.z = (j % 2 ? 1 : -1) * .78;
    }
    for (const x of [-5, -2.5, 0, 2.5, 5]) {
      insulators.push([x, 6.79, 4.2, .16, .26, .22]);
      for (let j = 0; j < 3; j++) insulators.push([x, 6.72 + j * .067, 4.2, .27, .032, .27]);
    }
    instances(g, m.steel, rail);
    instances(g, m.rust, railSides);
    instances(g, m.sleeper, sleepers);
    instances(g, m.black, hardware);
    instances(yard, m.cable, structure, true);
    instances(yard, m.wall, covers);
    instances(yard, m.rust, insulators);
    instances(g, m.rust, rust);
    instances(g, m.silver, bolts);
    sections.push({ g, yard, decorations: new Map(), active: yard });
    scene.add(g);
  }
  return sections;
}

function skyline(scene, m) {
  const random = rng(1043);
  const windows = ['#615e59', '#3d4b53', '#56504a', '#414950', '#4a4545', '#657078'].map((color, i) => {
    const tiles = rng(8753 + i * 97);
    const columns = 6 + i * 2, floors = 14 + i * 2, steelTower = i === 1 || i === 3 || i === 5;
    const panes = Array.from({ length: columns * floors }, () => [tiles(), tiles(), tiles()]);
    const create = channel => texture(512, 1024, (ctx, w, h) => {
      ctx.fillStyle = channel === 'base' ? color : channel === 'rough' ? '#d4d4d4' : '#000';
      ctx.fillRect(0, 0, w, h);
      const floorH = h / floors, frame = w / columns;
      for (let row = 0; row < floors; row++) {
        if (channel === 'base') {
          ctx.fillStyle = steelTower ? '#282a2b' : '#a5a39735';
          ctx.fillRect(0, row * floorH + floorH * .05, w, steelTower ? 3 : 2);
        }
        for (let col = 0; col < columns; col++) {
          const [occupied, tint, blind] = panes[row * columns + col];
          const lit = occupied > .79;
          const x = (col + (steelTower ? .035 : .183)) * frame, y = (row + .16) * floorH;
          const ww = frame * (steelTower ? .924 : .62), hh = floorH * (steelTower ? .79 : .60);
          if (channel === 'base') {
            ctx.fillStyle = steelTower ? '#839ba4' : '#4c4946';
            ctx.fillRect(x - 1, y - 1, ww + 2, hh + 2);
            const shade = ctx.createLinearGradient(x, y, x, y + hh);
            shade.addColorStop(0, lit ? '#8b6946' : tint > .51 ? '#22303a' : '#23292c');
            shade.addColorStop(1, lit ? '#413a37' : '#35444b');
            ctx.fillStyle = shade;
          } else if (channel === 'rough') ctx.fillStyle = tint > .5 ? '#252525' : '#424242';
          else ctx.fillStyle = lit ? (tint > .4 ? '#f7b972' : '#d7dfcf') : '#000';
          ctx.fillRect(x, y, ww, hh);
          if (channel !== 'rough') {
            ctx.fillStyle = channel === 'base' ? '#83848185' : '#312d2a';
            ctx.fillRect(x + ww * .46, y, 1.5, hh);
            if (blind > .68) ctx.fillRect(x, y, ww, hh * .29);
          }
        }
      }
    }, channel !== 'rough');
    return new T.MeshStandardMaterial({
      map: create('base'), emissiveMap: create('light'), roughnessMap: create('rough'), roughness: 1,
      emissive: 0xe4c19a, emissiveIntensity: .69, metalness: steelTower ? .76 : .28,
    });
  });
  const buildings = [];
  for (const side of [-1, 1]) for (let i = 0; i < 30; i++) {
    const x = side * (13 + random() * 47);
    const z = -18 - i * 7 - random() * 8;
    const h = 5 + random() ** 1.4 * 31;
    const w = 3.8 + random() * 9;
    const d = 4 + random() * 7;
    const building = new T.Group();
    buildings.push({ building, x, z });
    const facade = windows[i % windows.length];
    const angle = (random() - .5) * .31;
    const mass = new T.Group();
    mass.position.x = x;
    mass.rotation.y = angle;
    building.add(mass);
    box(mass, facade, 0, h / 2 - .4, 0, w, h, d);
    box(mass, m.black, 0, h - .35, 0, w + .22, .26, d + .23);
    if (i % 3 === 0) {
      box(mass, facade, w * -.09, h + 1.85, -.32, w * .72, 4.5, d * .73);
      box(mass, m.navy, w * -.09, h + 4.08, -.32, w * .75, .22, d * .77);
    } else if (i % 3 === 1) {
      box(mass, facade, w * .29, h * .24, d * .52, w * .62, h * .52, d * .56);
      box(mass, m.silver, w * .29, h * .50, d * .52, w * .64, .12, d * .57);
    }
    if (i % 4 === 0) {
      const roof = i % 3 === 0 ? h + 4.14 : h - .19;
      box(mass, m.black, .25, roof + .52, .31, w * .32, 1.12, d * .4);
      box(mass, m.cable, .25, roof + 1.7, .3, .10, 3.1, .1);
      box(mass, m.red, .25, roof + 3.28, .3, .21, .16, .21);
    }
    scene.add(building);
  }
  return buildings;
}

export function createScene(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(daylight.fog, daylight.density);
  const camera = new T.PerspectiveCamera(52, 1, .1, 300);
  const sky = atmosphere(renderer, scene);
  const ambient = new T.HemisphereLight();
  scene.add(ambient);
  const sun = new T.DirectionalLight();
  sun.target.position.set(0, 0, -11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -11, near: 6, far: 84 });
  sun.shadow.normalBias = .018;
  sun.shadow.bias = -.00013;
  scene.add(sun, sun.target);

  const m = materials();
  const { prototypes, glow, beam } = buildModels(m, RULES);
  const sections = buildInfrastructure(scene, m, glow, beam);
  const decorate = trackside(m, glow);
  const updateRain = rain(scene);
  const city = skyline(scene, m);
  const runner = buildRunner(m);
  scene.add(runner.root);
  const objects = new Map();
  const pools = new Map();
  const live = new Set();
  const focus = new T.Vector3();
  const lamps = [-1, 1].map(side => {
    const light = new T.SpotLight(0xffb563, 125, 16, .85, .79, 1.75);
    scene.add(light, light.target);
    return { side, light };
  });
  const lampX = [7.18, 4.15, 8.5, 5.35], lampY = [4.31, 6.57, 4.5, 4.48];
  const chunksPerZone = zoneLength / segmentLength;
  let high, composer, cameraX = 0, cameraY = 0, gait = 0, previousLight = {};

  function lightRoute(distance, time) {
    const { from, to, mix } = zoneBlend(distance);
    const a = zones[from], b = zones[to], c = colors[from], d = colors[to];
    if (from !== previousLight.from || to !== previousLight.to || mix !== previousLight.mix) {
      previousLight = { from, to, mix };
      scene.fog.color.copy(c.fog).lerp(d.fog, mix);
      scene.fog.density = blend(a.density, b.density, mix);
      scene.environmentIntensity = blend(a.reflections, b.reflections, mix);
      sky.routeSkyTint.value.copy(c.skyTint).lerp(d.skyTint, mix);
      sky.routeNight.value = blend(a.night, b.night, mix);
      sky.cloudCoverage.value = blend(a.clouds, b.clouds, mix);
      sky.sunPosition.value.copy(c.sun).lerp(d.sun, mix).normalize();
      ambient.color.copy(c.skyLight).lerp(d.skyLight, mix);
      ambient.groundColor.copy(c.groundLight).lerp(d.groundLight, mix);
      ambient.intensity = blend(a.ambient, b.ambient, mix);
      sun.color.copy(c.sunlight).lerp(d.sunlight, mix);
      sun.intensity = blend(a.sunlightPower, b.sunlightPower, mix);
      sun.position.copy(sun.target.position).addScaledVector(sky.sunPosition.value, 51);
      for (const { light } of lamps) {
        light.color.copy(c.lamp).lerp(d.lamp, mix);
        light.intensity = blend(a.lampPower, b.lampPower, mix);
      }
    }
    const lampZ = (distance + 21.1) % segmentLength - 16;
    for (const { side, light } of lamps) {
      const x = blend(lampX[from], lampX[to], mix);
      light.position.set(side * x, blend(lampY[from], lampY[to], mix), lampZ);
      light.target.position.set(side * (x - 2.1), -.1, lampZ - 1.6);
    }
    for (const { building, x, z } of city) {
      building.position.x = x * (blend(a.panorama, b.panorama, mix) - 1);
      building.position.z = (z + 228 + distance * .57) % 246 - 228;
    }
    updateRain(time, distance, blend(Number(from === 3), Number(to === 3), mix));
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, high ? 1.3 : 1);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(clientWidth, clientHeight, false);
    if (high && composer) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(clientWidth, clientHeight);
    }
    camera.aspect = clientWidth / clientHeight;
    camera.fov = camera.aspect < .75 ? 62 : 48;
    camera.updateProjectionMatrix();
  }

  function quality(on) {
    high = on;
    renderer.shadowMap.enabled = on;
    if (high && !composer) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new T.Vector2(1, 1), .44, .42, .85));
      composer.addPass(new OutputPass());
    }
    resize();
  }

  function render(state, time, dt, menu) {
    const start = Math.floor((state.distance - 24) / segmentLength);
    for (let i = 0; i < sections.length; i++) {
      const chunk = start + i;
      const section = sections[(chunk % sections.length + sections.length) % sections.length];
      const center = (chunk + .5) * segmentLength;
      const zone = zoneIndex(center);
      const within = chunk % chunksPerZone;
      const variant = zone === 1 && (within === 0 || within === chunksPerZone - 1) ? within : -1;
      const key = `${zone}:${variant}`;
      let decoration = zone === 0 ? section.yard : section.decorations.get(key);
      if (!decoration) {
        decoration = decorate(zone, within);
        section.decorations.set(key, decoration);
        section.g.add(decoration);
      }
      if (section.active !== decoration) {
        section.active.visible = false;
        section.active = decoration;
        decoration.visible = true;
      }
      section.g.position.z = state.distance - center;
    }
    lightRoute(state.distance, time);
    runner.pose({
      ...state, airborne: state.y > state.floor + .08, playing: state.phase === 'playing',
      sliding: state.slide > 0, shield: state.shield > 0,
    }, time);

    live.clear();
    for (const entity of state.entities) {
      const z = state.distance - entity.at;
      if (entity.hidden || z < -166 || z > 21) continue;
      let item = objects.get(entity);
      if (!item) {
        item = pools.get(entity.kind)?.pop() ?? prototypes[entity.kind].clone();
        objects.set(entity, item);
        scene.add(item);
      }
      live.add(entity);
      const spin = entity.kind === 'coin' || entity.kind === 'shield' || entity.kind === 'magnet';
      item.position.set(entity.x ?? entity.lane * RULES.laneWidth, (entity.y ?? 0) + (spin ? Math.sin(time * 4 + entity.at) * .08 : 0), z);
      if (spin) item.rotation.y = time * (entity.kind === 'coin' ? 6.2 : 2) + entity.at * .17;
    }
    for (const [entity, item] of objects) {
      if (!live.has(entity)) {
        scene.remove(item);
        if (!pools.has(entity.kind)) pools.set(entity.kind, []);
        pools.get(entity.kind).push(item);
        objects.delete(entity);
      }
    }

    const follow = 1 - Math.exp(-dt * 5.8);
    cameraX += (state.x * .26 - cameraX) * follow;
    cameraY += (state.y * .62 - cameraY) * follow;
    const portrait = camera.aspect < .75;
    const menuOffset = menu && !portrait ? -2.18 : 0;
    if (state.phase === 'playing') gait += dt * (17 + state.speed * .36);
    const bob = !menu && state.phase === 'playing' && state.y - state.floor < .08 ? Math.sin(gait) * .034 : 0;
    camera.position.set(cameraX + menuOffset, (portrait ? (menu ? 3.65 : 3.45) : 3.25) + cameraY + bob, portrait ? 8.3 : 7.1);
    focus.set(cameraX + menuOffset * 1.65, (portrait && menu ? .70 : 1.39) + cameraY * .57, -15);
    camera.lookAt(focus);
    if (high) composer.render(dt);
    else renderer.render(scene, camera);
  }

  window.addEventListener('resize', resize);
  return { quality, render };
}
