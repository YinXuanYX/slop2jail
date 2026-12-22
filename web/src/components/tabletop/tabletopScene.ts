import * as THREE from 'three';
import type { MotionMode } from '../../types/facet';
import { guardBackdropPaint } from '../../lib/deskBackdrop';
import { disposeTree } from './geometry';
import { buildArtifacts } from './tabletopProps';
import { buildStudio, reflections } from './studio';
import { buildSky } from './sky';
import { createDeskCamera, homePitch, viewScale } from './deskCamera';
import { studioColors, type Route, type Target } from './tabletopConfig';

interface Options {
  stage: HTMLElement;
  header: HTMLElement;
  dock: HTMLElement;
  labels: Map<Target, HTMLElement>;
  motion: MotionMode;
  admin: boolean;
  /** Deep space behind the desk. When off, none of it is built. */
  backdrop: boolean;
  onOpen: (route: Route) => void;
  onHover: (id: Target | null) => void;
  onOrbit: (away: boolean) => void;
  onLight: (bright: boolean) => void;
  onUnavailable: () => void;
  /** The graphics context died while the backdrop was being painted. */
  onBackdropFailed: () => void;
}

export type TabletopScene = ReturnType<typeof createTabletop>;

export function createTabletop(options: Options) {
  const { stage, header, dock, labels, motion, admin, onOpen, onHover, onOrbit, onLight } = options;
  const reduced = motion === 'reduced';
  const colors = studioColors();
  const scene = new THREE.Scene();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context, powerPreference: 'high-performance' });
  const events = new AbortController();
  let environment: THREE.WebGLRenderTarget | undefined;
  let resize: ResizeObserver | undefined;
  let sky: ReturnType<typeof buildSky> | undefined;
  let survived: (() => void) | null = null;
  let settle = 0;
  let frame = 0;
  let disposed = false;

  /** Leaving on purpose counts as surviving. Only a dead tab leaves its strike behind. */
  function painted() {
    clearTimeout(settle);
    survived?.();
    survived = null;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    events.abort();
    painted();
    resize?.disconnect();
    cancelAnimationFrame(frame);
    disposeTree(scene);
    sky?.dispose();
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
    if (options.backdrop) sky = buildSky(scene, colors, reduced);
    const { targets, hits } = artifacts;
    const pointer = new THREE.Vector2();
    const ray = new THREE.Raycaster();
    const projected = new THREE.Vector3();
    const bounds: THREE.Vector3[] = [];
    const levels = new Map<Target, number>();
    const warm = new THREE.Color('#ffecac');
    const white = new THREE.Color('#f7faff');
    let width = 0, height = 0, top = 0, bottom = 0;
    let portrait = false;
    let active: Target | null = null;
    let bright = colors.light;
    let light = Number(bright);
    let transition: { route: Route; start: number } | null = null;
    let previous = 0;
    let time = 0;
    let labelsDirty = true;
    const sizes = new Map<HTMLElement, number>();
    const desk = createDeskCamera({
      stage, reduced, signal: events.signal,
      locked: () => transition !== null,
      onMove: requestFrame,
      onAway: onOrbit,
      onDragStart() {
        highlight(null);
        canvas.style.cursor = 'grabbing';
      },
      onDragEnd(e) { hover(e); },
      onTap(e) {
        const target = pick(e);
        hover(e);
        if (target) activate(target);
      },
    });
    const { camera } = desk;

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
      sizes.clear();
      sky?.resize(width, height);
      // Fit the actual padded hit volumes, including the articulated lamp and tall trophies.
      bounds.length = 0;
      for (const hit of hits) {
        hit.geometry.computeBoundingBox();
        const { min, max } = hit.geometry.boundingBox!;
        for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
          bounds.push(new THREE.Vector3(x, y, z).applyMatrix4(hit.matrixWorld));
        }
      }
      const front = reach(0) * 1.03;
      desk.fit({
        width, height, middle: (top + bottom) / 2 / height, portrait, front,
        side: Math.min(front * (portrait ? 1.4 : 1.15), Math.max(reach(Math.PI / 2), reach(-Math.PI / 2))),
      });
    }

    /** How far back the camera has to be to keep every prop between the header and the dock. */
    function reach(yaw: number) {
      const pitch = homePitch(portrait);
      const sy = Math.sin(yaw), cy = Math.cos(yaw);
      const sp = Math.sin(pitch), cp = Math.cos(pitch);
      const focal = height * viewScale;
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
      return distance;
    }

    function positionLabels() {
      const placed: { x: number; y: number; half: number }[] = [];
      // Nearest first (the one in use before all), so a label gives way to those in front of it.
      const order = [...targets].map(([id, target]) => {
        target.face(desk.yaw);
        return { id, anchor: target.anchor, depth: id === active ? 0 : target.root.position.distanceTo(camera.position) };
      }).sort((a, b) => a.depth - b.depth);
      for (const { id, anchor } of order) {
        const el = labels.get(id);
        if (!el) continue;
        if (!sizes.has(el)) sizes.set(el, el.offsetWidth);
        const half = sizes.get(el)! / 2;
        anchor.getWorldPosition(projected).project(camera);
        const rawX = (projected.x + 1) * width / 2;
        const x = THREE.MathUtils.clamp(rawX, 35, width - 35);
        const y = (1 - projected.y) * height / 2;
        const transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -15%)`;
        if (el.style.transform !== transform) el.style.transform = transform;
        const outside = projected.z > 1 || rawX < -20 || rawX > width + 20 || y < top - 20 || y > bottom + 14;
        const covered = placed.some(other => Math.abs(other.y - y) < 21 && Math.abs(other.x - x) < other.half + half - 4);
        const hidden = outside || covered;
        if (!hidden) placed.push({ x, y, half });
        el.classList.toggle('away', hidden);
        if (id === active) {
          // Leave the moving prop visible beside its preview, or above it on phones.
          const side = x < width / 2 ? 1 : -1;
          const offset = width < 600 ? 0 : side * (125 + width * (id === '/dashboard' ? 0.17 : 0.1));
          const previewX = THREE.MathUtils.clamp(x + offset, 127, width - 127);
          el.style.setProperty('--shift', (previewX - x) + 'px');
          el.classList.toggle('below', y < top + 162 || (width < 600 && bottom - y > 190));
        }
      }
    }

    function render(now: number) {
      frame = 0;
      if (disposed) return;
      const elapsed = now - previous;
      // Half rate is only for ambient motion: anything the user is steering stays smooth.
      if (!transition && !desk.moving && previous && motion === 'balanced' && elapsed < 32) {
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
      labelsDirty ||= desk.moving || transition !== null;
      desk.step(dt);
      desk.aim(progress * progress * (3 - 2 * progress), transition ? targets.get(transition.route)!.root.position : undefined);
      sky?.update(camera, time, dt);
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
      if (labelsDirty) {
        labelsDirty = false;
        positionLabels();
      }
      try {
        renderer.render(scene, camera);
      } catch {
        options.onUnavailable();
        return;
      }
      if (!reduced || desk.moving) requestFrame();
    }

    function highlight(id: Target | null) {
      if (transition || id === active || (id && desk.dragging)) return;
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

    function hover(e: PointerEvent) {
      if (desk.dragging) return;
      const target = e.pointerType === 'touch' || e.target !== canvas ? null : pick(e);
      canvas.style.cursor = target ? 'pointer' : 'grab';
      highlight(target);
    }

    const listener = { signal: events.signal };
    canvas.addEventListener('webglcontextlost', () => {
      if (survived) options.onBackdropFailed();
      else options.onUnavailable();
    }, listener);
    addEventListener('pagehide', painted, listener);
    canvas.addEventListener('pointermove', hover, listener);
    canvas.addEventListener('pointerleave', () => highlight(null), listener);
    stage.prepend(canvas);
    resize = new ResizeObserver(measure);
    for (const element of [stage, header, dock]) resize.observe(element);
    measure();
    onLight(bright);
    if (sky) {
      survived = guardBackdropPaint();
      sky.paint(renderer).then(() => {
        requestFrame();
        // Give the first frames a chance to exhaust memory too.
        if (!disposed) settle = window.setTimeout(painted, 3000);
      }, error => {
        // The desk works without its backdrop, on the plain page colour.
        console.warn('Desk backdrop unavailable', error);
        painted();
      });
    }
    return {
      dispose, highlight, activate,
      update(data: Parameters<typeof artifacts.update>[0]) {
        artifacts.update(data, requestFrame);
        labelsDirty = true;
        requestFrame();
      },
      reset: desk.reset,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
