import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ROOF_MATERIALS, type RoofMaterialKey } from '../../lib/rainwiseMath';
import { useLanguage } from '../../context/LanguageContext';
import { useThemePalette, type ThemeRuntimePalette } from '../../lib/theme';
import {
  createContactShadowTexture,
  createCourtyardGridTexture,
  createRoofBumpTexture,
} from './proceduralTextures';

export type CameraPreset = 'overview' | 'roof' | 'first_flush' | 'tank';

export interface RainwiseSceneProps {
  roofMaterial?: RoofMaterialKey;
  rainIntensity?: number; // 0.1 to 1.0
  tankFillRatio?: number; // 0.08 to 0.95
  roofLengthM?: number;
  roofWidthM?: number;
  showControlsDock?: boolean;
  controlledPreset?: CameraPreset;
  onRoofMaterialChange?: (mat: RoofMaterialKey) => void;
  className?: string;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { label: string; position: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: 'Overview', position: [6.8, 4.4, 7.2], target: [0.3, 1.35, 0] },
  roof: { label: 'Catchment Roof', position: [4.2, 5.2, 4.8], target: [-0.4, 2.3, 0] },
  first_flush: { label: 'First-Flush', position: [3.3, 2.1, 3.6], target: [1.55, 1.35, 0.95] },
  tank: { label: 'Cistern Tank', position: [5.4, 2.5, 4.2], target: [2.55, 1.1, 0.1] },
};

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function hasWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

// Pre-allocated scratch helpers outside animation loop (Zero GC)
const _dummy = new THREE.Object3D();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function StudioEnvironmentSetup() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
}

function CameraRig({
  preset,
  controlsRef,
  activeTransitionRef,
  isSoftwareGl,
  reducedMotion,
}: {
  preset: CameraPreset;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  activeTransitionRef: React.MutableRefObject<boolean>;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
}) {
  const { camera } = useThree();

  useEffect(() => {
    activeTransitionRef.current = true;
    if (reducedMotion && controlsRef.current) {
      const cfg = CAMERA_PRESETS[preset];
      camera.position.set(...cfg.position);
      controlsRef.current.target.set(...cfg.target);
      controlsRef.current.update();
      activeTransitionRef.current = false;
    }
  }, [preset, camera, controlsRef, activeTransitionRef, reducedMotion]);

  useFrame((_state, delta) => {
    const controls = controlsRef.current;
    if (!controls || !activeTransitionRef.current) return;

    const cfg = CAMERA_PRESETS[preset];
    _targetPos.set(...cfg.position);
    _targetLook.set(...cfg.target);

    const lambda = isSoftwareGl ? 10 : 5.5;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, lambda, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, lambda, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, lambda, delta);

    controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, lambda, delta);
    controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, lambda, delta);
    controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, lambda, delta);
    controls.update();

    if (
      camera.position.distanceToSquared(_targetPos) < 0.002 &&
      controls.target.distanceToSquared(_targetLook) < 0.002
    ) {
      activeTransitionRef.current = false;
    }
  });

  return null;
}

function RainParticles({
  intensity,
  isSoftwareGl,
  reducedMotion,
  rainColor,
}: {
  intensity: number;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  rainColor: string;
}) {
  const count = isSoftwareGl ? 110 : 240;
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const particles = useMemo(() => {
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push({
        x: ((i * 37) % 100) / 10 - 5 + (Math.sin(i * 1.7) * 0.4),
        y: ((i * 53) % 70) / 10 + 0.5,
        z: ((i * 29) % 80) / 10 - 4 + (Math.cos(i * 2.1) * 0.4),
        speed: 4.5 + (i % 7) * 0.55,
      });
    }
    return items;
  }, [count]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    particles.forEach((p, idx) => {
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, 0, -0.08);
      _dummy.scale.set(1, 0.7 + intensity * 0.8, 1);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [particles, intensity]);

  useFrame((_state, delta) => {
    if (reducedMotion || !meshRef.current) return;
    const mesh = meshRef.current;
    const speedFactor = 0.6 + intensity * 1.1;
    const dt = Math.min(delta, 0.05);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.y -= p.speed * speedFactor * dt;
      p.x -= 0.35 * dt;
      if (p.y < 0.05) {
        p.y = 6.8;
        p.x = ((i * 37) % 100) / 10 - 5;
      }
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, 0, -0.08);
      _dummy.scale.set(1, 0.7 + intensity * 0.85, 1);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <cylinderGeometry args={[0.011, 0.011, 0.24, 5]} />
      <meshBasicMaterial color={rainColor} transparent opacity={0.42 + intensity * 0.35} depthWrite={false} />
    </instancedMesh>
  );
}

function CatchmentArchitecture({
  roofMaterial,
  tankFillRatio,
  roofLengthM,
  roofWidthM,
  reducedMotion,
  palette,
}: {
  roofMaterial: RoofMaterialKey;
  tankFillRatio: number;
  roofLengthM: number;
  roofWidthM: number;
  reducedMotion: boolean;
  palette: ThemeRuntimePalette;
}) {
  const { gl } = useThree();
  const maxAniso = useMemo(() => Math.min(gl.capabilities.getMaxAnisotropy(), 8), [gl]);
  const waterMeshRef = useRef<THREE.Mesh>(null);
  const waterGlowRef = useRef<THREE.PointLight>(null);
  const flowPulseRef = useRef<THREE.Mesh>(null);

  const matSpec = ROOF_MATERIALS[roofMaterial] || ROOF_MATERIALS.metal_sheet;

  const roofBumpTex = useMemo(
    () => createRoofBumpTexture(roofMaterial, maxAniso),
    [roofMaterial, maxAniso],
  );
  const shadowTex = useMemo(() => createContactShadowTexture(), []);
  const gridTex = useMemo(
    () => createCourtyardGridTexture(maxAniso, palette.sceneGroundFill, palette.sceneGroundGrid),
    [maxAniso, palette.sceneGroundFill, palette.sceneGroundGrid],
  );

  useEffect(() => {
    return () => {
      roofBumpTex.dispose();
    };
  }, [roofBumpTex]);

  useEffect(() => {
    return () => {
      gridTex.dispose();
    };
  }, [gridTex]);

  useEffect(() => {
    return () => {
      shadowTex.dispose();
    };
  }, [shadowTex]);

  const aspect = THREE.MathUtils.clamp(roofLengthM / Math.max(roofWidthM, 1), 0.75, 1.45);
  const houseWidth = 2.8 * aspect;
  const houseDepth = 2.5;

  const tankShellGeometry = useMemo(() => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.84, 0.0),
      new THREE.Vector2(0.86, 0.08),
      new THREE.Vector2(0.86, 0.52),
      new THREE.Vector2(0.89, 0.56),
      new THREE.Vector2(0.86, 0.60),
      new THREE.Vector2(0.86, 1.05),
      new THREE.Vector2(0.89, 1.09),
      new THREE.Vector2(0.86, 1.13),
      new THREE.Vector2(0.86, 1.62),
      new THREE.Vector2(0.89, 1.66),
      new THREE.Vector2(0.85, 1.72),
      new THREE.Vector2(0.76, 1.92),
      new THREE.Vector2(0.32, 2.02),
      new THREE.Vector2(0.32, 2.12),
      new THREE.Vector2(0.01, 2.12),
    ];
    const geo = new THREE.LatheGeometry(pts, 36);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const pipeGeometry = useMemo(() => {
    const xEdge = houseWidth / 2 + 0.16;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xEdge, 2.12, 1.05),
      new THREE.Vector3(xEdge + 0.18, 2.02, 1.05),
      new THREE.Vector3(xEdge + 0.22, 1.45, 0.96),
      new THREE.Vector3(2.05, 1.45, 0.55),
      new THREE.Vector3(2.55, 1.88, 0.15),
    ]);
    return new THREE.TubeGeometry(curve, 36, 0.055, 12, false);
  }, [houseWidth]);

  useEffect(() => {
    return () => {
      tankShellGeometry.dispose();
      pipeGeometry.dispose();
    };
  }, [tankShellGeometry, pipeGeometry]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetScaleY = THREE.MathUtils.clamp(tankFillRatio, 0.06, 0.94);

    if (waterMeshRef.current) {
      const curr = waterMeshRef.current.scale.y;
      const next = reducedMotion
        ? targetScaleY
        : THREE.MathUtils.damp(curr, targetScaleY, 4.2, dt);
      waterMeshRef.current.scale.y = next;
      waterMeshRef.current.position.y = 0.06 + (1.62 * next) / 2;
    }

    if (waterGlowRef.current) {
      waterGlowRef.current.intensity = (palette.isDark ? 1.1 : 0.4) + targetScaleY * 1.1;
    }

    if (flowPulseRef.current && !reducedMotion) {
      const t = state.clock.getElapsedTime();
      flowPulseRef.current.position.y = 1.12 + Math.sin(t * 2.4) * 0.06;
    }
  });

  const roofSlopeHeight = 0.72;
  const roofOverhang = 0.24;
  const halfW = houseWidth / 2 + roofOverhang;
  const halfD = houseDepth / 2 + roofOverhang;

  const roofPrismGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-halfW, 0);
    shape.lineTo(0, roofSlopeHeight);
    shape.lineTo(halfW, 0);
    shape.lineTo(halfW, 0.11);
    shape.lineTo(0, roofSlopeHeight + 0.11);
    shape.lineTo(-halfW, 0.11);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: halfD * 2,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -halfD);
    geo.computeVertexNormals();
    return geo;
  }, [halfW, halfD]);

  useEffect(() => {
    return () => roofPrismGeo.dispose();
  }, [roofPrismGeo]);

  return (
    <group position={[0, 0, 0]}>
      {/* Courtyard Ground Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.4, -0.02, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial map={gridTex} roughness={0.92} metalness={0.05} />
      </mesh>

      {/* Contact Shadow Grounding under Pavilion & Cistern */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.6, 0.005, 0]}>
        <planeGeometry args={[8.5, 6.2]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={palette.isDark ? 0.62 : 0.45} />
      </mesh>

      {/* Foundation Plinth */}
      <mesh position={[-0.35, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[houseWidth + 0.5, 0.16, houseDepth + 0.5]} />
        <meshStandardMaterial color={palette.scenePlinth} roughness={0.88} metalness={0.08} />
      </mesh>

      {/* Main Architectural Pavilion Body */}
      <group position={[-0.35, 0.16, 0]}>
        {/* Primary Walls */}
        <mesh position={[0, 0.98, 0]} castShadow receiveShadow>
          <boxGeometry args={[houseWidth, 1.96, houseDepth]} />
          <meshStandardMaterial color={palette.sceneWall} roughness={0.78} metalness={0.05} />
        </mesh>

        {/* Architectural Accent Vertical Louvers */}
        {[-0.85, -0.55, 0.55, 0.85].map((xOff, idx) => (
          <mesh key={idx} position={[xOff, 0.98, houseDepth / 2 + 0.03]} castShadow>
            <boxGeometry args={[0.07, 1.72, 0.06]} />
            <meshStandardMaterial color={palette.sceneLouver} roughness={0.48} metalness={0.45} />
          </mesh>
        ))}

        {/* Front Recessed Glazed Window */}
        <mesh position={[0, 1.0, houseDepth / 2 + 0.015]}>
          <boxGeometry args={[0.92, 1.18, 0.04]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive={palette.isDark ? '#1e1b4b' : '#0284c7'}
            emissiveIntensity={palette.isDark ? 0.65 : 0.2}
            roughness={0.12}
            metalness={0.1}
            clearcoat={1.0}
            transparent
            opacity={0.82}
          />
        </mesh>

        {/* Window Frame Trim */}
        <mesh position={[0, 1.0, houseDepth / 2 + 0.02]}>
          <boxGeometry args={[1.0, 0.06, 0.06]} />
          <meshStandardMaterial color="#475569" roughness={0.35} metalness={0.7} />
        </mesh>

        {/* Dynamic Catchment Roof Assembly */}
        <mesh position={[0, 1.96, 0]} geometry={roofPrismGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color={matSpec.colorHex}
            bumpMap={roofBumpTex}
            bumpScale={0.035}
            roughness={matSpec.roughness}
            metalness={matSpec.metalness}
          />
        </mesh>

        {/* Ridge Cap */}
        <mesh position={[0, 1.96 + roofSlopeHeight + 0.13, 0]} castShadow>
          <boxGeometry args={[0.16, 0.08, halfD * 2 + 0.08]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.28} metalness={0.82} />
        </mesh>

        {/* Eaves Catchment Gutter */}
        <mesh position={[halfW - 0.04, 1.93, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.075, halfD * 2 + 0.04, 14, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.85} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Downspout & First-Flush Diverter Assembly */}
      <group>
        <mesh geometry={pipeGeometry} castShadow>
          <meshStandardMaterial color="#94a3b8" roughness={0.32} metalness={0.78} />
        </mesh>

        <mesh position={[houseWidth / 2 - 0.12, 0.84, 0.96]} castShadow>
          <cylinderGeometry args={[0.075, 0.075, 1.28, 16]} />
          <meshStandardMaterial color={palette.sceneLouver} roughness={0.42} metalness={0.55} />
        </mesh>

        <mesh position={[houseWidth / 2 - 0.12, 0.24, 0.96]} castShadow>
          <cylinderGeometry args={[0.095, 0.095, 0.12, 16]} />
          <meshStandardMaterial color="#d97706" roughness={0.28} metalness={0.88} />
        </mesh>

        <mesh ref={flowPulseRef} position={[houseWidth / 2 - 0.12, 1.12, 0.96]}>
          <torusGeometry args={[0.085, 0.015, 8, 20]} />
          <meshStandardMaterial
            color={palette.sceneWater}
            emissive={palette.sceneWaterEmissive}
            emissiveIntensity={0.65}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* Storage Cistern Tank Assembly */}
      <group position={[2.55, 0, 0]}>
        <mesh position={[0, 0.03, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.02, 1.06, 0.06, 32]} />
          <meshStandardMaterial color={palette.scenePlinth} roughness={0.9} metalness={0.05} />
        </mesh>

        <mesh ref={waterMeshRef} position={[0, 0.87, 0]}>
          <cylinderGeometry args={[0.78, 0.78, 1.62, 28]} />
          <meshPhysicalMaterial
            color={palette.sceneWater}
            emissive={palette.sceneWaterEmissive}
            emissiveIntensity={palette.isDark ? 0.42 : 0.2}
            roughness={0.14}
            metalness={0.05}
            transparent
            opacity={0.82}
          />
        </mesh>

        <pointLight ref={waterGlowRef} position={[0, 0.9, 0]} color={palette.sceneWater} distance={4.5} intensity={1.2} />

        <mesh position={[0, 0.06, 0]} geometry={tankShellGeometry} renderOrder={2} castShadow>
          <meshPhysicalMaterial
            color={palette.isDark ? '#cbd5e1' : '#f8fafc'}
            roughness={0.24}
            metalness={0.12}
            clearcoat={0.85}
            transparent
            opacity={palette.isDark ? 0.34 : 0.42}
            depthWrite={false}
          />
        </mesh>

        {[0.58, 1.11, 1.68].map((yPos, idx) => (
          <mesh key={idx} position={[0, yPos, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.885, 0.018, 10, 36]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.24} metalness={0.88} />
          </mesh>
        ))}

        <mesh position={[0, 2.18, 0]} castShadow>
          <cylinderGeometry args={[0.35, 0.35, 0.08, 24]} />
          <meshStandardMaterial color={palette.sceneStrainer} roughness={0.38} metalness={0.65} />
        </mesh>

        <mesh position={[0.91, 0.92, 0.15]}>
          <cylinderGeometry args={[0.025, 0.025, 1.5, 10]} />
          <meshStandardMaterial color={palette.sceneWater} transparent opacity={0.75} roughness={0.15} />
        </mesh>
        <mesh position={[0, 0.25, 0.91]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.18, 12]} />
          <meshStandardMaterial color="#d97706" roughness={0.28} metalness={0.88} />
        </mesh>
      </group>
    </group>
  );
}

function StaticSvgFallback({
  roofMaterial,
  tankFillRatio,
  palette,
}: {
  roofMaterial: RoofMaterialKey;
  tankFillRatio: number;
  palette: ThemeRuntimePalette;
}) {
  const mat = ROOF_MATERIALS[roofMaterial] || ROOF_MATERIALS.metal_sheet;
  const fillPct = Math.round(THREE.MathUtils.clamp(tankFillRatio, 0.08, 0.95) * 100);
  return (
    <div
      className="relative flex h-full w-full items-center justify-center p-6"
      style={{ backgroundColor: palette.sceneBg }}
    >
      <svg
        viewBox="0 0 640 360"
        className="h-full max-h-[340px] w-full max-w-[600px]"
        role="img"
        aria-label="Rainwater catchment system cross-section diagram"
      >
        <defs>
          <linearGradient id="tankWaterGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.chartBarPrimary} stopOpacity="0.88" />
            <stop offset="100%" stopColor={palette.chartBarSecondary} stopOpacity="0.88" />
          </linearGradient>
        </defs>
        <rect x="20" y="310" width="600" height="8" rx="4" fill={palette.scenePlinth} />
        <rect
          x="90"
          y="155"
          width="210"
          height="155"
          rx="4"
          fill={palette.sceneSvgCard}
          stroke={palette.sceneSvgStroke}
          strokeWidth="2"
        />
        <rect
          x="160"
          y="195"
          width="70"
          height="75"
          rx="3"
          fill={palette.sceneBg}
          stroke={palette.chartBarPrimary}
          strokeOpacity="0.65"
        />
        <polygon points="70,160 195,88 320,160" fill={mat.colorHex} stroke={palette.sceneSvgStroke} strokeWidth="2" />
        <path
          d="M 316 160 L 348 160 L 348 255 M 348 188 L 430 188 L 430 158"
          fill="none"
          stroke={palette.sceneSvgStroke}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="348" cy="255" r="8" fill="#D97706" />
        <rect
          x="415"
          y="150"
          width="125"
          height="160"
          rx="14"
          fill={palette.sceneSvgCard}
          stroke={palette.sceneSvgStroke}
          strokeWidth="2.5"
        />
        <rect
          x="420"
          y={155 + (150 * (100 - fillPct)) / 100}
          width="115"
          height={(150 * fillPct) / 100}
          rx="10"
          fill="url(#tankWaterGrad)"
        />
        <text x="195" y="140" textAnchor="middle" fill={palette.sceneSvgText} fontSize="12" fontFamily="Plus Jakarta Sans">
          {mat.label} ({Math.round(mat.runoff_coefficient * 100)}% runoff)
        </text>
        <text x="477" y="138" textAnchor="middle" fill={palette.chartBarPrimary} fontSize="12" fontFamily="JetBrains Mono">
          Cistern {fillPct}%
        </text>
      </svg>
    </div>
  );
}

export function RainwiseScene({
  roofMaterial = 'metal_sheet',
  rainIntensity = 0.65,
  tankFillRatio = 0.62,
  roofLengthM = 12,
  roofWidthM = 9,
  showControlsDock = true,
  controlledPreset,
  onRoofMaterialChange,
  className = '',
}: RainwiseSceneProps) {
  const { t } = useLanguage();
  const palette = useThemePalette();
  const [preset, setPreset] = useState<CameraPreset>(controlledPreset ?? 'overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const activeTransitionRef = useRef<boolean>(false);

  useEffect(() => {
    if (controlledPreset) {
      setPreset(controlledPreset);
    }
  }, [controlledPreset]);

  const webglAvailable = useMemo(() => hasWebGLSupport(), []);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  if (!webglAvailable || contextLost) {
    return (
      <div
        className={`relative overflow-hidden rounded-xl border border-[var(--rw-border)] ${className}`}
        style={{ backgroundColor: palette.sceneBg }}
      >
        <StaticSvgFallback roofMaterial={roofMaterial} tankFillRatio={tankFillRatio} palette={palette} />
        {contextLost && (
          <div className="absolute bottom-3 left-3 rounded-lg bg-[var(--rw-overlay)] px-3 py-1.5 text-xs text-[var(--rw-text)] border border-[var(--rw-border-strong)]">
            {t.scene3d.fallbackNotice}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[var(--rw-border)] ${className}`}
      style={{ backgroundColor: palette.sceneBg }}
    >
      <Canvas
        shadows={!isSoftwareGl}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: palette.isDark ? 1.1 : 1.0,
        }}
        camera={{ position: CAMERA_PRESETS.overview.position, fov: 42, near: 0.1, far: 80 }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          const canvasEl = gl.domElement;
          canvasEl.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvasEl.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <color attach="background" args={[palette.sceneBg]} />
        <fogExp2 attach="fog" args={[palette.sceneFog, palette.isDark ? 0.042 : 0.028]} />

        <StudioEnvironmentSetup />

        {/* 3-Point Studio & Atmospheric Lighting */}
        <hemisphereLight args={[palette.sceneHemiSky, palette.sceneHemiGround, palette.isDark ? 0.75 : 1.05]} />
        <directionalLight
          position={[6, 9, 5]}
          intensity={palette.isDark ? 1.65 : 1.4}
          color="#fff7ed"
          castShadow={!isSoftwareGl}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-6}
          shadow-camera-right={6}
          shadow-camera-top={6}
          shadow-camera-bottom={-6}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
        />
        <directionalLight position={[-5, 4, -6]} intensity={0.75} color={palette.sceneFillLight} />

        <CatchmentArchitecture
          roofMaterial={roofMaterial}
          tankFillRatio={tankFillRatio}
          roofLengthM={roofLengthM}
          roofWidthM={roofWidthM}
          reducedMotion={reducedMotion}
          palette={palette}
        />

        <RainParticles
          intensity={rainIntensity}
          isSoftwareGl={isSoftwareGl}
          reducedMotion={reducedMotion}
          rainColor={palette.sceneRain}
        />

        <OrbitControls
          ref={controlsRef}
          enableDamping={!isSoftwareGl}
          dampingFactor={0.06}
          enablePan={false}
          minDistance={3.2}
          maxDistance={14}
          maxPolarAngle={Math.PI / 2 - 0.06}
          autoRotate={!reducedMotion && !isSoftwareGl}
          autoRotateSpeed={0.35}
          onStart={() => {
            activeTransitionRef.current = false;
          }}
        />

        <CameraRig
          preset={preset}
          controlsRef={controlsRef}
          activeTransitionRef={activeTransitionRef}
          isSoftwareGl={isSoftwareGl}
          reducedMotion={reducedMotion}
        />
      </Canvas>

      {/* Collapsible Bottom Control Dock */}
      {showControlsDock && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex flex-col items-center px-3">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="pointer-events-auto mb-1.5 rounded-md border border-[var(--rw-border-strong)] bg-[var(--rw-overlay)] px-2.5 py-1 text-[11px] font-medium text-[var(--rw-text)] transition-colors hover:border-[var(--rw-accent)] hover:text-[var(--rw-accent-soft)] whitespace-nowrap"
          >
            {dockCollapsed ? t.scene3d.showControls : t.scene3d.hideControls}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[var(--rw-border-strong)] bg-[var(--rw-overlay)] px-3 py-2 shadow-xl max-w-[94%]">
              <div className="flex items-center gap-1" role="group" aria-label="3D Camera Viewpoints">
                {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreset(key)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      preset === key
                        ? 'bg-[var(--rw-accent-tint)] text-[var(--rw-accent-soft)] border border-[var(--rw-accent-border)] font-semibold'
                        : 'text-[var(--rw-text-body)] hover:bg-[var(--rw-surface-sub)] border border-transparent'
                    }`}
                  >
                    {t.scene3d.presets[key]}
                  </button>
                ))}
              </div>

              {onRoofMaterialChange && (
                <>
                  <span className="h-4 w-px bg-[var(--rw-border-strong)]" aria-hidden="true" />
                  <label className="flex items-center gap-2 text-xs text-[var(--rw-text-body)]">
                    <span className="whitespace-nowrap">{t.scene3d.roofFinish}</span>
                    <select
                      value={roofMaterial}
                      onChange={(e) => onRoofMaterialChange(e.target.value as RoofMaterialKey)}
                      className="rounded-md border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-2 py-1 text-xs text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                    >
                      {(Object.keys(ROOF_MATERIALS) as RoofMaterialKey[]).map((key) => (
                        <option key={key} value={key}>
                          {t.common.roofMaterials[key].label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
