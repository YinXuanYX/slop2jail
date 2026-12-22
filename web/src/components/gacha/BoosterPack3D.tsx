import React, { useEffect, useRef, useState } from 'react';
import type * as THREE_TYPE from 'three';
import type { PackArtworkInfo } from './packTextures';

interface BoosterPack3DProps {
  artwork: PackArtworkInfo;
  mode: 'showcase' | 'rip';
  /** 0 to 1 progress of the horizontal top foil slice */
  tearProgress?: number;
  /** Exact highest rarity inside this pack (3 = Blue, 4 = Purple, 5 = Gold) */
  leakRarity?: 1 | 2 | 3 | 4 | 5;
  /** Reduced motion disables continuous hover/float animations */
  reducedMotion?: boolean;
  /** Allow flipping pack to inspect metallic back seam (showcase mode) */
  allowFlip?: boolean;
  className?: string;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createSparkTexture(THREE: typeof THREE_TYPE) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 54);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/**
 * Pokémon TCG Pocket–style Soft Satin 3D Booster Pack:
 * - Soft silky satin-foil finish (no harsh chrome hotspots, no inflated air bulge)
 * - Flexible S-curve curling top foil tear-strip that bends like real soft foil as you slice
 * - Pure mathematical GLSL soft luminous edge halo & rising sparkles (ZERO square edges ever!)
 * - 100% honest rarity glow color matching the highest card inside (5★ Gold, 4★ Purple, 3★ Blue)
 */
export const BoosterPack3D: React.FC<BoosterPack3DProps> = ({
  artwork,
  mode,
  tearProgress = 0,
  leakRarity = 4,
  reducedMotion = false,
  allowFlip = true,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const tearRef = useRef(tearProgress);
  const leakRef = useRef(leakRarity);
  const flippedRef = useRef(flipped);
  const pointerRef = useRef({ x: 0, y: 0, active: false });

  useEffect(() => {
    tearRef.current = tearProgress;
  }, [tearProgress]);

  useEffect(() => {
    leakRef.current = leakRarity;
  }, [leakRarity]);

  useEffect(() => {
    flippedRef.current = flipped;
  }, [flipped]);

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    let cancelled = false;
    let rafId = 0;
    let cleanupFn: (() => void) | null = null;

    void (async () => {
      try {
        const [THREE, { createBoosterPackTextures }] = await Promise.all([
          import('three'),
          import('./packTextures'),
          // Canvas text does not trigger font loading, and nothing else on the page uses this one.
          document.fonts.load('700 17px "JetBrains Mono"'),
        ]);
        if (cancelled || !host) return;

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.16;
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        const width = host.clientWidth || 300;
        const height = host.clientHeight || 440;
        renderer.setSize(width, height);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 30);
        camera.position.set(0, mode === 'rip' ? 0.24 : 0.0, mode === 'rip' ? 6.85 : 5.4);

        // Soft diffused daylight-studio lighting (gives that silky Pokémon TCG Pocket softness!)
        const hemi = new THREE.HemisphereLight(0xffffff, 0x3b3658, 1.85);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.35);
        keyLight.position.set(2.4, 3.8, 6.5);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0xe4ecff, 0.95);
        fillLight.position.set(-3.5, 1.2, 5.2);
        scene.add(fillLight);

        // Subtle soft rarity bounce light under the curling top flap
        const leakLight = new THREE.PointLight(0xfacc15, 0, 6);
        leakLight.position.set(0, 1.0, 0.5);
        scene.add(leakLight);

        const textures = createBoosterPackTextures(artwork);
        const sparkTex = createSparkTexture(THREE);

        const PACK_W = 1.86;
        const PACK_H = 3.22;
        // Matches drawSoftFoilHeader's 21% height so the "FACET" top logo rides on the curling tear strip!
        const SPLIT_V = 0.79;

        const buildSoftPouchGeometry = (vMin: number, vMax: number, isFront: boolean) => {
          const segX = 32;
          const segY = 20;
          const partH = PACK_H * (vMax - vMin);
          const geo = new THREE.PlaneGeometry(PACK_W, partH, segX, segY);
          const pos = geo.attributes.position;
          const uv = geo.attributes.uv;
          const yCenter = (vMin + vMax) * 0.5 - 0.5;

          const basePositions = new Float32Array(pos.count * 3);
          const uValues = new Float32Array(pos.count);
          const vLocalValues = new Float32Array(pos.count);

          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const yLocal = pos.getY(i);
            const uNorm = x / PACK_W + 0.5; // 0..1
            const vLocal = yLocal / partH + 0.5; // 0..1 within this part
            const vGlobal = vMin + vLocal * (vMax - vMin);

            // Subtle natural pouch taper (slightly tucked waist like a real flexible foil pack!)
            const waistTaper = 1.0 - 0.022 * Math.sin(vGlobal * Math.PI);
            const xShaped = x * waistTaper;

            // Slim flat card-stack plateau (~0.048 per side = ultra-clean, ZERO bloated air!)
            const flatX = smoothstep(0.0, 0.14, uNorm) * smoothstep(1.0, 0.86, uNorm);
            const flatY = smoothstep(0.05, 0.12, vGlobal) * smoothstep(0.95, 0.86, vGlobal);
            const zDepth = flatX * flatY * 0.048 + 0.004;

            const yShaped = yLocal + yCenter * PACK_H;
            const zShaped = isFront ? zDepth : -zDepth;

            pos.setXYZ(i, xShaped, yShaped, zShaped);
            uv.setXY(i, isFront ? uNorm : 1 - uNorm, vGlobal);

            basePositions[i * 3] = xShaped;
            basePositions[i * 3 + 1] = yShaped;
            basePositions[i * 3 + 2] = zShaped;
            uValues[i] = uNorm;
            vLocalValues[i] = vLocal;
          }

          if (!isFront) {
            const index = geo.index;
            if (index) {
              const arr = index.array as Uint16Array;
              for (let i = 0; i < arr.length; i += 3) {
                const tmp = arr[i + 1];
                arr[i + 1] = arr[i + 2];
                arr[i + 2] = tmp;
              }
              index.needsUpdate = true;
            }
          }
          geo.computeVertexNormals();
          return { geo, basePositions, uValues, vLocalValues };
        };

        // Soft silky satin foil material (NO harsh chrome mirror glare!)
        const frontMat = new THREE.MeshPhysicalMaterial({
          map: textures.frontMap,
          bumpMap: textures.bumpMap,
          bumpScale: 0.008,
          roughnessMap: textures.roughnessMap,
          roughness: 0.56,
          metalness: 0.24,
          clearcoat: 0.22,
          clearcoatRoughness: 0.45,
          sheen: 0.6,
          sheenRoughness: 0.55,
          sheenColor: new THREE.Color(artwork.bannerId === 'featured' ? 0xfff3c4 : 0xe9d5ff),
        });

        const backMat = new THREE.MeshPhysicalMaterial({
          map: textures.backMap,
          bumpMap: textures.bumpMap,
          bumpScale: 0.008,
          roughnessMap: textures.roughnessMap,
          roughness: 0.6,
          metalness: 0.24,
          clearcoat: 0.16,
          clearcoatRoughness: 0.5,
          sheen: 0.45,
          sheenRoughness: 0.6,
          sheenColor: new THREE.Color(0xffffff),
        });

        const packRoot = new THREE.Group();
        scene.add(packRoot);

        // Lower main body
        const bodyFront = buildSoftPouchGeometry(0, SPLIT_V, true);
        const bodyBack = buildSoftPouchGeometry(0, SPLIT_V, false);
        packRoot.add(new THREE.Mesh(bodyFront.geo, frontMat));
        packRoot.add(new THREE.Mesh(bodyBack.geo, backMat));

        // Flexible top foil tear-strip (vertices deform into a soft ribbon S-curve as you slice!)
        const topFront = buildSoftPouchGeometry(SPLIT_V, 1.0, true);
        const topBack = buildSoftPouchGeometry(SPLIT_V, 1.0, false);
        const stripGroup = new THREE.Group();
        stripGroup.add(new THREE.Mesh(topFront.geo, frontMat));
        stripGroup.add(new THREE.Mesh(topBack.geo, backMat));
        packRoot.add(stripGroup);

        const stripYWorld = (SPLIT_V - 0.5) * PACK_H;

        // === PURE SOFT GLSL LUMINOUS SLICE HALO (Zero box/square edges EVER!) ===
        // Soft luminous glow hugging ONLY the freshly torn slit lip — uses pure exponential Gaussian math.
        const glowGeo = new THREE.PlaneGeometry(3.6, 1.35);
        const glowUniforms = {
          uColor: { value: new THREE.Color(0xfacc15) },
          uCoreColor: { value: new THREE.Color(0xffffff) },
          uOpacity: { value: 0.0 },
          uProgress: { value: 0.0 },
        };
        const glowMat = new THREE.ShaderMaterial({
          uniforms: glowUniforms,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            uniform vec3 uCoreColor;
            uniform float uOpacity;
            uniform float uProgress;
            varying vec2 vUv;
            void main() {
              // Map the sliced pack width cleanly into the center [0.24 .. 0.76] of the wide plane
              float xStart = 0.24;
              float xEnd = mix(0.245, 0.76, clamp(uProgress, 0.0, 1.0));
              // Distance to the horizontal line segment [xStart..xEnd] at y = 0.44
              float closestX = clamp(vUv.x, xStart, xEnd);
              float dx = (vUv.x - closestX) * 2.6;
              float dy = (vUv.y - 0.44) * 2.3;

              // Pure Gaussian falloff (asymptotically 0 well before UV edges -> impossible to show a square!)
              float d2 = dx * dx + dy * dy;
              float outerHalo = exp(-d2 * 14.0) * 0.85;
              // Soft upward bloom bias above the cut lip
              float dyUp = max(0.0, vUv.y - 0.44) * 1.9;
              float dyDown = max(0.0, 0.44 - vUv.y) * 5.2;
              float dLine2 = dx * dx * 1.8 + (dyUp + dyDown) * (dyUp + dyDown);
              float ribbonGlow = exp(-dLine2 * 22.0);
              float crispCore = exp(-(dx * dx * 2.5 + dy * dy * 180.0));

              // Soft radial guard guaranteeing exact 0.0 at UV borders
              float edgeGuard = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x)
                              * smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);

              float intensity = (outerHalo * 0.55 + ribbonGlow * 0.95 + crispCore * 1.25) * edgeGuard * uOpacity;
              vec3 col = mix(uColor, uCoreColor, clamp(crispCore * 0.9 + ribbonGlow * 0.35, 0.0, 1.0));
              gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
            }
          `,
        });
        const glowMesh = new THREE.Mesh(glowGeo, glowMat);
        glowMesh.position.set(0, stripYWorld + 0.06, 0.08);
        packRoot.add(glowMesh);

        // Gentle floating rarity sparkles rising from the freshly sliced top edge
        const PARTICLE_COUNT = 14;
        const pPositions = new Float32Array(PARTICLE_COUNT * 3);
        const pSeeds = Array.from({ length: PARTICLE_COUNT }, (_, idx) => ({
          u: (idx + 0.5) / PARTICLE_COUNT,
          speed: 0.6 + (idx % 4) * 0.2,
          phase: (idx * 0.41) % 1,
          drift: (idx % 2 === 0 ? 1 : -1) * (0.04 + (idx % 3) * 0.03),
        }));
        const particleGeo = new THREE.BufferGeometry();
        particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
        const particleMat = new THREE.PointsMaterial({
          map: sparkTex,
          color: 0xfacc15,
          size: 0.17,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        packRoot.add(new THREE.Points(particleGeo, particleMat));

        // Flexible soft-foil ribbon vertex deformer for the peeling top tear strip!
        const deformTopStrip = (
          part: ReturnType<typeof buildSoftPouchGeometry>,
          peel: number,
        ) => {
          const pos = part.geo.attributes.position as THREE_TYPE.BufferAttribute;
          const base = part.basePositions;
          const uArr = part.uValues;
          const vArr = part.vLocalValues;
          const easePeel = peel * peel * (3 - 2 * peel);

          for (let i = 0; i < pos.count; i++) {
            const bx = base[i * 3];
            const by = base[i * 3 + 1];
            const bz = base[i * 3 + 2];
            const u = uArr[i]; // 0 left .. 1 right
            const v = vArr[i]; // 0 bottom of strip .. 1 top edge

            // How much of this strip has peeled open left-to-right (soft ribbon S-curl like Pocket!)
            const fromRight = 1.0 - u;
            const lift = Math.pow(fromRight, 1.25) * easePeel;
            const sWave = Math.sin(u * Math.PI * 1.45 - easePeel * 1.4) * 0.14 * easePeel;

            const dx = easePeel * 0.16 + fromRight * easePeel * 0.18;
            const dy = lift * 1.05 + easePeel * 0.14 + sWave * 0.55 + v * easePeel * 0.1;
            const dz = Math.sin(fromRight * Math.PI) * 0.28 * easePeel + v * 0.12 * easePeel;

            pos.setXYZ(i, bx + dx, by + dy, bz + dz);
          }
          pos.needsUpdate = true;
          part.geo.computeVertexNormals();
        };

        const ro = new ResizeObserver(() => {
          if (!host) return;
          const nw = host.clientWidth || 300;
          const nh = host.clientHeight || 440;
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        });
        ro.observe(host);

        const clock = new THREE.Clock();
        let currentRotX = 0;
        let currentRotY = 0;
        let lastDeformedPeel = -1;

        const animate = () => {
          if (cancelled) return;
          rafId = requestAnimationFrame(animate);
          const t = clock.getElapsedTime();
          const tear = tearRef.current;

          const flipAngle = flippedRef.current ? Math.PI : 0;
          const idleY = reducedMotion ? 0 : Math.sin(t * 1.05) * (mode === 'showcase' ? 0.18 : 0.05);
          const idleX = reducedMotion ? 0 : Math.cos(t * 0.85) * (mode === 'showcase' ? 0.04 : 0.02);

          const ptrX = pointerRef.current.active ? pointerRef.current.y * 0.22 : 0;
          const ptrY = pointerRef.current.active ? pointerRef.current.x * 0.34 : 0;

          const targetRotX = idleX + ptrX - tear * 0.04;
          const targetRotY = flipAngle + idleY + ptrY;

          currentRotX += (targetRotX - currentRotX) * 0.11;
          currentRotY += (targetRotY - currentRotY) * 0.11;

          packRoot.rotation.set(currentRotX, currentRotY, 0);
          packRoot.position.y = reducedMotion ? 0 : Math.sin(t * 1.45) * 0.04;

          const peel = Math.max(0, Math.min(1, tear));
          if (Math.abs(peel - lastDeformedPeel) > 0.002) {
            deformTopStrip(topFront, peel);
            deformTopStrip(topBack, peel);
            lastDeformedPeel = peel;
          }

          if (peel > 0.005) {
            // 100% honest 5-rarity glow color (5★ Gold | 4★ Purple | 3★ Sky Blue | 2★ Emerald | 1★ Slate)
            const primaryHex =
              leakRef.current === 5
                ? 0xfacc15
                : leakRef.current === 4
                  ? 0xc084fc
                  : leakRef.current === 3
                    ? 0x38bdf8
                    : leakRef.current === 2
                      ? 0x34d399
                      : 0xcbd5e1;
            const coreHex =
              leakRef.current === 5
                ? 0xfffef0
                : leakRef.current === 4
                  ? 0xfaf5ff
                  : leakRef.current === 3
                    ? 0xf0f9ff
                    : leakRef.current === 2
                      ? 0xecfdf5
                      : 0xf8fafc;

            glowUniforms.uColor.value.setHex(primaryHex);
            glowUniforms.uCoreColor.value.setHex(coreHex);
            glowUniforms.uProgress.value = peel;
            glowUniforms.uOpacity.value = Math.min(1.0, 0.35 + peel * 0.72);

            const leftEdge = -PACK_W * 0.46;
            const cutWidth = Math.max(0.08, PACK_W * 0.92 * peel);
            const pAttr = particleGeo.attributes.position as THREE_TYPE.BufferAttribute;
            for (let i = 0; i < PARTICLE_COUNT; i++) {
              const s = pSeeds[i];
              const age = (t * s.speed + s.phase) % 1;
              const px = leftEdge + Math.min(cutWidth, s.u * cutWidth) + Math.sin(age * 5) * s.drift;
              const py = stripYWorld + 0.04 + age * (0.45 + peel * 0.8);
              const pz = 0.08 + Math.cos(age * 4 + i) * 0.06;
              pAttr.setXYZ(i, px, py, pz);
            }
            pAttr.needsUpdate = true;
            particleMat.color.setHex(primaryHex);
            particleMat.opacity = Math.min(0.88, peel * 0.95);

            leakLight.color.setHex(primaryHex);
            leakLight.position.x = leftEdge + cutWidth * 0.5;
            leakLight.intensity = peel * 4.5;
          } else {
            glowUniforms.uOpacity.value = 0;
            particleMat.opacity = 0;
            leakLight.intensity = 0;
          }

          renderer.render(scene, camera);
        };

        animate();

        cleanupFn = () => {
          ro.disconnect();
          bodyFront.geo.dispose();
          bodyBack.geo.dispose();
          topFront.geo.dispose();
          topBack.geo.dispose();
          glowGeo.dispose();
          particleGeo.dispose();
          frontMat.dispose();
          backMat.dispose();
          glowMat.dispose();
          particleMat.dispose();
          textures.dispose();
          sparkTex.dispose();
          renderer.dispose();
        };
      } catch {
        if (!cancelled) setWebglFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      cleanupFn?.();
    };
  }, [artwork, mode, reducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current = { x: nx, y: ny, active: true };
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
  };

  const isGold = artwork.bannerId === 'featured';

  if (webglFailed) {
    return (
      <div
        className={`relative flex items-center justify-center select-none ${className}`}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div
          className={`relative w-[220px] h-[360px] rounded-2xl overflow-hidden border shadow-2xl flex flex-col justify-between ${
            isGold
              ? 'border-amber-300/65 bg-gradient-to-br from-[#614215] via-[#3c2d19] to-[#2e2438]'
              : 'border-violet-300/65 bg-gradient-to-br from-[#5d35a8] via-[#3d2870] to-[#28204d]'
          }`}
        >
          <div className="h-14 w-full border-b-2 border-white/80 flex items-center justify-center font-display text-lg font-black tracking-tight text-white bg-black/15">
            FACET
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-4 text-center gap-2">
            <div
              className={`h-24 w-24 rounded-2xl border-2 flex items-center justify-center font-display text-3xl font-extrabold text-white ${
                isGold ? 'border-amber-200 bg-amber-400/20' : 'border-violet-200 bg-violet-400/20'
              }`}
            >
              {artwork.featuredInitials.slice(0, 2).toUpperCase()}
            </div>
            <div className="font-display text-lg font-extrabold tracking-tight text-white">
              {artwork.bannerTitle}
            </div>
            <div className="text-[11px] font-mono-score text-white/85">
              {artwork.featuredName}
              {artwork.featuredOverall !== undefined ? ` · ${artwork.featuredOverall.toFixed(1)} PTS` : ''}
            </div>
          </div>
          <div className="h-7 w-full bg-black/20" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative select-none ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={() => {
        if (mode === 'showcase' && allowFlip) {
          setFlipped((f) => !f);
        }
      }}
      title={mode === 'showcase' && allowFlip ? 'Click to flip pack' : undefined}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {mode === 'showcase' && allowFlip && (
        <span className="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 text-sm whitespace-nowrap text-[var(--facet-text-muted)]">
          {flipped ? 'Tap to show front' : 'Tap to flip it over'}
        </span>
      )}
    </div>
  );
};
