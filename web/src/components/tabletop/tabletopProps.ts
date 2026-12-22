import * as THREE from 'three';
import { box, decal, disc, group, halo, lit, mesh, mount, outline, rod, surface, type Point } from './geometry';
import { adminBadge, dieNumbers, displays, emblem, stamp, texture } from './tabletopTextures';
import type { Palette, Target } from './tabletopConfig';

type Pose = (hover: number, time: number) => void;
type Placement = [x: number, z: number, yaw: number, scale?: number];

export function buildArtifacts(scene: THREE.Scene, p: Palette, admin: boolean) {
  const ink = surface('#181c25', 0.53, 0.29);
  const black = surface('#0b0c10', 0.22);
  const titanium = surface('#9398a1', 0.82, 0.26);
  const brass = surface('#ffbe61', 0.8, 0.25);
  const accent = lit(p.accent);
  const violet = lit(p.secondary);
  const velvet = surface('#332542', 0, 0.97);
  const contact = halo();
  const glow = halo(true);
  const live = displays(p);
  const mark = texture(256, 256, c => emblem(c, 128, 128, 110, p));
  const hits: THREE.Mesh[] = [];
  const targets = new Map<Target, {
    root: THREE.Group;
    anchor: THREE.Group;
    place: (portrait: boolean) => void;
    /** Moves the label anchor to the side of the prop that faces a camera at this yaw. */
    face: (yaw: number) => void;
    pose: Pose;
  }>();

  /** The desk can be seen from behind, so upright props carry the emblem on their back. */
  function back(parent: THREE.Group, size: number, at: Point) {
    decal(parent, mark, size, size, at).rotation.y = Math.PI;
  }

  function hit(parent: THREE.Group, id: Target, size: Point, at: Point) {
    const shape = mount(parent, new THREE.Mesh(new THREE.BoxGeometry(...size), black), ...at);
    shape.visible = false;
    shape.userData.id = id;
    hits.push(shape);
  }

  function add(id: Target, wide: Placement, tall: Placement, size: Point, make: (root: THREE.Group) => Pose) {
    const root = group(scene);
    const [w, h, d] = size;
    const shadow = decal(root, contact, w * 1.45, d * 1.55, [0.05, 0.008, 0.07], true);
    shadow.material.color.set('#050308');
    shadow.material.opacity = 0.94;
    const ring = decal(root, glow, w * 1.62, Math.max(w, d) * 1.3, [0, 0.014, 0], true);
    ring.material.color.copy(accent.color);
    ring.material.depthWrite = shadow.material.depthWrite = false;
    ring.renderOrder = 1;
    if (id !== 'lamp') hit(root, id, size, [0, h / 2, 0]);
    const animate = make(root);
    const anchor = group(root);
    targets.set(id, {
      root,
      anchor,
      face(yaw) {
        const side = Math.sin(yaw - root.rotation.y), front = Math.cos(yaw - root.rotation.y);
        // Distance to the edge of the footprint in that direction, rounded off at the corners.
        const reach = 1 / Math.hypot(side / (w / 2), front / (d / 2)) + (id === '/tiers' ? 0.16 : 0.08);
        anchor.position.set((id === 'lamp' ? -0.33 : 0) + side * reach, 0, front * reach);
      },
      place(portrait) {
        const [x, z, yaw, scale = 1] = portrait ? tall : wide;
        root.position.set(x, 0, z);
        root.rotation.y = yaw;
        root.scale.setScalar(scale);
      },
      pose(hover, time) {
        ring.visible = hover > 0.005;
        ring.material.opacity = hover * 0.87;
        ring.scale.setScalar(0.88 + hover * (id === '/leaderboard' ? 0.35 : 0.16));
        animate(hover, time);
      },
    });
  }

  add('/dashboard', [0, -1.66, -0.035], [0.91, -4.13, -0.05, 0.84], [4.22, 1.24, 2], root => {
    const tablet = group(root, -0.48, 0.65, 0);
    tablet.rotation.x = -0.94;
    box(root, ink, [2.26, 0.12, 1.23], [-0.48, 0.08, -0.22]);
    box(root, titanium, [1.9, 0.74, 0.17], [-0.48, 0.4, -0.45]).rotation.x = -0.31;
    box(tablet, titanium, [3.26, 1.94, 0.15], [0, 0, 0], 0.08);
    box(tablet, black, [3.2, 1.89, 0.07], [0, 0, 0.056]);
    const lcd = decal(tablet, live.screen, 3.02, 1.7, [0, 0, 0.096]);
    disc(tablet, ink, 0.032, 0.009, [0, 0.896, 0.094]).rotation.x = Math.PI / 2;
    back(tablet, 0.62, [0, 0.42, -0.078]);
    box(tablet, titanium, [0.43, 0.04, 0.04], [0, -0.898, 0.091]);

    const x = 1.69;
    disc(root, ink, 0.51, 0.13, [x, 0.09, 0.19]);
    disc(root, accent, 0.47, 0.02, [x, 0.165, 0.19]);
    disc(root, black, 0.43, 0.02, [x, 0.18, 0.19]);
    const prism = group(root, x, 0.92, 0.19);
    // Glossy translucent crystal without transmission avoids a full extra render pass every frame.
    const glass = new THREE.MeshPhysicalMaterial({
      color: p.secondary,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.52,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.75,
      flatShading: true,
      depthWrite: false,
      emissive: p.secondary,
      emissiveIntensity: 0.24,
    });
    for (const direction of [-1, 1]) {
      const cap = mesh(prism, new THREE.CylinderGeometry(0.095, 0.48, 0.56, 5), glass, 0, direction * 0.28, 0, false);
      if (direction < 0) cap.rotation.z = Math.PI;
      outline(cap, '#ede2ff');
    }
    const core = mesh(prism, new THREE.OctahedronGeometry(0.28), accent, 0, 0, 0, false);
    let angle = 0;
    let lastTime = 0;
    return (hover, time) => {
      angle += (time - lastTime) * (0.35 + hover * 2);
      lastTime = time;
      lcd.material.color.setScalar(0.88 + hover * 0.42);
      prism.position.y = 0.92 + 0.33 * hover + Math.sin(time * 1.6) * 0.07;
      prism.rotation.y = angle + hover * 0.6;
      core.scale.setScalar(1 + hover * 0.14);
      glass.emissiveIntensity = 0.24 + hover * 0.28;
    };
  });

  add('/people', [-3.65, 2.05, 0.16, 0.93], [-1.55, 1.22, 0.13, 0.96], [2.2, 0.64, 1.94], root => {
    box(root, titanium, [2.03, 0.18, 1.9], [0, 0.11, 0], 0.09);
    box(root, black, [1.95, 0.095, 1.81], [0, 0.2, 0]);
    const cards = [p.secondary, '#75bfe2', p.accent, '#ede9dc'].map((color, i) => {
      const card = group(root);
      box(card, surface(color, 0.13), [1.36, 0.074, 1.67], [0, 0, 0]);
      if (i === 3) decal(card, live.roster, 1.29, 1.59, [0, 0.04, 0], true);
      return card;
    });
    const edge = box(cards[3], accent, [1.33, 0.027, 1.67], [0, -0.011, 0.003]);
    return hover => {
      cards.forEach((card, i) => {
        card.position.x = (i - 1.5) * (0.17 + hover * 0.16);
        card.position.y = 0.29 + i * 0.079 + (i === 3 ? hover * 0.45 : 0);
        card.rotation.y = (i - 1.5) * (-0.145 - hover * 0.16);
        card.rotation.x = i === 3 ? hover * 0.4 : 0;
      });
      edge.scale.setScalar(1 + 0.048 * hover);
    };
  });

  add('/random', [1.17, 1.87, -0.16], [0, 3.65, -0.14, 0.86], [2.11, 1.05, 1.74], root => {
    box(root, titanium, [2.04, 0.23, 1.64], [0, 0.14, 0], 0.11);
    box(root, ink, [1.99, 0.19, 1.59], [0, 0.2, 0], 0.08);
    box(root, velvet, [1.83, 0.045, 1.43], [0, 0.28, 0]);
    const die = mesh(root, new THREE.IcosahedronGeometry(0.62),
      new THREE.MeshPhysicalMaterial({ color: p.secondary, metalness: 0.66, roughness: 0.2, clearcoat: 1, flatShading: true }),
      -0.25, 0.8, -0.04);
    // Each non-indexed triangle samples one cell of the number atlas.
    const faces = die.geometry.clone();
    const uv = faces.getAttribute('uv');
    for (let i = 0; i < 20; i++) {
      const u = (i % 5) / 5, v = (3 - Math.floor(i / 5)) / 4;
      uv.setXY(3 * i, u, v);
      uv.setXY(3 * i + 1, u + 0.2, v);
      uv.setXY(3 * i + 2, u + 0.1, v + 0.217);
    }
    mount(die, new THREE.Mesh(faces, new THREE.MeshBasicMaterial({
      map: dieNumbers(), transparent: true, opacity: 0.86, toneMapped: false,
    }))).scale.setScalar(1.003);
    outline(die, p.accent);
    const pair = mesh(root, new THREE.IcosahedronGeometry(0.32), brass, 0.56, 0.57, 0.21);
    outline(pair, '#ffebae');
    pair.rotation.y = -0.75;
    return hover => {
      die.position.y = 0.81 + hover * 0.59;
      die.rotation.set(0.24 + 2.9 * hover, 0.15 + hover * 3.65, 0.29 + hover);
    };
  });

  add('/leaderboard', [3.69, -2.49, -0.12], [1.54, -1.32, -0.12, 0.94], [2.47, 1.98, 1.21], root => {
    const steps = [0.56, 0.85, 0.4];
    steps.forEach((h, i) => {
      const x = (i - 1) * 0.77;
      box(root, ink, [0.75, h, 0.99], [x, 0.03 + h / 2, 0]);
      box(root, brass, [0.76, 0.067, 1], [x, h + 0.047, 0]);
      box(root, brass, [0.75, 0.042, 1], [x, 0.06, 0]);
      decal(root, stamp(['2', '1', '3'][i], '#ffd589'), 0.39, 0.39, [x, h / 2 + 0.045, 0.5]);
    });
    const trophy = group(root);
    disc(trophy, brass, 0.31, 0.08, [0, 0.97, 0]);
    disc(trophy, accent, 0.29, 0.034, [0, 1.03, 0]);
    mesh(trophy, new THREE.CylinderGeometry(0.12, 0.23, 0.33, 5), brass, 0, 1.2, 0);
    const jewel = group(trophy, 0, 1.8, 0);
    jewel.rotation.x = -0.36;
    for (const [radius, z, mat] of [[0.61, 0, brass], [0.53, 0.08, ink], [0.43, 0.14, brass]] as const) {
      disc(jewel, mat, radius, 0.15, [0, 0, z], 5).rotation.x = -Math.PI / 2;
    }
    const crown = mesh(jewel, new THREE.ConeGeometry(0.4, 0.29, 5), brass, 0, 0, 0.35);
    crown.rotation.x = Math.PI / 2;
    crown.rotation.y = Math.PI;
    outline(crown, '#fff1a9');
    return hover => {
      trophy.position.y = 0.31 * hover;
      trophy.rotation.y = 0.34 * hover;
    };
  });

  add('/versus', [3.72, 0.27, -0.09, 0.88], [1.45, 1.25, -0.13], [2.48, 1.31, 1.03], root => {
    const cards = [-1, 1].map(side => {
      const holder = group(root, 0.66 * side, 0.14, 0);
      holder.rotation.y = -0.32 * side;
      box(holder, black, [1.09, 0.21, 0.56], [0, 0, 0]);
      box(holder, side < 0 ? accent : violet, [0.85, 0.027, 0.025], [0, 0, 0.28]);
      const card = group(holder);
      card.rotation.x = -0.47;
      box(card, side < 0 ? accent : violet, [1, 1.32, 0.09], [0, 0.68, 0]);
      decal(card, live.fighters[side < 0 ? 0 : 1],
        0.96, 1.28, [0, 0.68, 0.047]);
      box(card, ink, [0.9, 1.22, 0.02], [0, 0.68, -0.044]);
      back(card, 0.6, [0, 0.68, -0.057]);
      return card;
    });
    const white = new THREE.Color('#ffffff');
    const vs = group(root, 0, 0.61, 0.32);
    vs.rotation.x = -0.45;
    box(root, titanium, [0.075, 0.63, 0.08], [0, 0.33, 0.32]);
    box(vs, ink, [0.68, 0.52, 0.09], [0, 0, 0]);
    const label = decal(vs, stamp('VS', '#ffffff'), 0.61, 0.57, [0, 0, 0.048]);
    return hover => {
      cards[0].rotation.z = 0.12 - hover * 0.34;
      cards[1].rotation.z = -cards[0].rotation.z;
      label.material.color.copy(accent.color).lerp(white, 1 - hover);
      vs.scale.setScalar(1 + hover * 0.2);
    };
  });

  add('/tiers', [-3.69, -0.36, 0.14, 0.93], [-1.52, -1.32, 0.15, 0.95], [2.12, 1.35, 1.19], root => {
    const blocks = ['#6be1b0', '#72c5ff', '#b49bff', '#d7fc68'].map((color, i) => {
      const block = group(root, (1.5 - i) * 0.11, 0, (1.5 - i) * 0.13);
      box(block, surface(color, 0.12, 0.44), [1.76, 0.32, 0.85], [0, 0, 0], 0.057);
      decal(block, stamp('CBAS'[i], '#141423'), 0.32, 0.32, [-0.59, 0, 0.429]);
      box(block, ink, [0.98, 0.037, 0.018], [0.17, 0, 0.425]);
      return block;
    });
    return hover => blocks.forEach((block, i) => {
      block.position.y = 0.18 + i * 0.337 + (i + 1) * hover * 0.17;
    });
  });

  add('/achievements', [-1.3, 1.93, 0.08], [-1.9, 3.74, 0.12, 0.83], [1.99, 1.12, 1.48], root => {
    box(root, ink, [1.93, 0.32, 1.22], [0, 0.18, 0], 0.11);
    box(root, brass, [1.88, 0.045, 1.18], [0, 0.33, 0]);
    box(root, velvet, [1.8, 0.078, 1.1], [0, 0.35, 0]);
    box(root, brass, [0.24, 0.105, 0.06], [0, 0.23, 0.61]);
    const lid = group(root, 0, 0.35, -0.54);
    box(lid, ink, [1.91, 1.04, 0.16], [0, 0.5, 0], 0.08);
    box(lid, velvet, [1.78, 0.91, 0.052], [0, 0.5, 0.08]);
    decal(lid, mark, 0.59, 0.59, [0, 0.53, 0.11]);
    for (const x of [-0.67, 0.67]) rod(root, brass, 0.054, [x - 0.14, 0.38, -0.49], [x + 0.14, 0.38, -0.49]);
    const medals = [titanium, brass, surface('#e59170', 0.67)].map((metal, i) => {
      const pin = group(root, (i - 1) * 0.57, 0.48, i === 1 ? 0.12 : 0);
      disc(pin, metal, 0.28, 0.105, [0, 0, 0], 5);
      disc(pin, ink, 0.205, 0.014, [0, 0.06, 0], 5);
      disc(pin, [violet, accent, brass][i], 0.128, 0.024, [0, 0.08, 0], 5);
      pin.rotation.y = Math.PI;
      return pin;
    });
    return hover => {
      lid.rotation.x = -0.42 - hover * 0.39;
      medals[1].position.y = 0.48 + hover * 0.34;
      medals[1].rotation.set(-hover * 0.68, Math.PI, -hover * 0.37);
    };
  });

  add('/settings', [3.73, 2.29, -0.19, 0.95], [1.92, 3.78, -0.13, 0.85], [2.09, 0.77, 1.41], root => {
    box(root, ink, [1.85, 0.16, 1.16], [0, 0.1, 0]);
    box(root, titanium, [1.95, 0.24, 1.28], [0, 0.25, 0], 0.09);
    const knob = group(root, -0.39, 0.4, 0);
    disc(knob, black, 0.46, 0.084, [0, 0, 0]);
    disc(knob, ink, 0.412, 0.33, [0, 0.18, 0], 32);
    const ridges = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.26, 0.018), black, 36);
    for (let i = 0; i < ridges.count; i++) {
      const a = i * Math.PI * 2 / ridges.count;
      ridges.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.413, 0.18, Math.sin(a) * 0.413));
    }
    knob.add(ridges);
    disc(knob, black, 0.37, 0.018, [0, 0.35, 0]);
    box(knob, accent, [0.044, 0.024, 0.19], [0, 0.368, -0.26]);
    box(root, black, [0.71, 0.05, 0.37], [0.48, 0.375, -0.263]);
    for (const x of [0.29, 0.68]) {
      box(root, black, [0.35, 0.14, 0.41], [x, 0.43, 0.24]);
      box(root, x < 0.5 ? surface('#ede6de') : surface(p.secondary), [0.32, 0.14, 0.38], [x, 0.5, 0.24]);
    }
    const leds = Array.from({ length: 7 }, (_, i) =>
      box(root, accent, [0.052, 0.02, 0.19], [0.23 + i * 0.081, 0.405, -0.26]));
    return (hover, time) => {
      knob.rotation.y = 0.43 - hover * Math.PI / 4;
      leds.forEach((led, i) => {
        led.scale.z = 0.65 + Math.sin(i + time * 5) * 0.32 * hover;
        led.visible = i < 4 + Math.round(hover * 3);
      });
    };
  });

  if (admin) add('/admin', [-2.82, -2.59, 0.18, 0.93], [-1.57, -3.91, 0.2, 0.94], [1.23, 1.14, 0.9], root => {
    box(root, titanium, [1.15, 0.23, 0.76], [0, 0.14, 0]);
    box(root, ink, [1.19, 0.18, 0.78], [0, 0.22, 0]);
    box(root, accent, [0.36, 0.031, 0.02], [0, 0.22, 0.39]);
    const card = group(root);
    card.rotation.x = -0.38;
    box(card, titanium, [0.85, 1.11, 0.064], [0, 0.55, 0]);
    decal(card, adminBadge(p.accent), 0.8, 1.05, [0, 0.55, 0.035]);
    return hover => { card.position.y = 0.1 + hover * 0.37; };
  });

  const bulb = lit('#fff3cb');
  add('lamp', [-5.38, -2.37, -0.11], [-2.88, -4.8, 0, 0.74], [1.63, 2.52, 1.4], root => {
    disc(root, black, 0.82, 0.11, [0, 0.065, 0]);
    disc(root, titanium, 0.78, 0.045, [0, 0.137, 0]);
    disc(root, ink, 0.77, 0.12, [0, 0.21, 0]);
    disc(root, black, 0.25, 0.31, [0, 0.35, 0]);
    disc(root, bulb, 0.052, 0.02, [0, 0.28, 0.53]);
    const pivot: Point = [-0.51, 1.95, -0.35];
    const end: Point = [1.21, 2.54, -0.09];
    for (const z of [-0.09, 0.09]) {
      const arm = group(root, 0, 0, z);
      rod(arm, ink, 0.063, [0, 0.36, 0], pivot);
      rod(arm, ink, 0.064, pivot, end);
    }
    for (const at of [pivot, end]) {
      disc(root, ink, 0.18, 0.34, at).rotation.x = Math.PI / 2;
      disc(root, titanium, 0.088, 0.36, at).rotation.x = Math.PI / 2;
    }
    const head = group(root, ...end);
    head.rotation.set(-1.04, 0, 0.61);
    disc(head, black, 0.22, 0.46, [0, -0.23, 0]);
    disc(head, brass, 0.235, 0.08, [0, -0.35, 0]);
    mesh(head, new THREE.CylinderGeometry(0.25, 0.68, 0.61, 28), ink, 0, -0.705, 0);
    disc(head, brass, 0.686, 0.045, [0, -1.02, 0]);
    disc(head, bulb, 0.65, 0.033, [0, -1.055, 0]);
    const flare = mount(head, new THREE.Sprite(new THREE.SpriteMaterial({
      map: contact, color: '#ffd18c', blending: THREE.AdditiveBlending, depthWrite: false,
    })), 0, -1.17, 0);
    flare.scale.setScalar(2.5);
    hit(root, 'lamp', [1.54, 2.17, 1.43], [-0.15, 1.09, 0]);
    hit(root, 'lamp', [2.48, 1.05, 1.66], [1.19, 2.11, 0.25]);
    return hover => { flare.material.opacity = (p.light ? 0.18 : 0.39) + 0.25 * hover; };
  });
  return { targets, hits, bulb, update: live.update };
}
