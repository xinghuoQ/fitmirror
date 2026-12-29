import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarMorphScales, ZoneFitStatus } from '@/core/sizeEngine';
import type { GarmentCategory, GarmentItem, LightingPresetId } from '@/types/wardrobe';
import {
  createBoneGarmentController,
  type BoneGarmentController,
} from './BoneGarmentRig';

export type Studio3DActionId = 'idle' | 'walk' | 'agree' | 'headShake';
export type Studio3DCameraId = 'full' | 'upper' | 'lower' | 'back';
export type SculptFinishId = 'porcelain' | 'obsidian' | 'champagne';
export type Studio3DViewMode = 'dressed' | 'scan';

export interface MeasurementCallout2D {
  id: 'chest' | 'waist' | 'hip';
  label: string;
  x: number;
  y: number;
  visible: boolean;
  status: ZoneFitStatus;
}

export interface Studio3DVisualOptions {
  studioView: Studio3DViewMode;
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
  coneColor: number;
  coneOpacity: number;
}

const STUDIO_THEMES: Record<LightingPresetId, StudioTheme> = {
  spotlight: {
    bg: 0x11100f,
    floor: 0x1f1c19,
    keyColor: 0xfff1dc,
    keyIntensity: 1.95,
    rimColor: 0xd9b378,
    rimIntensity: 1.75,
    coneColor: 0xd9b378,
    coneOpacity: 0.28,
  },
  daylight: {
    bg: 0xf2eee7,
    floor: 0xe4ddd2,
    keyColor: 0xfffaf2,
    keyIntensity: 1.75,
    rimColor: 0xffffff,
    rimIntensity: 1.05,
    coneColor: 0xffffff,
    coneOpacity: 0.12,
  },
  golden: {
    bg: 0xede0d0,
    floor: 0xdbc7b0,
    keyColor: 0xffd09a,
    keyIntensity: 1.9,
    rimColor: 0xffba72,
    rimIntensity: 1.35,
    coneColor: 0xffd49e,
    coneOpacity: 0.2,
  },
  editorial: {
    bg: 0x161a22,
    floor: 0x202631,
    keyColor: 0xf0f6ff,
    keyIntensity: 1.95,
    rimColor: 0x7cb6f7,
    rimIntensity: 1.75,
    coneColor: 0x7cb6f7,
    coneOpacity: 0.26,
  },
};

const SCULPT_FINISHES: Record<
  SculptFinishId,
  { body: number; joint: number; roughness: number; metalness: number }
> = {
  porcelain: { body: 0xe2dbd0, joint: 0x9d8663, roughness: 0.36, metalness: 0.08 },
  obsidian: { body: 0x242220, joint: 0xc9a56b, roughness: 0.28, metalness: 0.38 },
  champagne: { body: 0xc4aa88, joint: 0x4b4238, roughness: 0.26, metalness: 0.55 },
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
  full: { pos: [0.3, 1.04, 3.88], target: [0, 0.9, 0] },
  upper: { pos: [0.18, 1.44, 1.68], target: [0, 1.35, 0] },
  lower: { pos: [0.34, 0.58, 2.02], target: [0, 0.5, 0] },
  back: { pos: [-0.3, 1.04, -3.82], target: [0, 0.9, 0] },
};

function createStudioHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      8,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.42, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.8, 'rgba(255,255,255,0.04)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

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
  private plinthMat: THREE.MeshPhysicalMaterial;
  private spotlightConeMat: THREE.MeshBasicMaterial;

  private stageGroup = new THREE.Group();
  private guidesGroup = new THREE.Group();
  private laserSweepGroup = new THREE.Group();
  private laserSweepPhase = 0;

  private xbotRoot: THREE.Object3D | null = null;
  private xbotMixer: THREE.AnimationMixer | null = null;
  private xbotActions = new Map<Studio3DActionId, THREE.AnimationAction>();
  private xbotCurrentAction: THREE.AnimationAction | null = null;
  private xbotBodyMats: THREE.MeshStandardMaterial[] = [];
  private xbotJointMats: THREE.MeshStandardMaterial[] = [];
  private garmentRig: BoneGarmentController | null = null;
  private pendingOutfit: Partial<Record<GarmentCategory, GarmentItem | null>> = {};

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
    this.renderer.toneMappingExposure = 0.94;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.42;

    this.camera = new THREE.PerspectiveCamera(33, width / height, 0.1, 30);
    this.camera.position.set(...CAMERA_PRESETS.full.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.full.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 4.6;
    this.controls.minPolarAngle = 0.28;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.addEventListener('start', () => {
      this.desiredCamPos = null;
      this.desiredTarget = null;
    });

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.28));

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.95);
    this.keyLight.position.set(2.4, 4.2, 3.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0003;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xd9b378, 1.75);
    this.rimLight.position.set(-2.4, 2.6, -2.8);
    this.scene.add(this.rimLight);

    // Subtle Atmospheric Studio Backdrop Halo (positioned cleanly behind model — never washes out textiles!)
    const haloTex = createStudioHaloTexture();
    this.spotlightConeMat = new THREE.MeshBasicMaterial({
      color: 0xd9b378,
      map: haloTex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const backdropHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      this.spotlightConeMat
    );
    backdropHalo.position.set(0, 1.25, -1.75);
    this.scene.add(backdropHalo);

    // Architectural Clearcoat Runway Plinth + Dual Champagne Brass Inlays
    this.plinthMat = new THREE.MeshPhysicalMaterial({
      color: 0x1f1c19,
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.88, 0.055, 72),
      this.plinthMat
    );
    plinth.position.y = -0.028;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4b078,
      roughness: 0.22,
      metalness: 0.9,
    });
    [0.81, 0.54].forEach((r, idx) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, idx === 0 ? 0.005 : 0.0025, 10, 84),
        brassMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.003;
      this.scene.add(ring);
    });

    // Animated Vertical Holographic Body-Scan Laser Sweep Plane
    const scanRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.0045, 10, 72),
      new THREE.MeshBasicMaterial({
        color: 0xd6b485,
        transparent: true,
        opacity: 0.92,
      })
    );
    scanRing.rotation.x = Math.PI / 2;
    this.laserSweepGroup.add(scanRing);

    const scanDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.455, 48),
      new THREE.MeshBasicMaterial({
        color: 0xd6b485,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    scanDisc.rotation.x = -Math.PI / 2;
    this.laserSweepGroup.add(scanDisc);
    this.laserSweepGroup.visible = options.studioView === 'scan';

    this.scene.add(this.stageGroup);
    this.stageGroup.add(this.guidesGroup);
    this.stageGroup.add(this.laserSweepGroup);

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

      // Attach calibrated bone-parented PBR couture garment rig
      xbot.updateMatrixWorld(true);
      this.garmentRig = createBoneGarmentController(xbot);
      this.garmentRig.syncOutfit(this.pendingOutfit);
      this.garmentRig.setVisible(this.options.studioView === 'dressed');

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
      mat.roughness = 0.24;
      mat.metalness = 0.85;
      mat.needsUpdate = true;
    }
  }

  private playAction(actionId: Studio3DActionId, immediate = false) {
    const next = this.xbotActions.get(actionId) ?? this.xbotActions.get('idle') ?? null;
    if (!next || next === this.xbotCurrentAction) return;
    next.reset();
    next.enabled = true;
    next.setEffectiveTimeScale(actionId === 'walk' ? 0.92 : 1.0);
    next.setEffectiveWeight(1);
    next.play();
    if (this.xbotCurrentAction && !immediate) {
      this.xbotCurrentAction.crossFadeTo(next, 0.35, false);
    } else if (this.xbotCurrentAction) {
      this.xbotCurrentAction.stop();
    }
    this.xbotCurrentAction = next;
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

    const showRings = this.options.showLaserGuides && this.options.studioView === 'scan';
    if (!showRings) return;

    const s = this.morphs.shoulderScale;
    const w = this.morphs.waistScale;
    const h = this.morphs.hipScale;
    const ys = this.morphs.heightScale;

    this.guidesGroup.add(
      createHairlineRing(0.215 * s, 0.148 * s, 1.33 * ys, STATUS_HEX[this.options.zoneStatus.chest]),
      createHairlineRing(0.17 * w, 0.125 * w, 1.1 * ys, STATUS_HEX[this.options.zoneStatus.waist]),
      createHairlineRing(0.21 * h, 0.15 * h, 0.95 * ys, STATUS_HEX[this.options.zoneStatus.hip])
    );
  }

  public applyLighting(preset: LightingPresetId) {
    const theme = STUDIO_THEMES[preset];
    this.scene.background = new THREE.Color(theme.bg);
    this.scene.fog = new THREE.Fog(theme.bg, 5.5, 13.0);
    this.plinthMat.color.setHex(theme.floor);
    this.keyLight.color.setHex(theme.keyColor);
    this.keyLight.intensity = theme.keyIntensity;
    this.rimLight.color.setHex(theme.rimColor);
    this.rimLight.intensity = theme.rimIntensity;
    this.spotlightConeMat.color.setHex(theme.coneColor);
    this.spotlightConeMat.opacity = theme.coneOpacity;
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

    this.garmentRig?.setVisible(next.studioView === 'dressed');
    this.laserSweepGroup.visible = next.studioView === 'scan';
    this.rebuildMeasurementGuides();
  }

  public syncOutfit(items: Partial<Record<GarmentCategory, GarmentItem | null>>) {
    this.pendingOutfit = { ...items };
    this.garmentRig?.syncOutfit(items);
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

  /**
   * Captures a smooth WebM video clip directly from the live WebGL canvas for PPT/bidding decks.
   */
  public recordRunwayClip(durationMs = 5000): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (typeof MediaRecorder === 'undefined' || !this.renderer.domElement.captureStream) {
        reject(new Error('当前浏览器不支持 WebGL 视频录制'));
        return;
      }
      const stream = this.renderer.domElement.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 4_200_000,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        resolve(new Blob(chunks, { type: mimeType }));
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((t) => t.stop());
        reject(new Error('录制失败'));
      };

      recorder.start(200);
      window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, durationMs);
    });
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
    if (!this.options.showLaserGuides || this.options.studioView !== 'scan') {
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
        world: new THREE.Vector3(0.22 * this.morphs.shoulderScale, 1.33 * ys, 0),
        status: this.options.zoneStatus.chest,
      },
      {
        id: 'waist',
        label: '腰围',
        world: new THREE.Vector3(0.18 * this.morphs.waistScale, 1.1 * ys, 0),
        status: this.options.zoneStatus.waist,
      },
      {
        id: 'hip',
        label: '臀围',
        world: new THREE.Vector3(0.22 * this.morphs.hipScale, 0.95 * ys, 0),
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
      this.stageGroup.rotation.y += dt * 0.45;
    }

    if (this.laserSweepGroup.visible) {
      this.laserSweepPhase += dt * 1.45;
      const ys = this.morphs.heightScale;
      const sweepY = (0.9 + Math.sin(this.laserSweepPhase) * 0.84) * ys;
      this.laserSweepGroup.position.y = sweepY;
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
    this.garmentRig?.dispose();
    this.controls.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
