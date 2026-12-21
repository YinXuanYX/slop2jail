import React, { useEffect, useRef, useState } from 'react';
import type { PackArtworkInfo } from './packTextures';

interface BoosterPack3DProps {
  artwork: PackArtworkInfo;
  mode: 'showcase' | 'rip';
  /** 0 to 1 progress of the horizontal top foil slice */
  tearProgress?: number;
  /** Rarity glow leaking out when sliced (3 | 4 | 5) */
  leakRarity?: 3 | 4 | 5;
  /** Reduced motion disables continuous hover/float animations */
  reducedMotion?: boolean;
  /** Allow flipping pack to inspect metallic back seam (showcase mode) */
  allowFlip?: boolean;
  className?: string;
}

/**
 * Real Three.js 3D Metallic Foil Booster Pack modeled after Pokémon TCG Pocket:
 * - Curved pillowed pouch geometry pinched flat at the top & bottom crimped seals
 * - Separate top foil tear strip that physically peels & flies away as tearProgress rises
 * - Procedural high-res metallic foil artwork, bump crimping, and specular sheen
 * - Automatically falls back to an embossed CSS 3D foil pack if WebGL is unavailable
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
        ]);
        if (cancelled || !host) return;

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.28;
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
        const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
        camera.position.set(0, 0, mode === 'rip' ? 5.15 : 5.35);

        // Studio 3-point metallic foil lighting (crisp Pocket specular highlights)
        const ambient = new THREE.AmbientLight(0xdbe4ff, 1.35);
        scene.add(ambient);

        const keyLight = new THREE.DirectionalLight(0xffffff, 2.75);
        keyLight.position.set(3.2, 4.4, 5.2);
        scene.add(keyLight);

        const rimColor = artwork.bannerId === 'featured' ? 0xfacc15 : 0xb29aff;
        const rimLight = new THREE.PointLight(rimColor, 6.0, 14);
        rimLight.position.set(-3.2, 1.4, 3.0);
        scene.add(rimLight);

        const sweepLight = new THREE.PointLight(0xffffff, 4.4, 12);
        sweepLight.position.set(2.4, -1.8, 3.4);
        scene.add(sweepLight);

        // Internal rarity light beam that intensifies as the pack rips open
        const leakLight = new THREE.PointLight(0xfacc15, 0, 8);
        leakLight.position.set(0, 1.18, 0.65);
        scene.add(leakLight);

        const textures = createBoosterPackTextures(artwork);

        // Helper to build curved pillowed booster geometry for a vertical slice [vMin..vMax]
        const buildPouchPart = (
          packW: number,
          packH: number,
          vMin: number,
          vMax: number,
          isFront: boolean,
        ) => {
          const segX = 24;
          const segY = 20;
          const partH = packH * (vMax - vMin);
          const geo = new THREE.PlaneGeometry(packW, partH, segX, segY);
          const pos = geo.attributes.position;
          const uv = geo.attributes.uv;

          const yCenter = (vMin + vMax) * 0.5 - 0.5;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const yLocal = pos.getY(i);
            const uNorm = x / packW + 0.5; // 0..1
            const vGlobal = vMin + ((yLocal / partH) + 0.5) * (vMax - vMin); // 0 bottom .. 1 top

            // Real booster pouch profile: flat crimped bands at top/bottom, gently puffed belly in center
            const crimpMask =
              vGlobal < 0.1 || vGlobal > 0.895
                ? 0.0
                : Math.sin(((vGlobal - 0.1) / 0.795) * Math.PI);
            const archX = Math.sin(uNorm * Math.PI);
            const bulge = Math.pow(archX, 0.72) * Math.pow(Math.max(0, crimpMask), 0.58) * 0.21;

            // Slight serrated zig-zag teeth along extreme top and bottom edges
            const edgeWave =
              vGlobal > 0.992 || vGlobal < 0.008 ? Math.sin(uNorm * Math.PI * 36) * 0.016 : 0;

            pos.setY(i, yLocal + yCenter * packH + edgeWave);
            pos.setZ(i, isFront ? bulge + 0.012 : -(bulge + 0.012));

            // Map UVs cleanly to full pack texture
            uv.setXY(i, isFront ? uNorm : 1 - uNorm, vGlobal);
          }

          if (!isFront) {
            // Flip winding order for back face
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
          return geo;
        };

        const PACK_W = 1.88;
        const PACK_H = 3.24;
        const SPLIT_V = 0.885; // Where the perforated top tear strip separates

        const frontMat = new THREE.MeshPhysicalMaterial({
          map: textures.frontMap,
          bumpMap: textures.bumpMap,
          bumpScale: 0.025,
          roughnessMap: textures.roughnessMap,
          roughness: 0.28,
          metalness: 0.74,
          clearcoat: 0.85,
          clearcoatRoughness: 0.18,
          reflectivity: 0.95,
        });

        const backMat = new THREE.MeshPhysicalMaterial({
          map: textures.backMap,
          bumpMap: textures.bumpMap,
          bumpScale: 0.022,
          roughnessMap: textures.roughnessMap,
          roughness: 0.34,
          metalness: 0.78,
          clearcoat: 0.65,
          clearcoatRoughness: 0.22,
        });

        const packRoot = new THREE.Group();
        scene.add(packRoot);

        // Main lower body of the booster pack
        const bodyGroup = new THREE.Group();
        const bodyFrontGeo = buildPouchPart(PACK_W, PACK_H, 0, SPLIT_V, true);
        const bodyBackGeo = buildPouchPart(PACK_W, PACK_H, 0, SPLIT_V, false);
        bodyGroup.add(new THREE.Mesh(bodyFrontGeo, frontMat));
        bodyGroup.add(new THREE.Mesh(bodyBackGeo, backMat));
        packRoot.add(bodyGroup);

        // Peeling top foil tear-strip (anchored near right edge so slicing left->right peels it up!)
        const stripPivot = new THREE.Group();
        const stripYWorld = (SPLIT_V - 0.5) * PACK_H;
        stripPivot.position.set(PACK_W * 0.48, stripYWorld, 0);
        packRoot.add(stripPivot);

        const stripHolder = new THREE.Group();
        stripHolder.position.set(-PACK_W * 0.48, -stripYWorld, 0);
        stripPivot.add(stripHolder);

        const topFrontGeo = buildPouchPart(PACK_W, PACK_H, SPLIT_V, 1.0, true);
        const topBackGeo = buildPouchPart(PACK_W, PACK_H, SPLIT_V, 1.0, false);
        stripHolder.add(new THREE.Mesh(topFrontGeo, frontMat));
        stripHolder.add(new THREE.Mesh(topBackGeo, backMat));

        // Glowing light seam mesh inside the cut line
        const seamGeo = new THREE.PlaneGeometry(PACK_W * 0.94, 0.14);
        const seamMat = new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const seamMesh = new THREE.Mesh(seamGeo, seamMat);
        seamMesh.position.set(0, stripYWorld + 0.02, 0.14);
        packRoot.add(seamMesh);

        // Resize observer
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

        const animate = () => {
          if (cancelled) return;
          rafId = requestAnimationFrame(animate);
          const t = clock.getElapsedTime();
          const tear = tearRef.current;

          // Target orientation from pointer + subtle Pocket idle sway
          const flipAngle = flippedRef.current ? Math.PI : 0;
          const idleY = reducedMotion ? 0 : Math.sin(t * 1.15) * (mode === 'showcase' ? 0.22 : 0.09);
          const idleX = reducedMotion ? 0 : Math.cos(t * 0.95) * (mode === 'showcase' ? 0.06 : 0.03);

          const ptrX = pointerRef.current.active ? pointerRef.current.y * 0.28 : 0;
          const ptrY = pointerRef.current.active ? pointerRef.current.x * 0.42 : 0;

          const targetRotX = idleX + ptrX - tear * 0.08;
          const targetRotY = flipAngle + idleY + ptrY;

          currentRotX += (targetRotX - currentRotX) * 0.11;
          currentRotY += (targetRotY - currentRotY) * 0.11;

          packRoot.rotation.set(currentRotX, currentRotY, 0);
          packRoot.position.y = reducedMotion ? 0 : Math.sin(t * 1.65) * 0.055;

          // Sweep specular highlight light dynamically across metallic foil
          sweepLight.position.x = Math.sin(t * 1.3 + currentRotY * 2.2) * 3.4;
          sweepLight.position.y = Math.cos(t * 1.1) * 2.2;

          // Animate the top foil tear-strip peeling & lifting off as user slices!
          if (tear > 0.005) {
            const peel = Math.min(1, tear);
            stripPivot.rotation.z = peel * 0.72;
            stripPivot.rotation.x = -peel * 0.55;
            stripPivot.position.y = stripYWorld + peel * 0.52;
            stripPivot.position.x = PACK_W * 0.48 + peel * 0.35;

            const hex =
              leakRef.current === 5 ? 0xfacc15 : leakRef.current === 4 ? 0xc084fc : 0x60a5fa;
            seamMat.color.setHex(hex);
            seamMat.opacity = Math.min(0.95, peel * 1.15);
            seamMesh.scale.set(0.25 + peel * 0.95, 0.6 + peel * 2.4, 1);

            leakLight.color.setHex(hex);
            leakLight.intensity = peel * 12;
          } else {
            stripPivot.rotation.set(0, 0, 0);
            stripPivot.position.set(PACK_W * 0.48, stripYWorld, 0);
            seamMat.opacity = 0;
            leakLight.intensity = 0;
          }

          renderer.render(scene, camera);
        };

        animate();

        cleanupFn = () => {
          ro.disconnect();
          bodyFrontGeo.dispose();
          bodyBackGeo.dispose();
          topFrontGeo.dispose();
          topBackGeo.dispose();
          seamGeo.dispose();
          frontMat.dispose();
          backMat.dispose();
          seamMat.dispose();
          textures.dispose();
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
    // High-craft CSS 3D fallback metallic booster pack
    return (
      <div
        className={`relative flex items-center justify-center select-none ${className}`}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div
          className={`relative w-[220px] h-[360px] rounded-2xl overflow-hidden border-2 shadow-2xl flex flex-col justify-between ${
            isGold
              ? 'border-amber-300/70 bg-gradient-to-br from-[#2b200a] via-[#13111c] to-[#231b0b]'
              : 'border-violet-300/70 bg-gradient-to-br from-[#1f173c] via-[#101428] to-[#1a1333]'
          }`}
        >
          <div
            className="h-9 w-full border-b border-white/25"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 4px, rgba(0,0,0,0.3) 4px 8px)',
            }}
          />
          <div className="flex-1 flex flex-col items-center justify-center px-4 text-center gap-2">
            <div
              className={`h-24 w-24 rounded-2xl border-2 flex items-center justify-center font-display text-3xl font-extrabold text-white ${
                isGold ? 'border-amber-300 bg-amber-500/20' : 'border-violet-300 bg-violet-500/20'
              }`}
            >
              {artwork.featuredInitials.slice(0, 2).toUpperCase()}
            </div>
            <div className="font-display text-lg font-extrabold tracking-tight text-white">
              {artwork.bannerTitle}
            </div>
            <div className="text-[11px] font-mono-score text-amber-200/90">
              {artwork.featuredName}
              {artwork.featuredOverall !== undefined ? ` · ${artwork.featuredOverall.toFixed(1)} PTS` : ''}
            </div>
          </div>
          <div
            className="h-8 w-full border-t border-white/25"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 4px, rgba(0,0,0,0.3) 4px 8px)',
            }}
          />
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
        <span className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 border border-white/15 px-3 py-0.5 text-[10px] font-mono-score text-white/75 backdrop-blur-sm">
          {flipped ? 'Tap to show front' : 'Move to tilt · Tap to flip'}
        </span>
      )}
    </div>
  );
};
