import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarMorphScales } from '@/core/sizeEngine';
import type {
  Avatar3DConfig,
  GarmentCategory,
  GarmentItem,
  LightingPresetId,
  RunwayPoseId,
} from '@/types/wardrobe';
import { buildSculptedAvatar, type AvatarRig } from './AvatarBuilder';
import { createGarmentMeshController, type GarmentMeshController } from './GarmentMeshes';

export type CameraPresetId = 'full' | 'upper' | 'shoes' | 'back';

interface LightingSpec {
  bg: number;
  floor: number;
  keyColor: number;
  keyIntensity: number;
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  ambientIntensity: number;
}

const LIGHTING_PRESETS: Record<LightingPresetId, LightingSpec> = {
  daylight: {
    bg: 0xf4f0e8,
    floor: 0xe6dfd3,
    keyColor: 0xfffaf2,
    keyIntensity: 2.6,
    fillColor: 0xdfe9f5,
    fillIntensity: 1.1,
    rimColor: 0xffffff,
    rimIntensity: 1.4,
    ambientIntensity: 0.85,
  },
  golden: {
    bg: 0xf3e5d5,
    floor: 0xe0cbb5,
    keyColor: 0xffd2a1,
    keyIntensity: 3.0,
    fillColor: 0xffe4cc,
    fillIntensity: 1.0,
    rimColor: 0xffbe7b,
    rimIntensity: 1.7,
    ambientIntensity: 0.75,
  },
  spotlight: {
    bg: 0x171514,
    floor: 0x24211f,
    keyColor: 0xfff4e0,
    keyIntensity: 3.6,
    fillColor: 0x6f7ea3,
    fillIntensity: 0.75,
    rimColor: 0xe5c185,
    rimIntensity: 2.4,
    ambientIntensity: 0.45,
  },
  editorial: {
    bg: 0xeaecef,
    floor: 0xd9dde2,
    keyColor: 0xffffff,
    keyIntensity: 2.8,
    fillColor: 0xdbe5f0,
    fillIntensity: 1.25,
    rimColor: 0xf5f8fc,
    rimIntensity: 1.6,
    ambientIntensity: 0.9,
  },
};

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  full: { pos: [0, 1.05, 3.88], target: [0, 0.86, 0] },
  upper: { pos: [0, 1.42, 1.75], target: [0, 1.32, 0] },
  shoes: { pos: [0.65, 0.32, 1.45], target: [0, 0.22, 0] },
  back: { pos: [0, 1.05, -3.82], target: [0, 0.86, 0] },
};

export class RunwayScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private rig: AvatarRig;
  private garments: GarmentMeshController;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private ambientLight: THREE.AmbientLight;
  private plinthMat: THREE.MeshStandardMaterial;

  private clock = new THREE.Clock();
  private rafId = 0;
  private pose: RunwayPoseId;
  private elapsed = 0;
  private blinkTimer = 0;
  private blinkActive = false;
  private blinkProgress = 0;
  private desiredCamPos: THREE.Vector3 | null = null;
  private desiredTarget: THREE.Vector3 | null = null;
  private resizeObserver: ResizeObserver;
  private currentItems: Partial<Record<GarmentCategory, GarmentItem | null>> = {};
  private currentMorphs: AvatarMorphScales;

  constructor(
    container: HTMLElement,
    config: Avatar3DConfig,
    morphs: AvatarMorphScales
  ) {
    this.container = container;
    this.pose = config.pose;
    this.currentMorphs = morphs;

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
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    this.camera.position.set(0, 1.05, 3.88);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.86, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.25;
    this.controls.maxDistance = 5.2;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.addEventListener('start', () => {
      this.desiredCamPos = null;
      this.desiredTarget = null;
    });

    // Studio lights
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xfffaf2, 2.6);
    this.keyLight.position.set(2.4, 4.2, 3.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 12;
    this.keyLight.shadow.bias = -0.0004;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xdfe9f5, 1.1);
    this.fillLight.position.set(-2.4, 1.8, 1.5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xffffff, 1.4);
    this.rimLight.position.set(0, 2.6, -3.0);
    this.scene.add(this.rimLight);

    // Runway Plinth & Brass Ring
    this.plinthMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd3,
      roughness: 0.42,
      metalness: 0.08,
    });
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.84, 0.07, 48),
      this.plinthMat
    );
    plinth.position.y = -0.035;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    const brassRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.79, 0.008, 12, 64),
      new THREE.MeshStandardMaterial({
        color: 0xc5a269,
        roughness: 0.25,
        metalness: 0.85,
      })
    );
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.y = 0.002;
    this.scene.add(brassRing);

    // Build sculpted avatar & garments
    this.rig = buildSculptedAvatar(
      config.skinTone,
      config.hairColor,
      config.hairStyle,
      morphs
    );
    this.scene.add(this.rig.root);
    this.garments = createGarmentMeshController(this.rig);

    this.setLighting(config.lighting);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  public setLighting(preset: LightingPresetId) {
    const spec = LIGHTING_PRESETS[preset];
    this.scene.background = new THREE.Color(spec.bg);
    this.scene.fog = new THREE.Fog(spec.bg, 5.5, 13);
    this.plinthMat.color.setHex(spec.floor);
    this.keyLight.color.setHex(spec.keyColor);
    this.keyLight.intensity = spec.keyIntensity;
    this.fillLight.color.setHex(spec.fillColor);
    this.fillLight.intensity = spec.fillIntensity;
    this.rimLight.color.setHex(spec.rimColor);
    this.rimLight.intensity = spec.rimIntensity;
    this.ambientLight.intensity = spec.ambientIntensity;
  }

  public setPose(pose: RunwayPoseId) {
    this.pose = pose;
  }

  public setCameraPreset(preset: CameraPresetId) {
    const spec = CAMERA_PRESETS[preset];
    this.desiredCamPos = new THREE.Vector3(...spec.pos);
    this.desiredTarget = new THREE.Vector3(...spec.target);
  }

  public updateAvatarAppearance(config: Avatar3DConfig) {
    this.rig.setSkinTone(config.skinTone);
    this.rig.setHairStyle(config.hairStyle, config.hairColor);
    this.setLighting(config.lighting);
    this.setPose(config.pose);
  }

  public updateMorphs(morphs: AvatarMorphScales) {
    this.currentMorphs = morphs;
    this.rig.applyMorphs(morphs);
    this.garments.updateMorphs(morphs, this.currentItems);
  }

  public syncOutfit(items: Partial<Record<GarmentCategory, GarmentItem | null>>) {
    const categories: GarmentCategory[] = [
      'hat',
      'outerwear',
      'top',
      'bottom',
      'shoes',
      'accessory',
    ];
    for (const cat of categories) {
      const next = items[cat] ?? null;
      const prev = this.currentItems[cat] ?? null;
      if (next?.id !== prev?.id || next?.imageUrl !== prev?.imageUrl) {
        this.currentItems[cat] = next;
        this.garments.applyItem(next, cat, this.currentMorphs);
      }
    }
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

  private updateAnimation(dt: number) {
    this.elapsed += dt;

    // Gentle breathing
    const breath = 1 + Math.sin(this.elapsed * 2.1) * 0.01;
    this.rig.breathGroup.scale.set(breath, 1 + Math.sin(this.elapsed * 2.1) * 0.006, breath);

    // Pose-driven motion
    if (this.pose === 'turntable') {
      this.rig.root.rotation.y += dt * 0.55;
      this.rig.swayGroup.rotation.z = THREE.MathUtils.lerp(this.rig.swayGroup.rotation.z, 0, 0.1);
      this.rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.z, -0.11, 0.1);
      this.rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.z, 0.11, 0.1);
      this.rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftLegPivot.rotation.x, 0, 0.1);
      this.rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightLegPivot.rotation.x, 0, 0.1);
    } else if (this.pose === 'runway') {
      const stride = Math.sin(this.elapsed * 4.2);
      this.rig.leftLegPivot.rotation.x = stride * 0.24;
      this.rig.rightLegPivot.rotation.x = -stride * 0.24;
      this.rig.leftArmPivot.rotation.x = -stride * 0.18;
      this.rig.rightArmPivot.rotation.x = stride * 0.18;
      this.rig.swayGroup.rotation.z = stride * 0.032;
      this.rig.headGroup.rotation.y = Math.sin(this.elapsed * 1.4) * 0.08;
    } else if (this.pose === 'chic') {
      this.rig.swayGroup.rotation.z = THREE.MathUtils.lerp(this.rig.swayGroup.rotation.z, 0.055, 0.08);
      this.rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.z, -0.34, 0.08);
      this.rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.z, 0.14, 0.08);
      this.rig.headGroup.rotation.z = THREE.MathUtils.lerp(this.rig.headGroup.rotation.z, -0.07, 0.08);
      this.rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftLegPivot.rotation.x, 0.08, 0.08);
      this.rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightLegPivot.rotation.x, -0.05, 0.08);
    } else {
      // Natural editorial idle
      this.rig.swayGroup.rotation.z = Math.sin(this.elapsed * 1.05) * 0.018;
      this.rig.headGroup.rotation.y = Math.sin(this.elapsed * 0.7) * 0.05;
      this.rig.headGroup.rotation.z = THREE.MathUtils.lerp(this.rig.headGroup.rotation.z, 0, 0.08);
      this.rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.z, -0.11, 0.08);
      this.rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.z, 0.11, 0.08);
      this.rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.x, 0, 0.08);
      this.rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.x, 0, 0.08);
      this.rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftLegPivot.rotation.x, 0, 0.08);
      this.rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightLegPivot.rotation.x, 0, 0.08);
    }

    // Natural blinking
    if (!this.blinkActive) {
      this.blinkTimer += dt;
      if (this.blinkTimer > 3.2) {
        this.blinkActive = true;
        this.blinkTimer = 0;
        this.blinkProgress = 0;
      }
    } else {
      this.blinkProgress += dt / 0.14;
      if (this.blinkProgress >= 1) {
        this.rig.eyeGroup.scale.y = 1;
        this.blinkActive = false;
      } else {
        const y = this.blinkProgress < 0.5
          ? 1 - this.blinkProgress * 2
          : (this.blinkProgress - 0.5) * 2;
        this.rig.eyeGroup.scale.y = Math.max(0.06, y);
      }
    }

    // Smooth camera preset transitions
    if (this.desiredCamPos && this.desiredTarget) {
      this.camera.position.lerp(this.desiredCamPos, 0.1);
      this.controls.target.lerp(this.desiredTarget, 0.1);
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.02) {
        this.desiredCamPos = null;
        this.desiredTarget = null;
      }
    }
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.08);
    this.updateAnimation(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.garments.dispose();
    this.controls.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
