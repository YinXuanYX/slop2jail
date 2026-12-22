import * as THREE from 'three';
import { mount, type Point } from './geometry';
import { galaxyShader, galaxyBake, screenVertex, skyBake, skyShader, skyVertex, starShader, starVertex, galaxyVertex } from './skyShaders';
import type { Palette } from './tabletopConfig';

/** Pole of the Milky Way, tilted so the band crosses the horizon at a slant. */
const POLE = new THREE.Vector3(0.42, 0.8, 0.43).normalize();
const STAR_COLORS = ['#9dbbff', '#c9d9ff', '#f6f7ff', '#fff1dc', '#ffd6a0', '#ffae78'];

interface Galaxy {
  /** Compass bearing seen from the front of the desk (0 is straight ahead) and height, in degrees. */
  bearing: number;
  elevation: number;
  /** Apparent radius in degrees. */
  size: number;
  tilt: Point;
  map: number;
  power: number;
}

const GALAXIES: Galaxy[] = [
  // In the gap above the tablet when the desk is at rest.
  { bearing: 3, elevation: -34.5, size: 8.5, tilt: [-1.12, 0, 0.32], map: 0, power: 1 },
  // Over the horizon, for whoever orbits down to look.
  { bearing: -4, elevation: 5, size: 13, tilt: [-0.85, 0.3, -0.45], map: 1, power: 1 },
  { bearing: -136, elevation: 3, size: 15, tilt: [-0.5, -0.5, 0.6], map: 0, power: 1 },
  { bearing: 104, elevation: 6, size: 8, tilt: [-1.2, 0.2, -0.7], map: 0, power: 0.85 },
];

function direction(bearing: number, elevation: number) {
  const a = THREE.MathUtils.degToRad(bearing), e = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

/** Repeatable, so the constellations are the same on every visit. */
function randomizer(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function starField(count: number) {
  const random = randomizer(7);
  const directions: number[] = [], colors: number[] = [], looks: number[] = [], shapes: number[] = [];
  const dir = new THREE.Vector3();
  const color = new THREE.Color();
  // kind: 0 star, 1 bright star with lens spikes, 2 distant galaxy
  function add(kind: number, size: number, power: number, angle = 0, ratio = 1) {
    directions.push(...dir.toArray());
    colors.push(color.r, color.g, color.b);
    looks.push(size, power, random() * Math.PI * 2, kind);
    shapes.push(angle, ratio);
  }
  function anywhere() {
    const y = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    dir.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  function tint() {
    color.set(STAR_COLORS[Math.floor(random() ** 1.3 * STAR_COLORS.length)]);
    // Raw canvas values: the star shader writes straight to the screen.
    color.convertLinearToSRGB();
  }
  for (let i = 0; i < count; i++) {
    // Two of three stars settle towards the galactic plane.
    do anywhere(); while (i % 3 && random() > Math.exp(-((dir.dot(POLE) / 0.24) ** 2)));
    tint();
    const magnitude = random() ** 9;
    add(0, 1.5 + magnitude * 3.2, 0.25 + random() ** 2 * 0.65 + magnitude * 0.6);
  }
  for (let i = 0; i < 46; i++) {
    anywhere();
    tint();
    const magnitude = random() ** 2.6;
    add(1, 15 + magnitude * 44, 0.62 + magnitude * 0.38);
  }
  for (let i = 0; i < 130; i++) {
    anywhere();
    color.set(random() < 0.6 ? '#ffc995' : '#a9c4ff').convertLinearToSRGB();
    add(2, 4 + random() ** 3 * 13, 0.24 + random() * 0.32, random() * Math.PI, 0.22 + random() * 0.6);
  }
  for (const { bearing, elevation, size, power } of GALAXIES) {
    // The core of a spiral is a ball, so it stays round however far the disc tilts.
    dir.copy(direction(bearing, elevation));
    color.set('#ffd9ab').convertLinearToSRGB();
    add(2, size * 5, 0.4 * power);
  }

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('direction', new THREE.InstancedBufferAttribute(new Float32Array(directions), 3));
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
  geometry.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(looks), 4));
  geometry.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array(shapes), 2));
  geometry.instanceCount = looks.length / 4;
  return geometry;
}

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

/**
 * Deep space around the desk. The nebulae and the spiral galaxies are far too heavy to
 * shade every frame, so they are painted once into textures, a tile per frame, and fade in.
 * Stars stay geometry so they are pin sharp at any resolution.
 */
export function buildSky(scene: THREE.Scene, p: Palette, reduced: boolean) {
  const root = mount(scene, new THREE.Group());
  root.visible = false;
  const { deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
  const compact = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700 || deviceMemory <= 4;
  const face = compact ? 1024 : 1536;
  const plain = { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter };
  const cube = new THREE.WebGLCubeRenderTarget(face, plain);
  const spirals = [0, 1].map(() => {
    const target = new THREE.WebGLRenderTarget(1024, 1024, {
      depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
    target.texture.anisotropy = 8;
    return target;
  });

  // Shared by every layer, so one write updates them all.
  const fade = { value: 0 };
  const clock = { value: 0 };
  const resolution = { value: new THREE.Vector2(1, 1) };
  const light = { value: Number(p.light) };
  const layer = {
    depthWrite: false,
    transparent: true,
    blending: p.light ? THREE.NormalBlending : THREE.AdditiveBlending,
  };

  const backdrop = mount(root, new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    vertexShader: skyVertex, fragmentShader: skyShader, side: THREE.BackSide, depthWrite: false,
    uniforms: { map: { value: cube.texture }, base: { value: new THREE.Color(p.bg).convertLinearToSRGB() }, fade },
  })));
  // After the solid desk, so hidden sky pixels are never shaded.
  backdrop.renderOrder = 10;
  backdrop.frustumCulled = false;

  for (const { bearing, elevation, size, tilt, map, power } of GALAXIES) {
    const at = direction(bearing, elevation).multiplyScalar(40);
    const galaxy = mount(root, new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      ...layer, vertexShader: galaxyVertex, fragmentShader: galaxyShader, side: THREE.DoubleSide,
      uniforms: { map: { value: spirals[map].texture }, power: { value: power }, fade, light },
    })), ...at.toArray());
    galaxy.lookAt(0, 0, 0);
    galaxy.rotateZ(tilt[2]);
    galaxy.rotateX(tilt[0]);
    galaxy.rotateY(tilt[1]);
    galaxy.scale.setScalar(40 * Math.tan(THREE.MathUtils.degToRad(size)));
    galaxy.renderOrder = -2;
  }

  const stars = mount(root, new THREE.Mesh(starField(compact ? 7000 : 13000), new THREE.ShaderMaterial({
    ...layer, vertexShader: starVertex, fragmentShader: starShader,
    uniforms: { resolution, clock, fade, light },
  })));
  stars.renderOrder = -1;
  stars.frustumCulled = false;

  let disposed = false;

  async function paint(renderer: THREE.WebGLRenderer) {
    const camera = new THREE.Camera();
    const canvas = new THREE.Scene();
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const nebula = new THREE.ShaderMaterial({
      vertexShader: screenVertex, fragmentShader: skyBake, depthTest: false, depthWrite: false,
      uniforms: {
        face: { value: 0 }, extra: { value: 0 }, light, pole: { value: POLE },
        paper: { value: new THREE.Color(p.bg).convertLinearToSRGB() },
        haze: { value: new THREE.Color(p.secondary) },
      },
    });
    const spiral = new THREE.ShaderMaterial({
      vertexShader: screenVertex, fragmentShader: galaxyBake, depthTest: false, depthWrite: false,
      uniforms: { extra: { value: 0 }, seed: { value: 0 }, arms: { value: 2 }, twist: { value: 5 } },
    });
    const sheet = mount(canvas, new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(triangle, nebula));
    sheet.frustumCulled = false;

    function draw(target: THREE.WebGLRenderTarget, side = 0) {
      renderer.setRenderTarget(target, side);
      renderer.render(canvas, camera);
      renderer.setRenderTarget(null);
    }
    /**
     * Lets the driver build a shader without blocking the desk. Polled here because three's
     * compileAsync throws from its own timer if the renderer is disposed while it waits.
     */
    async function compile(target: THREE.WebGLRenderTarget, material: THREE.ShaderMaterial) {
      sheet.material = material;
      renderer.setRenderTarget(target);
      renderer.compile(canvas, camera);
      renderer.setRenderTarget(null);
      const programs = renderer.info.programs as unknown as { isReady(): boolean }[];
      do await nextFrame(); while (!disposed && programs.some(program => !program.isReady()));
    }

    try {
      await compile(cube, nebula);
      if (disposed) return;
      await compile(spirals[0], spiral);
      if (disposed) return;
      for (const [i, target] of spirals.entries()) {
        const { seed, arms, twist } = spiral.uniforms;
        seed.value = 3 + i * 11;
        arms.value = 2 + i;
        twist.value = 5.2 + i * 1.6;
        draw(target);
        await nextFrame();
        if (disposed) return;
      }
      sheet.material = nebula;
      cube.scissorTest = true;
      const half = face / 2;
      for (let tile = 0; tile < 24; tile++) {
        await nextFrame();
        if (disposed) return;
        const side = Math.floor(tile / 4);
        nebula.uniforms.face.value = side;
        cube.scissor.set(tile % 2 * half, (tile >> 1) % 2 * half, half, half);
        draw(cube, side);
      }
      root.visible = true;
      if (reduced) fade.value = 1;
    } finally {
      triangle.dispose();
      nebula.dispose();
      spiral.dispose();
    }
  }

  return {
    paint,
    resize(width: number, height: number) { resolution.value.set(width, height); },
    update(camera: THREE.Camera, time: number, dt: number) {
      if (!root.visible) return;
      // Infinitely far away: orbiting and zooming never bring it closer.
      root.position.copy(camera.position);
      root.rotation.y = Math.sin(time * 0.021) * 0.09;
      clock.value = time;
      fade.value = Math.min(1, fade.value + dt / 1.1);
    },
    dispose() {
      disposed = true;
      cube.dispose();
      spirals.forEach(target => target.dispose());
    },
  };
}
