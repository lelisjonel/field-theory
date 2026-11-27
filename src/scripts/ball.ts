import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { buildTextures, shadowTexture } from './textures';
import { sportById, sports, type SportId } from '../data/sports';

/** Position in viewport units: x/y from -1 (left/bottom) to 1, scale 1 ≈ 40% of the short side. */
export type BallTarget = { x: number; y: number; scale: number };

export interface BallApi {
  go(target: BallTarget): void;
  setSport(id: SportId): void;
  cycle(on: boolean): void;
  setVelocity(v: number): void;
  setPointer(x: number, y: number): void;
  drag(dx: number, dy: number): void;
  setTheme(theme: string): void;
  /** True when the screen point is over the visible ball. */
  hit(clientX: number, clientY: number): boolean;
  /** Switch to the next sport (click / tap). */
  next(): void;
}

const LOOK: Record<SportId, { roughness: number; bumpScale: number }> = {
  basketball: { roughness: 0.62, bumpScale: 3 },
  tennis: { roughness: 0.95, bumpScale: 2 },
  soccer: { roughness: 0.32, bumpScale: 2 },
  volleyball: { roughness: 0.45, bumpScale: 2 },
};

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

export async function createBall(
  canvas: HTMLCanvasElement,
  opts: { reduced: boolean; theme: string; onProgress?: (p: number) => void }
): Promise<BallApi> {
  const { reduced } = opts;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 12);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x1a1a1a, 0.8);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(-5, 6, 8);
  const rim = new THREE.DirectionalLight(sportById.basketball.accent, 4);
  rim.position.set(6, 2, -6);
  scene.add(hemi, key, rim);

  const textures = await buildTextures(renderer.capabilities.getMaxAnisotropy(), opts.onProgress);

  // group: position + scale · tilt: pointer lean · mesh: spin
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    map: textures.basketball.map,
    bumpMap: textures.basketball.bump,
    ...LOOK.basketball,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), material);
  mesh.rotation.set(0.4, -0.7, 0.2);
  tilt.add(mesh);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false })
  );
  shadow.position.set(0, -1.5, -1);
  shadow.scale.set(2.2, 0.34, 1);
  group.add(tilt, shadow);
  scene.add(group);

  const state = { x: 0, y: 0, scale: 0, pulse: 1, spin: 0 };
  const pointer = { x: 0, y: 0 };
  const dragVel = { x: 0, y: 0 };
  const view = { w: 1, h: 1, base: 1 };
  let velocity = 0;
  let current: SportId = 'basketball';
  let swap: gsap.core.Timeline | null = null;
  let cycler: gsap.core.Tween | null = null;
  let cleared = false;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    view.h = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    view.w = view.h * camera.aspect;
    view.base = Math.min(view.w, view.h) * 0.2;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function applySport(id: SportId) {
    material.map = textures[id].map;
    material.bumpMap = textures[id].bump;
    material.roughness = LOOK[id].roughness;
    material.bumpScale = LOOK[id].bumpScale;
  }

  function setSport(id: SportId) {
    if (id === current) return;
    current = id;
    swap?.kill();
    const accent = new THREE.Color(sportById[id].accent);
    if (reduced) {
      applySport(id);
      rim.color.copy(accent);
      return;
    }
    gsap.to(rim.color, { r: accent.r, g: accent.g, b: accent.b, duration: 0.8, overwrite: true });
    // Spin up and squash, swap the skin at the fastest point, then settle with a bounce
    swap = gsap
      .timeline()
      .to(state, { pulse: 0.72, spin: 16, duration: 0.32, ease: 'power2.in', onComplete: () => applySport(id) })
      .to(state, { pulse: 1, duration: 1, ease: 'elastic.out(1, 0.45)' })
      .to(state, { spin: 0, duration: 1.3, ease: 'power3.out' }, '<');
  }

  const order = sports.map((s) => s.id);
  const next = () => setSport(order[(order.indexOf(current) + 1) % order.length]);

  function cycle(on: boolean) {
    cycler?.kill();
    cycler = null;
    if (!on || reduced) return;
    const step = () => {
      next();
      cycler = gsap.delayedCall(2.4, step);
    };
    cycler = gsap.delayedCall(1.2, step);
  }

  function hit(clientX: number, clientY: number) {
    const radius = view.base * state.scale * state.pulse;
    if (radius < 0.05) return false;
    const rect = canvas.getBoundingClientRect();
    // Ball sits on the z = 0 plane, so world units map linearly to pixels there
    const px = rect.height / view.h;
    const cx = rect.left + rect.width / 2 + group.position.x * px;
    const cy = rect.top + rect.height / 2 - group.position.y * px;
    return Math.hypot(clientX - cx, clientY - cy) <= radius * px;
  }

  function setTheme(theme: string) {
    const light = theme === 'light';
    hemi.groundColor.set(light ? 0x8a847a : 0x1a1a1a);
    hemi.intensity = light ? 1 : 0.8;
    renderer.toneMappingExposure = light ? 1.05 : 1;
    (shadow.material as THREE.MeshBasicMaterial).opacity = light ? 0.9 : 0.6;
  }
  setTheme(opts.theme);

  gsap.ticker.add((time, deltaMs) => {
    const s = view.base * state.scale * state.pulse;
    if (s < 0.002) {
      if (!cleared) {
        renderer.clear();
        cleared = true;
      }
      return;
    }
    cleared = false;
    const dt = Math.min(deltaMs / 1000, 0.05);

    const scrollSpin = reduced ? 0 : THREE.MathUtils.clamp(velocity * 0.05, -4, 4);
    const idle = reduced ? 0 : 0.3;
    mesh.rotateOnWorldAxis(Y_AXIS, (idle + state.spin + scrollSpin + dragVel.y) * dt);
    mesh.rotateOnWorldAxis(X_AXIS, (scrollSpin * 0.35 + dragVel.x) * dt);
    const friction = Math.pow(0.08, dt);
    dragVel.x *= friction;
    dragVel.y *= friction;
    velocity *= 0.92;

    tilt.rotation.x += (pointer.y * 0.25 - tilt.rotation.x) * 0.06;
    tilt.rotation.y += (pointer.x * 0.35 - tilt.rotation.y) * 0.06;

    const bob = reduced ? 0 : Math.sin(time * 1.3) * 0.05;
    group.position.set((state.x * view.w) / 2, (state.y * view.h) / 2 + bob * view.base, 0);
    group.scale.setScalar(s);
    renderer.render(scene, camera);
  });

  return {
    go(t) {
      gsap.to(state, { x: t.x, y: t.y, scale: t.scale, duration: reduced ? 0 : 1.5, ease: 'expo.out', overwrite: 'auto' });
    },
    setSport,
    cycle,
    setVelocity(v) {
      velocity = v;
    },
    setPointer(x, y) {
      pointer.x = x;
      pointer.y = y;
    },
    drag(dx, dy) {
      dragVel.y += dx * 0.12;
      dragVel.x += dy * 0.12;
    },
    setTheme,
    hit,
    next() {
      // A click restarts the auto-cycle timer so it doesn't double-switch
      const cycling = !!cycler;
      next();
      if (cycling) cycle(true);
    },
  };
}
