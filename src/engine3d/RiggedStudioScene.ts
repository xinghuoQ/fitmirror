import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarMorphScales, ZoneFitStatus } from '@/core/sizeEngine';
import type { GarmentCategory, GarmentItem, LightingPresetId } from '@/types/wardrobe';

export type Studio3DActionId = 'idle' | 'walk' | 'agree' | 'headShake';
export type Studio3DCameraId = 'full' | 'upper' | 'lower' | 'back';
export type SculptFinishId = 'porcelain' | 'obsidian' | 'champagne';

export interface MeasurementCallout2D {
  id: 'chest' | 'waist' | 'hip';
  label: string;
  x: number;
  y: number;
  visible: boolean;
  status: ZoneFitStatus;
}

export interface Studio3DVisualOptions {
  action: Studio3DActionId;
  lighting: LightingPresetId;
  sculptFinish: SculptFinishId;
  autoSpin: boolean;
  showLaserGuides: boolean;
  zoneStatus: {
    chest: ZoneFitStatus;
    waist: ZoneFitStatus;
    hip: ZoneFitStatus;
  };
}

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
    bg: 0x161412,
    floor: 0x24201d,
    keyColor: 0xfff4e4,
    keyIntensity: 2.9,
    rimColor: 0xd8b47c,
    rimIntensity: 2.2,
  },
  daylight: {
    bg: 0xf2eee7,
    floor: 0xe4ddd2,
    keyColor: 0xfffaf2,
    keyIntensity: 2.4,
    rimColor: 0xffffff,
    rimIntensity: 1.4,
  },
  golden: {
    bg: 0xeee1d2,
    floor: 0xddc9b2,
    keyColor: 0xffd09a,
    keyIntensity: 2.7,
    rimColor: 0xffba72,
    rimIntensity: 1.8,
  },
  editorial: {
    bg: 0x1d2128,
    floor: 0x282e38,
    keyColor: 0xf2f7ff,
    keyIntensity: 2.7,
    rimColor: 0x7ab4f5,
    rimIntensity: 2.0,
  },
};

const SCULPT_FINISHES: Record<
  SculptFinishId,
  { body: number; joint: number; roughness: number; metalness: number }
> = {
  porcelain: { body: 0xf0ebe3, joint: 0x9d8663, roughness: 0.3, metalness: 0.1 },
  obsidian: { body: 0x262422, joint: 0xc9a56b, roughness: 0.28, metalness: 0.35 },
  champagne: { body: 0xcbb393, joint: 0x4b4238, roughness: 0.25, metalness: 0.55 },
};

const STATUS_HEX: Record<ZoneFitStatus, number> = {
  ideal: 0x10b981,
  snug: 0xe0603e,
  roomy: 0x3b82f6,
};

const CAMERA_PRESETS: Record<
  Studio3DCameraId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  full: { pos: [0.28, 1.02, 4.05], target: [0, 0.88, 0] },
  upper: { pos: [0.16, 1.42, 1.72], target: [0, 1.34, 0] },
  lower: { pos: [0.35, 0.56, 2.05], target: [0, 0.48, 0] },
  back: { pos: [-0.28, 1.02, -3.95], target: [0, 0.88, 0] },
};

function createHairlineRing(
  rx: number,
  rz: number,
  y: number,
  colorHex: number
): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  const segs = 72;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.88,
  });
  return new THREE.LineLoop(geo, mat);
}

export class RiggedStudioScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private plinthMat: THREE.MeshStandardMaterial;

  private stageGroup = new THREE.Group();
  private guidesGroup = new THREE.Group();

  private xbotRoot: THREE.Object3D | null = null;
  private xbotMixer: THREE.AnimationMixer | null = null;
  private xbotActions = new Map<Studio3DActionId, THREE.AnimationAction>();
  private xbotCurrentAction: THREE.AnimationAction | null = null;
  private xbotBodyMats: THREE.MeshStandardMaterial[] = [];
  private xbotJointMats: THREE.MeshStandardMaterial[] = [];

  private options: Studio3DVisualOptions;
  private morphs: AvatarMorphScales;
  private onCalloutsUpdate?: (callouts: MeasurementCallout2D[]) => void;
  private onLoaded?: () => void;

  private clock = new THREE.Clock();
  private rafId = 0;
  private desiredCamPos: THREE.Vector3 | null = null;
  private desiredTarget: THREE.Vector3 | null = null;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(
    container: HTMLElement,
    morphs: AvatarMorphScales,
    options: Studio3DVisualOptions,
    callbacks?: {
      onLoaded?: () => void;
      onCalloutsUpdate?: (callouts: MeasurementCallout2D[]) => void;
    }
  ) {
    this.container = container;
    this.morphs = morphs;
    this.options = options;
    this.onLoaded = callbacks?.onLoaded;
    this.onCalloutsUpdate = callbacks?.onCalloutsUpdate;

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
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;

    this.camera = new THREE.PerspectiveCamera(33, width / height, 0.1, 30);
    this.camera.position.set(...CAMERA_PRESETS.full.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.full.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 4.6;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.addEventListener('start', () => {
      this.desiredCamPos = null;
      this.desiredTarget = null;
    });

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));

    this.keyLight = new THREE.DirectionalLight(0xfff4e4, 2.9);
    this.keyLight.position.set(2.3, 4.2, 3.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0003;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xd8b47c, 2.2);
    this.rimLight.position.set(-2.2, 2.5, -2.8);
    this.scene.add(this.rimLight);

    // Sleek Architectural Runway Plinth
    this.plinthMat = new THREE.MeshStandardMaterial({
      color: 0x24201d,
      roughness: 0.36,
      metalness: 0.16,
    });
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.82, 0.055, 64),
      this.plinthMat
    );
    plinth.position.y = -0.028;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc8a46b,
      roughness: 0.24,
      metalness: 0.88,
    });
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.77, 0.0045, 10, 72),
      brassMat
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.003;
    this.scene.add(outerRing);

    this.scene.add(this.stageGroup);
    this.stageGroup.add(this.guidesGroup);

    this.applyLighting(options.lighting);
    this.rebuildMeasurementGuides();
    void this.loadModels();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.animate();
  }

  private async loadModels() {
    const loader = new GLTFLoader();
    try {
      const xbotGltf = await loader.loadAsync('./assets/3d/Xbot.glb');
      if (this.disposed) return;

      const xbot = xbotGltf.scene;
      xbot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m instanceof THREE.MeshStandardMaterial) {
              if (m.name.toLowerCase().includes('joint')) {
                this.xbotJointMats.push(m);
              } else {
                this.xbotBodyMats.push(m);
              }
            }
          });
        }
      });
      this.xbotRoot = xbot;
      this.stageGroup.add(xbot);

      this.xbotMixer = new THREE.AnimationMixer(xbot);
      const wanted: Studio3DActionId[] = ['idle', 'walk', 'agree', 'headShake'];
      for (const name of wanted) {
        const clip = xbotGltf.animations.find((c) => c.name === name);
        if (clip) {
          this.xbotActions.set(name, this.xbotMixer.clipAction(clip));
        }
      }

      this.applySculptFinish(this.options.sculptFinish);
      this.applyMorphs(this.morphs);
      this.playAction(this.options.action, true);
      this.onLoaded?.();
    } catch {
      this.onLoaded?.();
    }
  }

  private applySculptFinish(finish: SculptFinishId) {
    const spec = SCULPT_FINISHES[finish];
    for (const mat of this.xbotBodyMats) {
      mat.color.setHex(spec.body);
      mat.roughness = spec.roughness;
      mat.metalness = spec.metalness;
      mat.needsUpdate = true;
    }
    for (const mat of this.xbotJointMats) {
      mat.color.setHex(spec.joint);
      mat.roughness = 0.25;
      mat.metalness = 0.85;
      mat.needsUpdate = true;
    }
  }

  private playAction(actionId: Studio3DActionId, immediate = false) {
    const swap = (
      map: Map<Studio3DActionId, THREE.AnimationAction>,
      current: THREE.AnimationAction | null
    ): THREE.AnimationAction | null => {
      const next = map.get(actionId) ?? map.get('idle') ?? null;
      if (!next || next === current) return current;
      next.reset();
      next.enabled = true;
      next.setEffectiveTimeScale(actionId === 'walk' ? 0.92 : 1.0);
      next.setEffectiveWeight(1);
      next.play();
      if (current && !immediate) {
        current.crossFadeTo(next, 0.35, false);
      } else if (current) {
        current.stop();
      }
      return next;
    };

    this.xbotCurrentAction = swap(this.xbotActions, this.xbotCurrentAction);
  }

  private rebuildMeasurementGuides() {
    while (this.guidesGroup.children.length > 0) {
      const c = this.guidesGroup.children[0]!;
      this.guidesGroup.remove(c);
      if (c instanceof THREE.LineLoop) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
    }

    if (!this.options.showLaserGuides) return;

    const s = this.morphs.shoulderScale;
    const w = this.morphs.waistScale;
    const h = this.morphs.hipScale;
    const ys = this.morphs.heightScale;

    this.guidesGroup.add(
      createHairlineRing(0.21 * s, 0.145 * s, 1.32 * ys, STATUS_HEX[this.options.zoneStatus.chest]),
      createHairlineRing(0.165 * w, 0.12 * w, 1.08 * ys, STATUS_HEX[this.options.zoneStatus.waist]),
      createHairlineRing(0.205 * h, 0.145 * h, 0.93 * ys, STATUS_HEX[this.options.zoneStatus.hip])
    );
  }

  public applyLighting(preset: LightingPresetId) {
    const theme = STUDIO_THEMES[preset];
    this.scene.background = new THREE.Color(theme.bg);
    this.scene.fog = new THREE.Fog(theme.bg, 5.4, 12.5);
    this.plinthMat.color.setHex(theme.floor);
    this.keyLight.color.setHex(theme.keyColor);
    this.keyLight.intensity = theme.keyIntensity;
    this.rimLight.color.setHex(theme.rimColor);
    this.rimLight.intensity = theme.rimIntensity;
  }

  public applyMorphs(morphs: AvatarMorphScales) {
    this.morphs = morphs;
    const avgXZ = (morphs.shoulderScale + morphs.waistScale + morphs.hipScale) / 3;
    if (this.xbotRoot) {
      this.xbotRoot.scale.set(avgXZ, morphs.heightScale, avgXZ * 0.98);
    }
    this.rebuildMeasurementGuides();
  }

  public updateOptions(next: Studio3DVisualOptions) {
    const prevAction = this.options.action;
    const prevFinish = this.options.sculptFinish;
    const prevLighting = this.options.lighting;
    this.options = next;

    if (next.lighting !== prevLighting) this.applyLighting(next.lighting);
    if (next.sculptFinish !== prevFinish) this.applySculptFinish(next.sculptFinish);
    if (next.action !== prevAction) this.playAction(next.action);
    this.rebuildMeasurementGuides();
  }

  public syncOutfit(_items: Partial<Record<GarmentCategory, GarmentItem | null>>) {
    // Reserved for multi-mesh PBR texture mapping in Phase 2 custom rigged garment assets
  }

  public setCameraPreset(preset: Studio3DCameraId) {
    const spec = CAMERA_PRESETS[preset];
    this.desiredCamPos = new THREE.Vector3(...spec.pos);
    this.desiredTarget = new THREE.Vector3(...spec.target);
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

  private emitProjectedCallouts() {
    if (!this.onCalloutsUpdate) return;
    if (!this.options.showLaserGuides) {
      this.onCalloutsUpdate([]);
      return;
    }

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const ys = this.morphs.heightScale;
    const points: Array<{
      id: 'chest' | 'waist' | 'hip';
      label: string;
      world: THREE.Vector3;
      status: ZoneFitStatus;
    }> = [
      {
        id: 'chest',
        label: '胸围',
        world: new THREE.Vector3(0.22 * this.morphs.shoulderScale, 1.32 * ys, 0),
        status: this.options.zoneStatus.chest,
      },
      {
        id: 'waist',
        label: '腰围',
        world: new THREE.Vector3(0.18 * this.morphs.waistScale, 1.08 * ys, 0),
        status: this.options.zoneStatus.waist,
      },
      {
        id: 'hip',
        label: '臀围',
        world: new THREE.Vector3(0.22 * this.morphs.hipScale, 0.93 * ys, 0),
        status: this.options.zoneStatus.hip,
      },
    ];

    const callouts: MeasurementCallout2D[] = points.map((pt) => {
      const worldPos = pt.world.clone().applyMatrix4(this.stageGroup.matrixWorld);
      const ndc = worldPos.project(this.camera);
      return {
        id: pt.id,
        label: pt.label,
        x: (ndc.x * 0.5 + 0.5) * width,
        y: (-ndc.y * 0.5 + 0.5) * height,
        visible: ndc.z < 1 && ndc.z > -1,
        status: pt.status,
      };
    });

    this.onCalloutsUpdate(callouts);
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.08);

    this.xbotMixer?.update(dt);

    if (this.options.autoSpin) {
      this.stageGroup.rotation.y += dt * 0.42;
    }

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
    this.emitProjectedCallouts();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
