import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarMorphScales } from '@/core/sizeEngine';
import type { LightingPresetId } from '@/types/wardrobe';
import {
  createParametricMannequin,
  type FitHeatmapState,
  type ParametricMannequinRig,
} from './ParametricMannequin';

export type CameraPresetId = 'full' | 'chest' | 'waist' | 'back';

interface StudioTheme {
  bg: number;
  floor: number;
  keyColor: number;
  keyIntensity: number;
  rimColor: number;
  rimIntensity: number;
}

const STUDIO_THEMES: Record<LightingPresetId, StudioTheme> = {
  spotlight: {
    bg: 0x151311,
    floor: 0x221f1c,
    keyColor: 0xfff3df,
    keyIntensity: 3.1,
    rimColor: 0xd8b276,
    rimIntensity: 2.5,
  },
  daylight: {
    bg: 0xf4f0e8,
    floor: 0xe6dfd3,
    keyColor: 0xfffaf2,
    keyIntensity: 2.5,
    rimColor: 0xffffff,
    rimIntensity: 1.5,
  },
  golden: {
    bg: 0xefe3d4,
    floor: 0xdecbb4,
    keyColor: 0xffd09c,
    keyIntensity: 2.8,
    rimColor: 0xffb970,
    rimIntensity: 1.9,
  },
  editorial: {
    bg: 0x1e2229,
    floor: 0x292f38,
    keyColor: 0xf3f7ff,
    keyIntensity: 2.9,
    rimColor: 0x7cb3f5,
    rimIntensity: 2.1,
  },
};

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  full: { pos: [0.35, 1.12, 3.25], target: [0, 0.96, 0] },
  chest: { pos: [0.18, 1.38, 1.62], target: [0, 1.32, 0] },
  waist: { pos: [0.22, 1.04, 1.65], target: [0, 1.02, 0] },
  back: { pos: [-0.35, 1.12, -3.2], target: [0, 0.96, 0] },
};

export class RunwayScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private mannequin: ParametricMannequinRig;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private plinthMat: THREE.MeshStandardMaterial;

  private clock = new THREE.Clock();
  private rafId = 0;
  private elapsed = 0;
  private autoSpin = true;
  private desiredCamPos: THREE.Vector3 | null = null;
  private desiredTarget: THREE.Vector3 | null = null;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    morphs: AvatarMorphScales,
    visualState: FitHeatmapState,
    lighting: LightingPresetId
  ) {
    this.container = container;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    this.camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 30);
    this.camera.position.set(...CAMERA_PRESETS.full.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.full.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.15;
    this.controls.maxDistance = 4.8;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.addEventListener('start', () => {
      this.desiredCamPos = null;
      this.desiredTarget = null;
    });

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));

    this.keyLight = new THREE.DirectionalLight(0xfff3df, 3.1);
    this.keyLight.position.set(2.4, 4.0, 3.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0003;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xd8b276, 2.5);
    this.rimLight.position.set(-2.2, 2.6, -2.8);
    this.scene.add(this.rimLight);

    // Architectural studio pedestal with concentric brass calibration rings
    this.plinthMat = new THREE.MeshStandardMaterial({
      color: 0x221f1c,
      roughness: 0.35,
      metalness: 0.15,
    });
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.82, 0.06, 64),
      this.plinthMat
    );
    plinth.position.y = -0.03;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    const brassRingMat = new THREE.MeshStandardMaterial({
      color: 0xc8a46b,
      roughness: 0.22,
      metalness: 0.88,
    });
    [0.77, 0.52].forEach((r) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.005, 12, 72), brassRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.003;
      this.scene.add(ring);
    });

    this.mannequin = createParametricMannequin(morphs, visualState);
    this.scene.add(this.mannequin.root);

    this.setLighting(lighting);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.animate();
  }

  public setLighting(preset: LightingPresetId) {
    const theme = STUDIO_THEMES[preset];
    this.scene.background = new THREE.Color(theme.bg);
    this.scene.fog = new THREE.Fog(theme.bg, 5.2, 12);
    this.plinthMat.color.setHex(theme.floor);
    this.keyLight.color.setHex(theme.keyColor);
    this.keyLight.intensity = theme.keyIntensity;
    this.rimLight.color.setHex(theme.rimColor);
    this.rimLight.intensity = theme.rimIntensity;
  }

  public setAutoSpin(enabled: boolean) {
    this.autoSpin = enabled;
  }

  public setCameraPreset(preset: CameraPresetId) {
    const spec = CAMERA_PRESETS[preset];
    this.desiredCamPos = new THREE.Vector3(...spec.pos);
    this.desiredTarget = new THREE.Vector3(...spec.target);
  }

  public updateMorphs(morphs: AvatarMorphScales) {
    this.mannequin.applyMorphs(morphs);
  }

  public updateVisualState(state: FitHeatmapState) {
    this.mannequin.applyVisualState(state);
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png', 0.95);
  }

  private handleResize() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.08);
    this.elapsed += dt;

    this.mannequin.updateAnimation(this.elapsed, this.autoSpin, dt);

    if (this.desiredCamPos && this.desiredTarget) {
      this.camera.position.lerp(this.desiredCamPos, 0.1);
      this.controls.target.lerp(this.desiredTarget, 0.1);
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.015) {
        this.desiredCamPos = null;
        this.desiredTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.mannequin.dispose();
    this.controls.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
