import * as THREE from 'three';
import { disposeTree } from '../tabletop/geometry';
import { buildArtifacts } from '../tabletop/tabletopProps';
import { reflections } from '../tabletop/studio';
import { studioColors, type StudioStats, type Target } from '../tabletop/tabletopConfig';

interface Framing {
  /** Height the camera looks at, and the radius it must keep in frame. */
  y: number;
  radius: number;
  /** Half width, for props wider than they are tall. */
  width: number;
  yaw: number;
  pitch: number;
}

const DEFAULT_FRAMING: Framing = { y: 0.6, radius: 1.45, width: 1.45, yaw: 0.35, pitch: 0.62 };

const FRAMING: Partial<Record<Target, Partial<Framing>>> = {
  '/dashboard': { radius: 1.45, width: 2.35, y: 0.5, yaw: 0.12, pitch: 0.85 },
  '/people': { radius: 1.32, y: 0.45, pitch: 0.95, yaw: 0.2 },
  '/random': { radius: 1.3, width: 1.3, y: 0.92, pitch: 0.5 },
  '/leaderboard': { radius: 1.6, width: 1.7, y: 1.1, pitch: 0.38, yaw: 0.3 },
  '/versus': { radius: 1.2, width: 1.6, y: 0.65, pitch: 0.5, yaw: 0.12 },
  '/tiers': { radius: 1.4, y: 0.75, pitch: 0.5 },
  '/achievements': { radius: 1.4, y: 0.62, pitch: 0.72 },
  '/settings': { radius: 1.35, y: 0.3, pitch: 0.78 },
  '/admin': { radius: 1.05, y: 0.62, pitch: 0.42, yaw: 0.25 },
  lamp: { radius: 2.75, y: 1.35, pitch: 0.3, yaw: -0.15 },
};

export type DeskObjectScene = ReturnType<typeof createDeskObject>;

/**
 * Renders one prop from the 3D desk on a transparent canvas, reusing the desk's own
 * builders so the object on a page is the object you clicked. The loop only runs
 * while something is moving and the canvas is on screen.
 */
export function createDeskObject(host: HTMLElement, id: Target, reduced: boolean) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!context) throw new Error('WebGL 2 unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  const colors = studioColors();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const environment = reflections(renderer, colors);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.85;

  const props = buildArtifacts(scene, colors, true);
  const target = props.targets.get(id)!;
  props.targets.forEach((other) => {
    if (other === target) return;
    disposeTree(other.root);
    scene.remove(other.root);
  });
  target.root.position.set(0, 0, 0);
  target.root.rotation.y = 0;

  const key = new THREE.DirectionalLight('#ffecd4', 2.1);
  key.position.set(-3.4, 6, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 14 });
  const rim = new THREE.DirectionalLight(colors.secondary, 1.5);
  rim.position.set(4, 3, -5);
  scene.add(new THREE.HemisphereLight('#f0f6ff', '#aa846f', 0.8), key, rim);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const framing = { ...DEFAULT_FRAMING, ...FRAMING[id] };
  const alwaysMoving = id === '/dashboard';
  let hover = reduced ? 0 : 1;
  let hovered = false;
  let rolling = false;
  let rollStart = 0;
  let visible = true;
  let disposed = false;
  let frame = 0;
  let previous = 0;
  let time = 0;
  let lookX = 0;
  let lookY = 0;
  let aimX = 0;
  let aimY = 0;

  function request() {
    if (!disposed && visible && !frame) frame = requestAnimationFrame(render);
  }

  function measure() {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    request();
  }

  function render(now: number) {
    frame = 0;
    if (disposed) return;
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    time += dt;

    let goal = Number(hovered);
    if (rolling) goal = 0.5 - 0.5 * Math.cos(((now - rollStart) / 1000) * 7);
    const blend = reduced ? 1 : 1 - Math.exp(-dt * (rolling ? 16 : 6));
    hover += (goal - hover) * blend;
    lookX += (aimX - lookX) * blend;
    lookY += (aimY - lookY) * blend;
    target.pose(hover, time);

    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    const distance = Math.max(framing.radius, framing.width / camera.aspect) / Math.sin(half);
    const yaw = framing.yaw + lookX * 0.28;
    const pitch = framing.pitch - lookY * 0.12;
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * distance,
      framing.y + Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(0, framing.y, 0);
    renderer.render(scene, camera);

    const settled =
      Math.abs(goal - hover) < 0.002 && Math.abs(aimX - lookX) + Math.abs(aimY - lookY) < 0.002;
    if (!reduced && (!settled || rolling || hovered || alwaysMoving)) request();
  }

  const events = new AbortController();
  const listen = { signal: events.signal };
  if (!reduced) {
    host.addEventListener('pointerenter', () => { hovered = true; request(); }, listen);
    host.addEventListener('pointerleave', () => { hovered = false; aimX = aimY = 0; request(); }, listen);
    host.addEventListener('pointermove', (event) => {
      const rect = host.getBoundingClientRect();
      aimX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      aimY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      request();
    }, listen);
  }

  const resize = new ResizeObserver(measure);
  resize.observe(host);
  const onScreen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    request();
  });
  onScreen.observe(host);
  host.append(canvas);
  measure();

  return {
    canvas,
    update(stats: Partial<StudioStats>) {
      props.update(stats, request);
      request();
    },
    setRolling(next: boolean) {
      if (reduced || next === rolling) return;
      rolling = next;
      rollStart = performance.now();
      request();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      events.abort();
      resize.disconnect();
      onScreen.disconnect();
      cancelAnimationFrame(frame);
      disposeTree(scene);
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
