import React, { useEffect, useRef, useState } from 'react';
import type * as THREE_TYPE from 'three';
import type { PackArtworkInfo } from './packTextures';

interface BoosterPack3DProps {
  artwork: PackArtworkInfo;
  mode: 'showcase' | 'rip';
  /** 0 to 1 progress of the horizontal top foil slice */
  tearProgress?: number;
  /** Exact highest rarity inside this pack (1 = Slate through 5 = Gold) */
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
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(64, 3);
  for (const [x, y] of [[70, 57], [116, 64], [70, 71], [64, 125], [58, 71], [12, 64], [58, 57]]) {
    ctx.lineTo(x, y);
  }
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

const foilColors = { 1: 0xa4b6cb, 2: 0x34d399, 3: 0x38bdf8, 4: 0xc084fc, 5: 0xfacc15 };

export const BoosterPack3D: React.FC<BoosterPack3DProps> = ({
  artwork,
  mode,
  tearProgress = 0,
  leakRarity = 1,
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
        renderer.toneMappingExposure = 1.04;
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
        const frameCamera = () => {
          const viewHeight = Math.max(mode === 'rip' ? 4.18 : 3.74, 2.28 / camera.aspect);
          camera.position.set(0, mode === 'rip' ? 0.17 : 0, viewHeight / (2 * Math.tan(Math.PI * 32 / 360)));
          camera.updateProjectionMatrix();
        };
        frameCamera();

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

        // Shape all six box faces from position so duplicate rim vertices stay
        // coincident through the crimp, the side pinch and the peel.
        const buildPouch = (lo: number, hi: number) => {
          const partH = PACK_H * (hi - lo);
          const geo = new THREE.BoxGeometry(PACK_W, partH, 2, 128, Math.ceil(66 * (hi - lo)), 1);
          const pos = geo.attributes.position;
          const uv = geo.attributes.uv;
          const across = new Float32Array(pos.count);
          for (let i = 0; i < pos.count; i++) {
            const u = pos.getX(i) / PACK_W + 0.5;
            const v = lo + (pos.getY(i) / partH + 0.5) * (hi - lo);
            const side = pos.getZ(i);
            const edge = Math.min(u, 1 - u);
            const seal = Math.min(v, 1 - v);
            const taper = smoothstep(0.01, 0.095, edge) * smoothstep(0.045, 0.11, seal);
            const ridge = Math.cos(2 * Math.PI * 42 * u) * (1 - smoothstep(0.032, 0.052, seal));
            const folds = Math.sin(99 * u + 32 * seal + 2 * Math.cos(28 * u)) *
              Math.exp(-Math.abs(seal - 0.067) * 25);
            const depth = 0.006 + 0.054 * taper + 0.0028 * ridge + 0.006 * folds
              + 0.003 * taper * Math.sin(11 * u + 3 * v);
            const x = pos.getX(i) * (1 - 0.012 * Math.sin(Math.PI * v));
            pos.setXYZ(i, x, (v - 0.5) * PACK_H, side * depth);
            uv.setXY(i, side > 0 ? u : 1 - u, v);
            across[i] = u;
          }
          geo.computeVertexNormals();
          return { geo, base: pos.array.slice(), across };
        };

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

        const seam = new THREE.MeshStandardMaterial({
          color: artwork.bannerId === 'featured' ? 0xeaca88 : 0xcbbaef,
          roughness: 0.46, metalness: 0.34,
        });
        const surfaces = [seam, seam, seam, seam, frontMat, backMat];
        const body = buildPouch(0, SPLIT_V);
        const strip = buildPouch(SPLIT_V, 1);
        const stripMesh = new THREE.Mesh(strip.geo, surfaces);
        packRoot.add(new THREE.Mesh(body.geo, surfaces), stripMesh);

        const stripYWorld = (SPLIT_V - 0.5) * PACK_H;

        // Gaussian distance to the finite cut segment, measured in pack units.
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
              vec2 p = (vUv - 0.5) * vec2(3.6, 1.35);
              float end = mix(-0.92, 0.92, uProgress);
              vec2 d = vec2(p.x - clamp(p.x, -0.92, end), p.y);
              float halo = exp(-dot(d, d) * 27.0);
              vec2 lip = d * vec2(15.0, p.y > 0.0 ? 12.0 : 30.0);
              float beam = exp(-dot(lip, lip));
              float core = exp(-dot(d, d) * 9600.0);
              vec2 tip = p - vec2(end, 0.0);
              float spark = exp(-dot(tip, tip) * 460.0);
              float light = halo * 0.43 + beam * 0.74 + core + spark;
              vec3 col = mix(uColor, uCoreColor, min(1.0, core + spark));
              gl_FragColor = vec4(col, min(light, 1.0) * uOpacity);
              #include <colorspace_fragment>
            }
          `,
        });
        const glowMesh = new THREE.Mesh(glowGeo, glowMat);
        glowMesh.position.set(0, stripYWorld, 0.084);
        packRoot.add(glowMesh);

        // Gentle floating rarity sparkles rising from the freshly sliced top edge
        const PARTICLE_COUNT = 24;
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
          size: 0.12,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        packRoot.add(new THREE.Points(particleGeo, particleMat));

        // Distance behind the blade drives a continuous bend. Both offset and
        // slope vanish at the cut, leaving the still-sealed portion undisturbed.
        const deformTopStrip = (peel: number) => {
          const pos = strip.geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = strip.base[i * 3];
            const y = strip.base[i * 3 + 1];
            const z = strip.base[i * 3 + 2];
            const d = Math.max(0, peel - strip.across[i]);
            const lift = smoothstep(0, 0.53, d);
            const bend = lift * (0.44 + 0.84 * Math.sin(6.4 * d - 0.9));
            const height = y - stripYWorld;
            pos.setXYZ(i,
              x + 0.25 * d * d,
              stripYWorld + 0.34 * lift + 0.09 * d * d + height * Math.cos(bend) - z * Math.sin(bend),
              0.1 * lift + height * Math.sin(bend) + z * Math.cos(bend),
            );
          }
          pos.needsUpdate = true;
          strip.geo.computeVertexNormals();
        };

        const ro = new ResizeObserver(() => {
          if (!host) return;
          const nw = host.clientWidth || 300;
          const nh = host.clientHeight || 440;
          camera.aspect = nw / nh;
          frameCamera();
          renderer.setSize(nw, nh, false);
        });
        ro.observe(host);

        const clock = new THREE.Clock();
        let currentRotX = 0;
        let currentRotY = 0;
        let lastDeformedPeel = 0;
        let detachedAt = 0;

        const animate = () => {
          if (cancelled) return;
          rafId = requestAnimationFrame(animate);
          const dt = clock.getDelta();
          const t = clock.elapsedTime;
          const damping = reducedMotion ? 1 : 1 - Math.exp(-9 * dt);
          keyLight.position.x = reducedMotion ? 2.4 : 2.4 + Math.sin(t * 1.3) * 2.1;
          fillLight.intensity = reducedMotion ? 0.95 : 0.95 + Math.sin(t * 1.6) * 0.12;
          const tear = tearRef.current;

          const flipAngle = flippedRef.current ? Math.PI : 0;
          const idleY = reducedMotion ? 0 : Math.sin(t * 1.05) * (mode === 'showcase' ? 0.18 : 0.05);
          const idleX = reducedMotion ? 0 : Math.cos(t * 0.85) * (mode === 'showcase' ? 0.04 : 0.02);

          const ptrX = !reducedMotion && mode === 'showcase' && pointerRef.current.active ? pointerRef.current.y * 0.22 : 0;
          const ptrY = !reducedMotion && mode === 'showcase' && pointerRef.current.active ? pointerRef.current.x * 0.34 : 0;

          const targetRotX = idleX + ptrX - tear * 0.04;
          const targetRotY = flipAngle + idleY + ptrY;

          currentRotX += (targetRotX - currentRotX) * damping;
          currentRotY += (targetRotY - currentRotY) * damping;

          packRoot.rotation.set(currentRotX, currentRotY, 0);
          packRoot.position.y = reducedMotion || mode === 'rip' ? 0 : Math.sin(t * 1.45) * 0.04;

          const peel = Math.max(0, Math.min(1, tear));
          if (peel !== lastDeformedPeel) {
            deformTopStrip(peel);
            if (peel === 1) detachedAt = t;
            lastDeformedPeel = peel;
          }

          if (peel === 1) {
            const fly = smoothstep(0, 0.34, t - detachedAt);
            stripMesh.rotation.z = -fly * 0.38;
            stripMesh.scale.setScalar(1 - 0.35 * fly);
            stripMesh.position.set(fly * 3.6, fly * 0.32, -fly * 0.6);
            stripMesh.visible = fly < 1;
          }

          if (peel > 0.005) {
            const primaryHex = foilColors[leakRef.current];
            glowUniforms.uColor.value.setHex(primaryHex);
            glowUniforms.uProgress.value = peel;
            glowUniforms.uOpacity.value = Math.min(1.0, 0.35 + peel * 0.72);

            const leftEdge = -PACK_W * 0.49;
            const cutWidth = PACK_W * 0.98 * peel;
            const pAttr = particleGeo.attributes.position as THREE_TYPE.BufferAttribute;
            for (let i = 0; i < PARTICLE_COUNT; i++) {
              const s = pSeeds[i];
              const age = (t * s.speed + s.phase) % 1;
              const px = leftEdge + Math.min(cutWidth, s.u * cutWidth) + Math.sin(age * 5) * s.drift;
              const py = stripYWorld + 0.04 + age * (0.43 + peel * 0.49);
              const pz = 0.08 + Math.cos(age * 4 + i) * 0.06;
              pAttr.setXYZ(i, px, py, pz);
            }
            pAttr.needsUpdate = true;
            particleMat.color.setHex(primaryHex);
            particleMat.opacity = Math.min(0.94, 0.38 + peel * 0.7);

            leakLight.color.setHex(primaryHex);
            leakLight.position.x = leftEdge + cutWidth * 0.5;
            leakLight.intensity = peel * 0.38;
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
          body.geo.dispose();
          strip.geo.dispose();
          seam.dispose();
          glowGeo.dispose();
          particleGeo.dispose();
          frontMat.dispose();
          backMat.dispose();
          glowMat.dispose();
          particleMat.dispose();
          textures.dispose();
          sparkTex.dispose();
          renderer.dispose();
          renderer.domElement.remove();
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
      className={`relative select-none drop-shadow-[0_14px_12px_rgba(0,0,0,.36)] ${className}`}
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
