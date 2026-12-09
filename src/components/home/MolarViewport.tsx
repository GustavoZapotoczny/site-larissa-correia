'use client';

import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Shadow, useGLTF } from '@react-three/drei';
import { Color, Group, MathUtils, Mesh, MeshPhysicalMaterial, OrthographicCamera } from 'three';

interface ViewportProps {
  color: string;
  onReady: (ready: boolean) => void;
}

type Rotation = { manual: number; hover: number; touchedAt: number; held: boolean };
const rotationLimit = 1.35;
const url = '/models/molar.glb';

const enamel: MeshPhysicalMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vEnamelPosition;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEnamelPosition = position;');

  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `
      #include <common>
      varying vec3 vEnamelPosition;

      float enamelHash(vec3 cell) {
        cell = fract(cell * vec3(.1031, .1030, .0973));
        cell += dot(cell, cell.yzx + 33.33);
        return fract((cell.x + cell.y) * cell.z);
      }

      float enamelGrain(vec3 position) {
        vec3 cell = floor(position);
        vec3 t = fract(position);
        t *= t * (3.0 - 2.0 * t);
        vec4 left = vec4(enamelHash(cell), enamelHash(cell + vec3(0,1,0)),
          enamelHash(cell + vec3(0,0,1)), enamelHash(cell + vec3(0,1,1)));
        vec4 right = vec4(enamelHash(cell + vec3(1,0,0)), enamelHash(cell + vec3(1,1,0)),
          enamelHash(cell + vec3(1,0,1)), enamelHash(cell + vec3(1,1,1)));
        vec4 alongX = mix(left, right, t.x);
        return mix(mix(alongX.x, alongX.y, t.y), mix(alongX.z, alongX.w, t.y), t.z);
      }
    `)
    .replace('#include <color_fragment>', `
      #include <color_fragment>
      float cervicalTone = 1.0 - smoothstep(1.15, 2.14, vEnamelPosition.y);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(.98, .948, .900), cervicalTone);
    `)
    .replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      float enamelVariation = enamelGrain(vEnamelPosition * 9.0) - .5;
      roughnessFactor = clamp(roughnessFactor + .08 * enamelVariation + .035 * cervicalTone, .17, .34);
    `)
    .replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 grainPosition = vEnamelPosition * vec3(88.0, 59.0, 88.0);
      vec3 footprint = fwidth(grainPosition);
      float fade = 1.0 - smoothstep(.65, 1.45, max(max(footprint.x, footprint.y), footprint.z));
      float relief = .00072 * enamelGrain(grainPosition);
      vec3 surfaceX = dFdx(-vViewPosition);
      vec3 surfaceY = dFdy(-vViewPosition);
      vec3 perpendicularX = cross(surfaceY, normal);
      vec3 perpendicularY = cross(normal, surfaceX);
      float determinant = dot(surfaceX, perpendicularX) * faceDirection;
      vec3 gradient = dFdx(relief) * perpendicularX + dFdy(relief) * perpendicularY;
      normal = normalize(max(abs(determinant), 1e-9) * normal - fade * sign(determinant) * gradient);
    `)
    .replace('#include <clearcoat_normal_fragment_maps>', `
      #include <clearcoat_normal_fragment_maps>
      #ifdef USE_CLEARCOAT
        clearcoatNormal = normalize(mix(clearcoatNormal, normal, .44));
      #endif
    `);
};

class RenderBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch() { this.props.onError(); }

  render() { return this.state.failed ? null : this.props.children; }
}

function Camera() {
  const { camera, size } = useThree();
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return;
    camera.position.set(.02, 4.14, 8);
    camera.lookAt(0, 1.57, 0);
    camera.zoom = Math.min(size.height / 3.49, size.width / 2.62);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Porcelain({ color, rotation, visible, onReady }: {
  color: string;
  rotation: Rotation;
  visible: boolean;
  onReady: () => void;
}) {
  const gltf = useGLTF(url, false, false);
  const mesh = gltf.scene.getObjectByProperty('type', 'Mesh');
  if (!(mesh instanceof Mesh)) throw new Error('Geometria do molar ausente');
  const material = useRef<MeshPhysicalMaterial>(null);
  const rendered = useRef<Group>(null);
  const target = useRef(new Color(color));
  const announced = useRef(false);
  const { invalidate } = useThree();

  useEffect(() => { target.current.set(color); invalidate(); }, [color, invalidate]);

  useEffect(() => {
    if (!visible) return;
    invalidate();
    const timer = window.setInterval(() => invalidate(), 40);
    return () => window.clearInterval(timer);
  }, [visible, invalidate]);

  useEffect(() => {
    if (announced.current || !visible) return;
    const frame = requestAnimationFrame(() => {
      announced.current = true;
      onReady();
    });
    return () => cancelAnimationFrame(frame);
  }, [onReady, visible]);

  useFrame(({ clock }, elapsed) => {
    if (!rendered.current || !material.current) return;
    const delta = Math.min(elapsed, .065);
    const now = performance.now();
    if (!rotation.held && now - rotation.touchedAt > 2450) {
      rotation.manual = MathUtils.damp(rotation.manual, 0, 1.75, delta);
    }
    const idle = rotation.held || now - rotation.touchedAt < 2450 ? 0 : Math.sin(clock.elapsedTime * .27) * .11;
    rendered.current.rotation.y = MathUtils.damp(
      rendered.current.rotation.y, -.16 + rotation.manual + rotation.hover + idle, 8, delta,
    );
    material.current.color.lerp(target.current, 1 - Math.exp(-7 * delta));
  });

  return (
    <group ref={rendered} rotation={[0, -.16, 0]}>
      <mesh geometry={mesh.geometry}>
        <meshPhysicalMaterial ref={material} color={target.current} roughness={.218}
          metalness={0} ior={1.49} clearcoat={.57} clearcoatRoughness={.135}
          envMapIntensity={1.15} onBeforeCompile={enamel}/>
      </mesh>
      <Shadow position={[-.48, .005, .36]} scale={[.63, .47, 1]} color="#674325" opacity={.40}/>
      <Shadow position={[.43, .005, .39]} scale={[.57, .45, 1]} color="#674325" opacity={.44}/>
      <Shadow position={[.15, .005, -.59]} scale={[.64, .55, 1]} color="#765839" opacity={.23}/>
    </group>
  );
}

function checkSupport() {
  const client = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return !(client.connection?.saveData || (client.deviceMemory && client.deviceMemory <= 2) ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2));
}

export default function MolarViewport({ color, onReady }: ViewportProps) {
  const element = useRef<HTMLDivElement>(null);
  const [eligible, setEligible] = useState(false);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const rotation = useRef<Rotation>({ manual: 0, hover: 0, touchedAt: 0, held: false });
  const gesture = useRef<{ id: number; x: number; y: number; initial: number; locked: boolean } | null>(null);
  const failure = useCallback(() => { setUnavailable(true); setReady(false); onReady(false); }, [onReady]);
  const rendered = useCallback(() => { setReady(true); onReady(true); }, [onReady]);

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    function configure() {
      if (media.matches || !checkSupport()) {
        setEligible(false);
        setReady(false);
        onReady(false);
        return;
      }
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', { powerPreference: 'low-power' });
      if (!context) { failure(); return; }
      context.getExtension('WEBGL_lose_context')?.loseContext();
      setEligible(true);
    }
    configure();
    media.addEventListener('change', configure);
    return () => media.removeEventListener('change', configure);
  }, [failure, onReady]);

  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(
      entry.isIntersecting && document.visibilityState !== 'hidden',
    ));
    observer.observe(node);
    const pageVisibility = () => {
      if (document.hidden) setVisible(false);
      else {
        const bounds = node.getBoundingClientRect();
        setVisible(bounds.top < innerHeight && bounds.bottom > 0);
      }
    };
    document.addEventListener('visibilitychange', pageVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pageVisibility);
    };
  }, []);

  useEffect(() => {
    const node = element.current;
    if (!node) return;
    node.addEventListener('webglcontextlost', failure, true);
    return () => node.removeEventListener('webglcontextlost', failure, true);
  }, [failure]);

  function rotate(yaw: number) {
    rotation.current.manual = MathUtils.clamp(yaw, -rotationLimit, rotationLimit);
    rotation.current.touchedAt = performance.now();
  }

  function end() {
    gesture.current = null;
    rotation.current.held = false;
    rotation.current.touchedAt = performance.now();
  }

  const draw = eligible && !unavailable;
  return (
    <div ref={element} className="molar-viewport" data-state={unavailable ? 'unavailable' :
      !eligible ? 'static' : ready ? 'ready' : 'loading'}
      tabIndex={ready ? 0 : undefined} role={ready ? 'group' : undefined}
      aria-label={ready ? 'Molar 3D. Arraste ou use as setas para girar. Home centraliza.' : undefined}
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return;
        event.preventDefault();
        rotate(event.key === 'Home' ? 0 : rotation.current.manual + (event.key === 'ArrowLeft' ? -.28 : .28));
      }}
      onPointerDown={(event) => {
        if (!ready || !event.isPrimary || event.button !== 0) return;
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
          initial: rotation.current.manual, locked: event.pointerType === 'mouse' };
        if (gesture.current.locked) {
          rotation.current.held = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      }}
      onPointerMove={(event) => {
        const current = gesture.current;
        if (current?.id === event.pointerId) {
          const dx = event.clientX - current.x;
          const dy = event.clientY - current.y;
          if (!current.locked) {
            if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) { end(); return; }
            if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
            current.locked = true;
            rotation.current.held = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          rotate(current.initial + dx * .012);
        } else if (event.pointerType === 'mouse') {
          const box = event.currentTarget.getBoundingClientRect();
          rotation.current.hover = ((event.clientX - box.left) / box.width - .5) * .13;
        }
      }}
      onPointerLeave={() => { rotation.current.hover = 0; if (!rotation.current.held) end(); }}
      onPointerUp={end} onPointerCancel={end}
      onLostPointerCapture={(event) => {
        // Touch implicitly captures the canvas before the drag is transferred to the wrapper.
        if (event.target === event.currentTarget) end();
      }}>
      {draw && (
        <RenderBoundary onError={failure}>
          <Canvas orthographic camera={{ near: .1, far: 50 }} dpr={[1, 1.4]}
            gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
            frameloop={visible ? 'demand' : 'never'} fallback={null} aria-hidden="true">
            <Camera/>
            <hemisphereLight args={['#fffcf8', '#cbb195', 1.13]}/>
            <directionalLight position={[3.9, 5, 2.7]} intensity={1.87} color="#fff1da"/>
            <directionalLight position={[-3, 2.4, 3]} intensity={.91} color="#fffaf2"/>
            <directionalLight position={[2, 4, -3]} intensity={.44} color="#ffe1b6"/>
            <Suspense fallback={null}>
              <Environment resolution={128} frames={1}>
                <Lightformer position={[-3.7, 3.4, 3]} target={[0, 1.65, 0]} scale={[2.25, 4, 1]} intensity={2.2} color="#fffaf1"/>
                <Lightformer form="circle" position={[3.25, 4.75, 2.1]} target={[0, 1.58, 0]} scale={[2.15, 1.28, 1]} intensity={4.4} color="#fff0d5"/>
                <Lightformer form="circle" position={[3.92, 4.32, 1.75]} target={[0, 1.6, 0]} scale={[.64, .84, 1]} intensity={3.6} color="#fff7e9"/>
                <Lightformer position={[2.55, 3.15, 3.55]} target={[0, 1.7, 0]} scale={[.94, 2.5, 1]} intensity={3.2} color="#fffbf6"/>
                <Lightformer position={[2, 4.15, -3]} target={[0, 1.5, 0]} scale={[2.5, 3.65, 1]} intensity={2.05} color="#ffe3bb"/>
                <Lightformer position={[.4, -.45, 3.5]} target={[0, .8, 0]} scale={[3.8, 1.6, 1]} intensity={.8} color="#ead1ac"/>
              </Environment>
              <Porcelain color={color} rotation={rotation.current} visible={visible} onReady={rendered}/>
              <Shadow position={[-.14, .001, -.04]} scale={[2.22, 1.43, 1]} color="#624322" opacity={.33}/>
            </Suspense>
          </Canvas>
        </RenderBoundary>
      )}
    </div>
  );
}
