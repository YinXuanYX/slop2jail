import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { texture } from './tabletopTextures';

export type Point = [number, number, number];

export function mount<T extends THREE.Object3D>(parent: THREE.Object3D, object: T, x = 0, y = 0, z = 0) {
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

export function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  return mount(parent, new THREE.Group(), x, y, z);
}

export function surface(color: string, metalness = 0, roughness = 0.48) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

export function lit(color: string) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}

export function mesh<M extends THREE.Material>(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: M,
  x = 0,
  y = 0,
  z = 0,
  shadow = true,
) {
  const object = mount(parent, new THREE.Mesh(geo, mat), x, y, z);
  object.castShadow = shadow;
  object.receiveShadow = shadow;
  return object;
}

export function box(parent: THREE.Object3D, mat: THREE.Material, size: Point, at: Point, radius = 0) {
  const [w, h, d] = size;
  const maxDim = Math.max(w, h, d);
  const geo = radius > 0 && maxDim >= 0.4
    ? new RoundedBoxGeometry(w, h, d, 1, radius)
    : new THREE.BoxGeometry(w, h, d);
  return mesh(parent, geo, mat, ...at, maxDim >= 0.28);
}

export function disc(parent: THREE.Object3D, mat: THREE.Material, r: number, h: number, at: Point, sides = 24) {
  return mesh(parent, new THREE.CylinderGeometry(r, r, h, sides), mat, ...at, r >= 0.14);
}

export function rod(parent: THREE.Object3D, mat: THREE.Material, r: number, from: Point, to: Point) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const part = disc(parent, mat, r, a.distanceTo(b), a.clone().lerp(b, 0.5).toArray(), 10);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
}

export function decal(parent: THREE.Object3D, map: THREE.Texture, w: number, h: number, at: Point, flat = false) {
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false });
  const plane = mount(parent, new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), ...at);
  if (flat) plane.rotation.x = -Math.PI / 2;
  return plane;
}

export function outline(parent: THREE.Mesh, color: string) {
  return mount(parent, new THREE.LineSegments(
    new THREE.EdgesGeometry(parent.geometry), new THREE.LineBasicMaterial({ color, toneMapped: false }),
  ));
}

export function halo(ring = false) {
  return texture(256, 256, c => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    if (ring) {
      g.addColorStop(0, '#ffffff00');
      g.addColorStop(0.67, '#ffffff15');
      g.addColorStop(0.79, '#ffffff70');
      g.addColorStop(0.80, '#fffffffe');
      g.addColorStop(0.82, '#ffffff70');
    } else {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#ffffff80');
    }
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
}

// Shared geometry, materials and maps can occur many times within a scene.
export function disposeTree(root: THREE.Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse(node => {
    if (node instanceof THREE.Light || node instanceof THREE.InstancedMesh) resources.add(node);
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Line ||
          node instanceof THREE.Points || node instanceof THREE.Sprite)) return;
    resources.add(node.geometry);
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      resources.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) resources.add(value);
      }
    }
  });
  resources.forEach(resource => resource.dispose());
}
