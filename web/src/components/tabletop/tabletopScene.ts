import * as THREE from 'three';
import type { MotionMode } from '../../types/facet';
import { disposeTree } from './geometry';
import { buildArtifacts } from './tabletopProps';
import { buildStudio, reflections } from './studio';
import { studioColors, type Route, type Target } from './tabletopConfig';

interface Options {
  stage: HTMLElement;
  header: HTMLElement;
  dock: HTMLElement;
  labels: Map<Target, HTMLElement>;
  motion: MotionMode;
  admin: boolean;
  onOpen: (route: Route) => void;
  onHover: (id: Target | null) => void;
  onOrbit: (away: boolean) => void;
  onLight: (bright: boolean) => void;
  onUnavailable: () => void;
}

export type TabletopScene = ReturnType<typeof createTabletop>;

export function createTabletop(options: Options) {
  const { stage, header, dock, labels, motion, admin, onOpen, onHover, onOrbit, onLight } = options;
  const reduced = motion === 'reduced';
  const colors = studioColors();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context, powerPreference: 'high-performance' });
  const events = new AbortController();
  let environment: THREE.WebGLRenderTarget | undefined;
  let resize: ResizeObserver | undefined;
  let frame = 0;
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    events.abort();
    resize?.disconnect();
    cancelAnimationFrame(frame);
    disposeTree(scene);
    environment?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    stage.style.opacity = '';
  }

  try {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    environment = reflections(renderer, colors);
    scene.environment = environment.texture;
    const studio = buildStudio(scene, colors, reduced);
    const artifacts = buildArtifacts(scene, colors, admin);
    const { targets, hits } = artifacts;
    const pointer = new THREE.Vector2();
    const ray = new THREE.Raycaster();
    const projected = new THREE.Vector3();
    const focus = new THREE.Vector3();
    const orbit = new THREE.Vector2();
    const angles = new THREE.Vector2();
    const parallax = new THREE.Vector2();
    const bounds: THREE.Vector3[] = [];
    const levels = new Map<Target, number>();
    const warm = new THREE.Color('#ffecac');
    const white = new THREE.Color('#f7faff');
    let width = 0, height = 0, top = 0, bottom = 0;
    let portrait = false;
    let active: Target | null = null;
    let bright = colors.light;
    let light = Number(bright);
    let drag: { id: number; x: number; y: number; start: THREE.Vector2; moved: boolean } | null = null;
    let transition: { route: Route; start: number } | null = null;
    let previous = 0;
    let time = 0;
    let labelsDirty = true;
    const lastCameraPos = new THREE.Vector3(Infinity, Infinity, Infinity);
    const lastFocusPos = new THREE.Vector3(Infinity, Infinity, Infinity);

    function requestFrame() {
      if (!disposed && !frame) frame = requestAnimationFrame(render);
    }

    function measure() {
      width = Math.max(1, stage.clientWidth);
      height = Math.max(1, stage.clientHeight);
      top = header.getBoundingClientRect().bottom + 10;
      bottom = dock.getBoundingClientRect().top - 22;
      portrait = width < (bottom - top) * 1.17;
      renderer.setPixelRatio(Math.min(devicePixelRatio, motion === 'full' ? 1.5 : 1.15, Math.sqrt(1800000 / (width * height))));
      renderer.setSize(width, height, false);
      studio.place(portrait);
      targets.forEach(target => target.place(portrait));
      scene.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true;
      labelsDirty = true;
      // Fit the actual padded hit volumes, including the articulated lamp and tall trophies.
      bounds.length = 0;
      for (const hit of hits) {
        hit.geometry.computeBoundingBox();
        const { min, max } = hit.geometry.boundingBox!;
        for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
          bounds.push(new THREE.Vector3(x, y, z).applyMatrix4(hit.matrixWorld));
        }
      }
      requestFrame();
    }

    function frameCamera(dive: number) {
      const yaw = angles.x;
      const pitch = (portrait ? 1.08 : 0.9) + angles.y;
      const sy = Math.sin(yaw), cy = Math.cos(yaw);
      const sp = Math.sin(pitch), cp = Math.cos(pitch);
      const focal = height * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const halfWidth = width * (portrait ? 0.46 : 0.465);
      const halfHeight = Math.max(60, (bottom - top) / 2);
      let distance = 5;
      for (const point of bounds) {
        const z = point.z * cy + point.x * sy;
        const side = point.x * cy - point.z * sy;
        const up = point.y * cp - z * sp;
        const near = point.y * sp + z * cp;
        distance = Math.max(distance, near + focal * Math.max(Math.abs(side) / halfWidth, Math.abs(up) / halfHeight));
      }
      const center = (top + bottom) * 0.5;
      camera.setViewOffset(width, height, 0, (height / 2 - center) * (1 - dive), width, height);
      focus.set(0, 0, 0);
      if (transition) {
        focus.copy(targets.get(transition.route)!.root.position);
        focus.y += 0.46;
        focus.multiplyScalar(dive * 0.73);
      }
      camera.position.set(sy * cp, sp, cy * cp).multiplyScalar(distance * (1 - dive * 0.41)).add(focus);
      camera.lookAt(focus);
      camera.updateMatrixWorld();
    }

    function positionLabels() {
      targets.forEach(({ anchor }, id) => {
        const el = labels.get(id);
        if (!el) return;
        anchor.getWorldPosition(projected).project(camera);
        const x = THREE.MathUtils.clamp((projected.x + 1) * width / 2, 35, width - 35);
        const y = (1 - projected.y) * height / 2;
        const transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -15%)`;
        if (el.style.transform !== transform) el.style.transform = transform;
        if (id === active) {
          // Leave the moving prop visible beside its preview, or above it on phones.
          const side = x < width / 2 ? 1 : -1;
          const offset = width < 600 ? 0 : side * (125 + width * (id === '/dashboard' ? 0.17 : 0.1));
          const previewX = THREE.MathUtils.clamp(x + offset, 127, width - 127);
          el.style.setProperty('--shift', (previewX - x) + 'px');
          el.classList.toggle('below', y < top + 162 || (width < 600 && bottom - y > 190));
        }
      });
    }

    function render(now: number) {
      frame = 0;
      if (disposed) return;
      const elapsed = now - previous;
      if (!transition && previous && motion === 'balanced' && elapsed < 32) {
        requestFrame();
        return;
      }
      const dt = Math.min(elapsed / 1000, 0.07);
      previous = now;
      const blend = reduced ? 1 : 1 - Math.exp(-dt * 13);
      const progress = transition ? Math.min(1, Math.max(0, (now - transition.start) / 280)) : 0;
      if (progress === 1 && transition) {
        onOpen(transition.route);
        return;
      }
      if (transition) stage.style.opacity = String(1 - progress ** 2);
      if (!reduced) time += dt;
      angles.lerp(parallax.copy(orbit).addScaledVector(pointer, reduced || drag ? 0 : 0.027), blend);
      frameCamera(progress * progress * (3 - 2 * progress));
      light = THREE.MathUtils.lerp(light, Number(bright), blend);
      artifacts.bulb.color.copy(warm).lerp(white, light);
      studio.illuminate(light, time);
      let shadowDirty = false;
      targets.forEach((target, id) => {
        const prev = levels.get(id) ?? 0;
        const amount = THREE.MathUtils.lerp(prev, Number(id === active), blend);
        if (Math.abs(amount - prev) > 0.002) shadowDirty = true;
        levels.set(id, amount);
        target.pose(amount, time);
      });
      if (shadowDirty) renderer.shadowMap.needsUpdate = true;
      if (
        labelsDirty ||
        lastCameraPos.distanceToSquared(camera.position) > 1e-6 ||
        lastFocusPos.distanceToSquared(focus) > 1e-6
      ) {
        lastCameraPos.copy(camera.position);
        lastFocusPos.copy(focus);
        labelsDirty = false;
        positionLabels();
      }
      try {
        renderer.render(scene, camera);
      } catch {
        options.onUnavailable();
        return;
      }
      if (!reduced) requestFrame();
    }

    function highlight(id: Target | null) {
      if (transition || id === active) return;
      active = id;
      labelsDirty = true;
      canvas.style.cursor = id ? 'pointer' : 'grab';
      onHover(id);
      requestFrame();
    }

    function activate(id: Target) {
      if (transition) return;
      if (id === 'lamp') {
        bright = !bright;
        onLight(bright);
        requestFrame();
      } else if (reduced) {
        onOpen(id);
      } else {
        highlight(id);
        transition = { route: id, start: performance.now() };
        requestFrame();
      }
    }

    function pick(e: PointerEvent): Target | null {
      const rect = canvas.getBoundingClientRect();
      pointer.set((e.clientX - rect.left) / width * 2 - 1, 1 - (e.clientY - rect.top) / height * 2);
      ray.setFromCamera(pointer, camera);
      return ray.intersectObjects(hits, false)[0]?.object.userData.id ?? null;
    }

    function move(e: PointerEvent) {
      if (!drag) {
        if (e.pointerType !== 'touch') highlight(pick(e));
        return;
      }
      if (drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      highlight(null);
      canvas.style.cursor = 'grabbing';
      const limit = portrait ? 0.16 : 0.32;
      orbit.set(THREE.MathUtils.clamp(drag.start.x - dx / width, -limit, limit),
        THREE.MathUtils.clamp(drag.start.y + dy / height, -0.16, 0.21));
      onOrbit(orbit.lengthSq() > 0.00001);
      requestFrame();
    }

    const listener = { signal: events.signal };
    canvas.addEventListener('webglcontextlost', options.onUnavailable, listener);
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || drag || transition) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, start: orbit.clone() };
    }, listener);
    canvas.addEventListener('pointermove', move, listener);
    canvas.addEventListener('pointerup', e => {
      if (drag?.id !== e.pointerId) return;
      move(e);
      const target = pick(e);
      const clicked = !drag.moved && target;
      drag = null;
      canvas.style.cursor = target ? 'pointer' : 'grab';
      highlight(e.pointerType === 'touch' ? null : target);
      if (clicked) activate(clicked);
    }, listener);
    canvas.addEventListener('lostpointercapture', e => {
      if (e.pointerId === drag?.id) {
        drag = null;
        canvas.style.cursor = 'grab';
      }
    }, listener);
    canvas.addEventListener('pointerleave', () => {
      pointer.set(0, 0);
      highlight(null);
    }, listener);
    stage.prepend(canvas);
    resize = new ResizeObserver(measure);
    for (const element of [stage, header, dock]) resize.observe(element);
    measure();
    onLight(bright);
    return {
      dispose, highlight, activate,
      update(data: Parameters<typeof artifacts.update>[0]) {
        artifacts.update(data, requestFrame);
        labelsDirty = true;
        requestFrame();
      },
      reset() {
        orbit.set(0, 0);
        pointer.set(0, 0);
        onOrbit(false);
        requestFrame();
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
