import * as THREE from 'three';
import { box, disposeTree, group, lit, mesh, mount, surface, type Point } from './geometry';
import { cuttingMat, wood } from './tabletopTextures';
import type { Palette } from './tabletopConfig';

export function reflections(renderer: THREE.WebGLRenderer, p: Palette) {
  const studio = new THREE.Scene();
  const generator = new THREE.PMREMGenerator(renderer);
  try {
    studio.background = new THREE.Color(p.light ? '#a6a3a1' : '#38373e');
    // Rectangular softboxes and narrow strip lights read as highlights on metal.
    function softbox(at: Point, width: number, height: number, color: string, power: number) {
      const panel = mesh(studio, new THREE.PlaneGeometry(width, height), lit(color), ...at);
      panel.material.color.multiplyScalar(power);
      panel.lookAt(0, 0, 0);
    }
    softbox([-4, 5, 2], 5, 4, '#fff1d8', 4);
    softbox([4, 3, -4], 6, 1.5, '#e6ebff', 6);
    softbox([2, 1, 5], 3, 5, '#f1f5ff', 2.5);
    softbox([-3, 0, -3], 1, 5, p.secondary, 3);
    return generator.fromScene(studio, 0, 0.1, 30, { size: 64 });
  } finally {
    generator.dispose();
    disposeTree(studio);
  }
}

export function buildStudio(scene: THREE.Scene, p: Palette, reduced: boolean) {
  scene.background = new THREE.Color(p.bg);
  const table = group(scene);
  const timber = surface('#ffffff', 0, 0.61);
  timber.map = timber.bumpMap = wood(p.light);
  timber.bumpScale = 0.055;
  box(table, timber, [14.5, 0.56, 8.8], [0, -0.344, 0], 0.16);
  box(table, surface('#7e7774', 0.88, 0.38), [14.38, 0.051, 8.81], [0, -0.413, 0]);
  box(table, surface('#191921'), [14.23, 0.15, 8.63], [0, -0.638, 0]);
  box(table, surface(p.light ? '#747875' : '#101114'), [10.84, 0.045, 6.24], [0, -0.043, 0]);
  const mat = surface('#ffffff', 0, 0.9);
  mat.map = cuttingMat(p);
  box(table, mat, [10.8, 0.037, 6.2], [0, -0.019, 0]);
  // Padded room beneath the lip keeps the horizon seamless at all aspect ratios.
  mesh(scene, new THREE.PlaneGeometry(200, 200), surface(p.bg, 0, 0.93), 0, -1.25, 0).rotation.x = -Math.PI / 2;
  const fill = mount(scene, new THREE.HemisphereLight('#f0f6ff', '#aa846f', 0.5));
  const rim = mount(scene, new THREE.DirectionalLight(p.secondary, 1.28), 4, 3, -5);
  mount(scene, new THREE.DirectionalLight(p.accent, 0.42), -5, 1, 2);
  const key = mount(scene, new THREE.DirectionalLight('#ffecd4', 1.55), -5.1, 8, -2.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 24 });
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.00035;
  const tungsten = mount(scene, new THREE.SpotLight('#ffbc76', 27, 8, 1, 1.0, 2));
  scene.add(tungsten.target);

  const beam = group(scene);
  if (!reduced && !p.light) {
    const particles = Array.from({ length: 80 }, () =>
      new THREE.Vector3(4.3 * Math.random(), Math.random() * 2, Math.random() * 3.8));
    beam.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(particles),
      new THREE.PointsMaterial({ color: '#ffe4b5', size: 0.016, transparent: true, opacity: 0.49, depthWrite: false })));
  }
  const warm = new THREE.Color('#ffdfbb');
  const cold = new THREE.Color('#f1f6ff');
  return {
    place(portrait: boolean) {
      table.rotation.y = portrait ? Math.PI / 2 : 0;
      tungsten.position.set(...(portrait ? [-1.5, 1.7, -3.89] : [-3.58, 2.23, -1.41]) as Point);
      tungsten.target.position.set(...(portrait ? [-1.3, 0, -2.46] : [-2.91, 0, -0.27]) as Point);
      beam.position.copy(tungsten.position);
    },
    illuminate(bright: number, time: number) {
      key.color.copy(warm).lerp(cold, bright);
      key.intensity = 1.1 + bright * 1.35;
      fill.intensity = 0.68 + bright * 0.57;
      rim.intensity = 1.31 - bright * 0.6;
      scene.environmentIntensity = 0.68 + bright * 0.29;
      tungsten.intensity = (18 - 14 * bright) * (p.light ? 0.7 : 1);
      beam.visible = bright < 0.75;
      beam.position.y = 0.25 + Math.sin(time * 0.35) * 0.14;
      beam.rotation.z = 0.04 * Math.sin(time * 0.39);
    },
  };
}
