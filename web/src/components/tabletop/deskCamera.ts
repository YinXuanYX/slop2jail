import * as THREE from 'three';

const { clamp } = THREE.MathUtils;
const TAU = Math.PI * 2;
const FOV = 38;
/** Radians travelled when dragging across the full height of the stage. */
const DRAG_TURN = 4.4;
/** Pointer travel, in pixels, before a press stops being a click. */
const SLOP = 6;
const ZOOM_IN = 0.3;
const ZOOM_OUT = 1.55;
/** Always at least this far above the table top, so the camera never dips through a prop. */
const CLEARANCE = 2.5;
/** Half the area the camera may be centred on. */
const PAN = new THREE.Vector2(5.2, 2.9);

interface Options {
  stage: HTMLElement;
  reduced: boolean;
  signal: AbortSignal;
  /** True while a transition owns the camera. */
  locked: () => boolean;
  /** Something moved: draw a frame. */
  onMove: () => void;
  /** The view left, or returned to, its home position. */
  onAway: (away: boolean) => void;
  onDragStart: () => void;
  onDragEnd: (e: PointerEvent) => void;
  /** A press and release without travel. */
  onTap: (e: PointerEvent) => void;
}

interface View { yaw: number; pitch: number; zoom: number; x: number; z: number }

/**
 * Orbits the desk through a full circle. Input moves `goal`; `now` eases after it, so a
 * mouse, a finger, the wheel and the keyboard all share the same weight.
 */
export function createDeskCamera(options: Options) {
  const { stage, reduced, signal, locked, onMove, onAway, onDragStart, onDragEnd, onTap } = options;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  const home: View = { yaw: 0, pitch: 0.8, zoom: 1, x: 0, z: 0 };
  const goal = { ...home }, now = { ...home };
  const spin = new THREE.Vector2();
  const pointers = new Map<number, { x: number; y: number }>();
  const held = new Set<string>();
  const focus = new THREE.Vector3();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const hit = new THREE.Vector3();
  let width = 1, height = 1, middle = 0.5;
  let front = 15, side = 15;
  let portrait = false;
  let press: { x: number; y: number; canvas: boolean } | null = null;
  let dragging = false;
  let panning = false;
  let lastMove = 0;
  let settled = true;

  /** The desk is oblong, so the path around it is too. */
  function range(view: View) {
    return THREE.MathUtils.lerp(front, side, Math.sin(view.yaw) ** 2) * view.zoom;
  }

  function changed() {
    goal.zoom = clamp(goal.zoom, ZOOM_IN, ZOOM_OUT);
    const [x, z] = portrait ? [PAN.y, PAN.x] : [PAN.x, PAN.y];
    goal.x = clamp(goal.x, -x, x);
    goal.z = clamp(goal.z, -z, z);
    const lowest = Math.asin(Math.min(0.9, CLEARANCE / range(goal)));
    const pitch = clamp(goal.pitch, lowest, 1.5);
    if (pitch !== goal.pitch) spin.y = 0;
    goal.pitch = pitch;
    settled = false;
    const turned = Math.abs(goal.yaw - TAU * Math.round(goal.yaw / TAU));
    onAway(turned + Math.abs(goal.pitch - home.pitch) + Math.abs(goal.zoom - 1) + Math.hypot(goal.x, goal.z) > 0.004);
    onMove();
  }

  function orbit(yaw: number, pitch: number) {
    goal.yaw += yaw;
    goal.pitch += pitch;
  }

  function pan(dx: number, dy: number) {
    const scale = 2 * range(now) * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / height;
    const sin = Math.sin(now.yaw), cos = Math.cos(now.yaw);
    const right = -dx * scale;
    // The ground is foreshortened, so the same finger travel covers more of it at a low angle.
    const back = -dy * scale / Math.max(0.35, Math.sin(now.pitch));
    goal.x += right * cos + back * sin;
    goal.z += back * cos - right * sin;
  }

  /** Keeps the spot under the cursor in place, and drifts back to the middle on the way out. */
  function zoom(factor: number, clientX: number, clientY: number) {
    const before = goal.zoom;
    const after = clamp(before * factor, ZOOM_IN, ZOOM_OUT);
    if (after < before) {
      const rect = stage.getBoundingClientRect();
      cursor.set((clientX - rect.left) / width * 2 - 1, 1 - (clientY - rect.top) / height * 2);
      ray.setFromCamera(cursor, camera);
      if (ray.ray.intersectPlane(ground, hit) && Math.abs(hit.x) < 8 && Math.abs(hit.z) < 8) {
        goal.x = hit.x + (goal.x - hit.x) * after / before;
        goal.z = hit.z + (goal.z - hit.z) * after / before;
      }
    } else if (before < 1) {
      const keep = Math.max(0, 1 - after) / (1 - before);
      goal.x *= keep;
      goal.z *= keep;
    }
    goal.zoom = after;
  }

  function begin() {
    dragging = true;
    onDragStart();
  }

  const listener = { signal };
  // The labels float over the canvas, so listen on the stage: a drag may start on one of them.
  stage.addEventListener('pointerdown', e => {
    if (locked() || e.button > 2 || pointers.size > 1 || (pointers.size && e.pointerType === 'mouse')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    spin.set(0, 0);
    // Catches a gliding desk under the finger.
    Object.assign(goal, now);
    if (pointers.size === 1) {
      dragging = false;
      panning = e.button !== 0 || e.shiftKey;
      press = { x: e.clientX, y: e.clientY, canvas: e.target instanceof HTMLCanvasElement && e.button === 0 };
    } else if (!dragging) begin();
    changed();
  }, listener);

  addEventListener('pointermove', e => {
    const last = pointers.get(e.pointerId);
    if (!last || !press || locked()) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < SLOP) return;
      begin();
      stage.setPointerCapture(e.pointerId);
      // Start from here, or the view would jump by the slop.
      last.x = e.clientX;
      last.y = e.clientY;
      lastMove = e.timeStamp;
      return;
    }
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(point => point !== last)!;
      const fromX = last.x - other.x, fromY = last.y - other.y;
      const toX = e.clientX - other.x, toY = e.clientY - other.y;
      const twist = Math.atan2(fromX * toY - fromY * toX, fromX * toX + fromY * toY);
      zoom(Math.hypot(fromX, fromY) / Math.max(1, Math.hypot(toX, toY)), (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
      orbit(twist, 0);
      pan(dx / 2, dy / 2);
    } else if (panning) {
      pan(dx, dy);
    } else {
      const turn = DRAG_TURN / height;
      orbit(-dx * turn, dy * turn * 0.7);
      const dt = Math.max(1, e.timeStamp - lastMove) / 1000;
      const mix = 1 - Math.exp(-dt * 30);
      spin.x += (-dx * turn / dt - spin.x) * mix;
      spin.y += (dy * turn * 0.7 / dt - spin.y) * mix;
    }
    lastMove = e.timeStamp;
    last.x = e.clientX;
    last.y = e.clientY;
    changed();
  }, listener);

  function release(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return;
    const tap = !dragging && press?.canvas && e.type === 'pointerup';
    // Fingers rarely lift together, and a pause before letting go means stop here.
    if (pointers.size || reduced || panning || e.type !== 'pointerup' || e.timeStamp - lastMove > 70) spin.set(0, 0);
    spin.clampLength(0, 5);
    if (pointers.size) return;
    press = null;
    if (dragging) onDragEnd(e);
    else if (tap) onTap(e);
    onMove();
  }
  addEventListener('pointerup', release, listener);
  addEventListener('pointercancel', release, listener);
  // A drag that began on a label must not also open it. Keyboard clicks have no detail.
  stage.addEventListener('click', e => {
    if (dragging && e.detail) e.stopPropagation();
    dragging = false;
  }, { signal, capture: true });
  stage.addEventListener('contextmenu', e => e.preventDefault(), listener);

  stage.addEventListener('wheel', e => {
    e.preventDefault();
    if (locked()) return;
    const pixels = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? height : 1);
    // Trackpads report a pinch as a ctrl-wheel with much smaller steps.
    zoom(Math.exp(clamp(pixels, -240, 240) * (e.ctrlKey ? 0.01 : 0.0013)), e.clientX, e.clientY);
    changed();
  }, { signal, passive: false });

  const keys: Record<string, [yaw: number, pitch: number, zoom: number]> = {
    ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0],
    '+': [0, 0, -1], '=': [0, 0, -1], '-': [0, 0, 1], _: [0, 0, 1],
  };
  function nudge(key: string, amount: number) {
    const [yaw, pitch, depth] = keys[key];
    orbit(yaw * amount, pitch * amount * 0.7);
    if (depth) zoom(Math.exp(depth * amount * 0.7), stage.clientWidth / 2, middle * height);
    changed();
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || locked() || stage.closest('[inert]')) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable], [role=dialog]')) return;
    if (e.key === 'Home') reset();
    else if (!(e.key in keys)) return;
    else if (!held.has(e.key)) {
      held.add(e.key);
      spin.set(0, 0);
      nudge(e.key, 0.12);
    }
    e.preventDefault();
  }, listener);
  // Shift may change between press and release, which turns "+" into "=".
  addEventListener('keyup', e => {
    held.delete(e.key);
    if ('+=-_'.includes(e.key) || e.key === 'Shift') for (const key of '+=-_') held.delete(key);
  }, listener);
  addEventListener('blur', () => {
    held.clear();
    pointers.clear();
    press = null;
    dragging = false;
  }, listener);

  function reset() {
    // Unwind whole turns first, so the way home is never more than half a circle.
    const turns = TAU * Math.round(goal.yaw / TAU);
    now.yaw -= turns;
    Object.assign(goal, home);
    spin.set(0, 0);
    changed();
  }

  return {
    camera,
    reset,
    get dragging() { return dragging && pointers.size > 0; },
    get moving() { return !settled || pointers.size > 0 || held.size > 0; },
    get yaw() { return now.yaw; },
    /** Distances that fit every prop from the front and from the side of the desk. */
    fit(view: { width: number; height: number; middle: number; portrait: boolean; front: number; side: number }) {
      const atHome = goal.zoom === 1 && goal.yaw === home.yaw && goal.pitch === home.pitch && !goal.x && !goal.z;
      const first = width === 1;
      ({ width, height, middle, portrait, front, side } = view);
      home.pitch = homePitch(portrait);
      if (first || atHome) {
        Object.assign(goal, home);
        Object.assign(now, home);
      }
      changed();
    },
    /** Advances the easing. Call once per frame, before `aim`. */
    step(dt: number) {
      held.forEach(key => nudge(key, dt * 1.7));
      if (!pointers.size && spin.lengthSq() > 0.0004) {
        orbit(spin.x * dt, spin.y * dt);
        spin.multiplyScalar(Math.exp(-dt * 3.6));
        changed();
      }
      if (settled) return;
      const blend = reduced ? 1 : 1 - Math.exp(-dt * (dragging && pointers.size ? 26 : 11));
      let rest = 0;
      for (const key of ['yaw', 'pitch', 'zoom', 'x', 'z'] as const) {
        now[key] += (goal[key] - now[key]) * blend;
        rest += Math.abs(goal[key] - now[key]);
      }
      if (rest < 0.0002) {
        Object.assign(now, goal);
        settled = spin.lengthSq() <= 0.0004;
      }
    },
    /** Places the camera, `dive` (0 to 1) of the way into the prop at `target`. */
    aim(dive: number, target?: THREE.Vector3) {
      const distance = range(now);
      const near = Math.min(distance, front) * 0.59;
      focus.set(now.x, 0, now.z);
      if (target) focus.lerp(hit.copy(target).setY(target.y + 0.46), dive * 0.73);
      camera.setViewOffset(width, height, 0, (0.5 - middle) * height * (1 - dive), width, height);
      camera.position.setFromSphericalCoords(THREE.MathUtils.lerp(distance, near, dive), Math.PI / 2 - now.pitch, now.yaw).add(focus);
      camera.lookAt(focus);
      camera.updateMatrixWorld();
    },
  };
}

export const homePitch = (portrait: boolean) => portrait ? 1.04 : 0.84;
export const viewScale = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
