import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SplatCloudData, SplatSourceFormat } from '@/core/splatParser';

export type SplatRenderMode = 'splat' | 'points' | 'depth';
export type SplatCameraPreset = 'front' | 'closeup' | 'side' | 'back';

export interface SplatTelemetry {
  splatCount: number;
  sourceFormat: SplatSourceFormat;
  fps: number;
  sortMs: number;
  label: string;
}

export interface GaussianSplatOptions {
  renderMode: SplatRenderMode;
  splatScale: number;
  alphaCutoff: number;
  flipY: boolean;
  autoSpin: boolean;
  backgroundHex: number;
}

const VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec3 aCenter;
attribute vec3 aCovA;
attribute vec3 aCovB;
attribute vec4 aColor;

uniform vec2 uViewport;
uniform float uSplatScale;
uniform int uRenderMode;
uniform float uNearRef;
uniform float uFarRef;

varying vec2 vLocalPos;
varying vec4 vColor;
varying float vNormDepth;

void main() {
  vec4 cam = modelViewMatrix * vec4(aCenter, 1.0);
  float tz = -cam.z;
  if (tz < 0.08) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  vec4 clipCenter = projectionMatrix * cam;
  if (abs(clipCenter.x) > clipCenter.w * 1.4 || abs(clipCenter.y) > clipCenter.w * 1.4) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  vec2 majorAxis;
  vec2 minorAxis;

  if (uRenderMode == 1) {
    // High-density Gaussian Centroid Point Cloud Inspection Mode
    float ptPx = clamp(2.8 * uSplatScale, 1.2, 6.0);
    majorAxis = vec2(ptPx, 0.0);
    minorAxis = vec2(0.0, ptPx);
  } else {
    // Exact Zwicker EWA 3D-to-2D Jacobian Covariance Projection
    float fx = projectionMatrix[0][0] * uViewport.x * 0.5;
    float fy = projectionMatrix[1][1] * uViewport.y * 0.5;

    float tanX = 0.5 * uViewport.x / max(fx, 1.0);
    float tanY = 0.5 * uViewport.y / max(fy, 1.0);
    float tx = clamp(cam.x / tz, -1.35 * tanX, 1.35 * tanX) * tz;
    float ty = clamp(cam.y / tz, -1.35 * tanY, 1.35 * tanY) * tz;

    // Column-major Jacobian J
    mat3 J = mat3(
      fx / tz, 0.0, 0.0,
      0.0, fy / tz, 0.0,
      fx * tx / (tz * tz), fy * ty / (tz * tz), 0.0
    );

    mat3 W = mat3(modelViewMatrix);
    mat3 T = J * W;

    mat3 Vrk = mat3(
      aCovA.x, aCovA.y, aCovA.z,
      aCovA.y, aCovB.x, aCovB.y,
      aCovA.z, aCovB.y, aCovB.z
    );

    mat3 cov2d = T * Vrk * transpose(T);
    float a = cov2d[0][0] + 0.35;
    float b = cov2d[0][1];
    float c = cov2d[1][1] + 0.35;

    float mid = 0.5 * (a + c);
    float det = max(0.0001, a * c - b * b);
    float disc = sqrt(max(0.0, mid * mid - det));
    float lambda1 = mid + disc;
    float lambda2 = max(0.12, mid - disc);

    vec2 diagVec;
    if (abs(b) < 1e-5) {
      diagVec = (a >= c) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    } else {
      diagVec = normalize(vec2(b, lambda1 - a));
    }

    float r1 = min(220.0, sqrt(lambda1) * 3.0) * uSplatScale;
    float r2 = min(220.0, sqrt(lambda2) * 3.0) * uSplatScale;
    majorAxis = diagVec * r1;
    minorAxis = vec2(-diagVec.y, diagVec.x) * r2;
  }

  vec2 offsetPx = position.x * majorAxis + position.y * minorAxis;
  clipCenter.xy += (offsetPx * 2.0 / uViewport) * clipCenter.w;

  gl_Position = clipCenter;
  vLocalPos = position.xy * 3.0;
  vColor = aColor;
  vNormDepth = clamp((tz - uNearRef) / max(0.05, uFarRef - uNearRef), 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uAlphaCutoff;
uniform int uRenderMode;

varying vec2 vLocalPos;
varying vec4 vColor;
varying float vNormDepth;

vec3 depthPalette(float t) {
  // Cinematic Champagne-Gold -> Terracotta -> Deep Indigo volumetric depth ramp
  vec3 nearCol = vec3(0.95, 0.84, 0.62);
  vec3 midCol  = vec3(0.77, 0.40, 0.29);
  vec3 farCol  = vec3(0.16, 0.20, 0.34);
  if (t < 0.5) {
    return mix(nearCol, midCol, t * 2.0);
  }
  return mix(midCol, farCol, (t - 0.5) * 2.0);
}

void main() {
  float r2 = dot(vLocalPos, vLocalPos);
  if (r2 > 9.0) discard;

  if (uRenderMode == 1) {
    // Crisp circular point inspection
    if (r2 > 5.0) discard;
    gl_FragColor = vec4(vColor.rgb, 0.96);
    return;
  }

  float gauss = exp(-0.5 * r2);
  float alpha = min(0.99, vColor.a * gauss);
  if (alpha < uAlphaCutoff) discard;

  vec3 col = (uRenderMode == 2) ? depthPalette(vNormDepth) : vColor.rgb;
  gl_FragColor = vec4(col, alpha);
}
`;

const SORT_BUCKETS = 4096;

/**
 * Real-time WebGL 3D Gaussian Splatting (3DGS) Renderer built directly on Three.js.
 * Zero external WASM / SharedArrayBuffer requirements (100% compatible with GitHub Pages).
 */
export class GaussianSplatEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private splatGroup = new THREE.Group();
  private plinthGroup = new THREE.Group();

  private cloud: SplatCloudData | null = null;
  private cloudLabel = '';
  private covAOrig: Float32Array = new Float32Array(0);
  private covBOrig: Float32Array = new Float32Array(0);
  private colorFloatOrig: Float32Array = new Float32Array(0);

  // Reusable sorting buffers (zero per-frame GC allocation)
  private depthScratch: Float32Array = new Float32Array(0);
  private orderScratch: Uint32Array = new Uint32Array(0);
  private bucketCounts = new Uint32Array(SORT_BUCKETS);
  private bucketOffsets = new Uint32Array(SORT_BUCKETS);

  private splatMesh: THREE.Mesh | null = null;
  private splatMat: THREE.ShaderMaterial | null = null;
  private orderedCenters: Float32Array = new Float32Array(0);
  private orderedCovA: Float32Array = new Float32Array(0);
  private orderedCovB: Float32Array = new Float32Array(0);
  private orderedColors: Float32Array = new Float32Array(0);

  private options: GaussianSplatOptions;
  private onTelemetry?: (t: SplatTelemetry) => void;

  private lastSortView = new THREE.Vector3(999, 999, 999);
  private lastSortPos = new THREE.Vector3(999, 999, 999);
  private lastSortMs = 0;
  private desiredCamPos: THREE.Vector3 | null = null;
  private desiredTarget: THREE.Vector3 | null = null;
  private normalizedRadius = 1;

  private clock = new THREE.Clock();
  private rafId = 0;
  private frameCounter = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(
    container: HTMLElement,
    options: GaussianSplatOptions,
    onTelemetry?: (t: SplatTelemetry) => void
  ) {
    this.container = container;
    this.options = options;
    this.onTelemetry = onTelemetry;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(options.backgroundHex);

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 50);
    this.camera.position.set(0, 0.04, 3.45);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.65;
    this.controls.maxDistance = 6.5;
    this.controls.addEventListener('start', () => {
      this.desiredCamPos = null;
      this.desiredTarget = null;
    });

    // Subtle luxury architectural stage rings beneath the 3DGS volume
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd6b485,
      transparent: true,
      opacity: 0.34,
    });
    [0.72, 0.46].forEach((r, idx) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, idx === 0 ? 0.004 : 0.002, 8, 84),
        ringMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.94;
      this.plinthGroup.add(ring);
    });
    this.scene.add(this.plinthGroup);
    this.scene.add(this.splatGroup);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.animate();
  }

  public loadCloud(cloud: SplatCloudData, label: string) {
    this.disposeSplatMesh();
    this.cloud = cloud;
    this.cloudLabel = label;

    const n = cloud.count;
    const { center, radius } = cloud.bounds;
    // Normalize incoming .ply / .splat into a clean ~1.8m tall studio volume centered at origin
    const normScale = 0.9 / Math.max(radius, 0.05);
    this.normalizedRadius = radius * normScale;

    const normPositions = new Float32Array(n * 3);
    this.covAOrig = new Float32Array(n * 3);
    this.covBOrig = new Float32Array(n * 3);
    this.colorFloatOrig = new Float32Array(n * 4);

    for (let i = 0; i < n; i++) {
      normPositions[i * 3] = (cloud.positions[i * 3]! - center[0]) * normScale;
      normPositions[i * 3 + 1] = (cloud.positions[i * 3 + 1]! - center[1]) * normScale;
      normPositions[i * 3 + 2] = (cloud.positions[i * 3 + 2]! - center[2]) * normScale;

      const sx = cloud.scales[i * 3]! * normScale;
      const sy = cloud.scales[i * 3 + 1]! * normScale;
      const sz = cloud.scales[i * 3 + 2]! * normScale;

      const w = cloud.rotations[i * 4]!;
      const x = cloud.rotations[i * 4 + 1]!;
      const y = cloud.rotations[i * 4 + 2]!;
      const z = cloud.rotations[i * 4 + 3]!;

      // R * diag(s)
      const m00 = (1 - 2 * (y * y + z * z)) * sx;
      const m01 = 2 * (x * y - w * z) * sy;
      const m02 = 2 * (x * z + w * y) * sz;

      const m10 = 2 * (x * y + w * z) * sx;
      const m11 = (1 - 2 * (x * x + z * z)) * sy;
      const m12 = 2 * (y * z - w * x) * sz;

      const m20 = 2 * (x * z - w * y) * sx;
      const m21 = 2 * (y * z + w * x) * sy;
      const m22 = (1 - 2 * (x * x + y * y)) * sz;

      this.covAOrig[i * 3] = m00 * m00 + m01 * m01 + m02 * m02;
      this.covAOrig[i * 3 + 1] = m00 * m10 + m01 * m11 + m02 * m12;
      this.covAOrig[i * 3 + 2] = m00 * m20 + m01 * m21 + m02 * m22;

      this.covBOrig[i * 3] = m10 * m10 + m11 * m11 + m12 * m12;
      this.covBOrig[i * 3 + 1] = m10 * m20 + m11 * m21 + m12 * m22;
      this.covBOrig[i * 3 + 2] = m20 * m20 + m21 * m21 + m22 * m22;

      this.colorFloatOrig[i * 4] = cloud.colors[i * 4]! / 255;
      this.colorFloatOrig[i * 4 + 1] = cloud.colors[i * 4 + 1]! / 255;
      this.colorFloatOrig[i * 4 + 2] = cloud.colors[i * 4 + 2]! / 255;
      this.colorFloatOrig[i * 4 + 3] = cloud.colors[i * 4 + 3]! / 255;
    }

    // Store normalized positions back onto internal cloud copy for sorting
    this.cloud = { ...cloud, positions: normPositions };

    this.depthScratch = new Float32Array(n);
    this.orderScratch = new Uint32Array(n);
    this.orderedCenters = new Float32Array(n * 3);
    this.orderedCovA = new Float32Array(n * 3);
    this.orderedCovB = new Float32Array(n * 3);
    this.orderedColors = new Float32Array(n * 4);

    // Base quad [-1, 1]^2 instanced N times
    const baseQuad = new THREE.PlaneGeometry(2, 2);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseQuad.index;
    instGeo.attributes.position = baseQuad.attributes.position!;
    instGeo.instanceCount = n;

    instGeo.setAttribute(
      'aCenter',
      new THREE.InstancedBufferAttribute(this.orderedCenters, 3)
    );
    instGeo.setAttribute(
      'aCovA',
      new THREE.InstancedBufferAttribute(this.orderedCovA, 3)
    );
    instGeo.setAttribute(
      'aCovB',
      new THREE.InstancedBufferAttribute(this.orderedCovB, 3)
    );
    instGeo.setAttribute(
      'aColor',
      new THREE.InstancedBufferAttribute(this.orderedColors, 4)
    );
    baseQuad.dispose();

    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const dpr = this.renderer.getPixelRatio();

    this.splatMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uViewport: { value: new THREE.Vector2(width * dpr, height * dpr) },
        uSplatScale: { value: this.options.splatScale },
        uAlphaCutoff: { value: this.options.alphaCutoff },
        uRenderMode: { value: this.modeToInt(this.options.renderMode) },
        uNearRef: { value: 1.5 },
        uFarRef: { value: 3.6 },
      },
    });

    this.splatMesh = new THREE.Mesh(instGeo, this.splatMat);
    this.splatMesh.frustumCulled = false;
    this.splatGroup.add(this.splatMesh);

    this.applyOrientation();
    this.setCameraPreset('front');
    this.forceSort();
    this.emitTelemetry();
  }

  private modeToInt(mode: SplatRenderMode): number {
    if (mode === 'points') return 1;
    if (mode === 'depth') return 2;
    return 0;
  }

  private applyOrientation() {
    this.splatGroup.rotation.z = this.options.flipY ? Math.PI : 0;
  }

  public updateOptions(next: GaussianSplatOptions) {
    const flipChanged = next.flipY !== this.options.flipY;
    this.options = next;
    this.scene.background = new THREE.Color(next.backgroundHex);

    if (this.splatMat) {
      this.splatMat.uniforms.uSplatScale!.value = next.splatScale;
      this.splatMat.uniforms.uAlphaCutoff!.value = next.alphaCutoff;
      this.splatMat.uniforms.uRenderMode!.value = this.modeToInt(next.renderMode);
    }

    if (flipChanged) {
      this.applyOrientation();
      this.forceSort();
    }
  }

  public setCameraPreset(preset: SplatCameraPreset) {
    const d = Math.max(3.35, this.normalizedRadius * 3.85);
    const presets: Record<
      SplatCameraPreset,
      { pos: [number, number, number]; target: [number, number, number] }
    > = {
      front: { pos: [0, 0.04, d], target: [0, 0, 0] },
      closeup: { pos: [0, 0.36, d * 0.48], target: [0, 0.34, 0] },
      side: { pos: [d * 0.85, 0.08, d * 0.55], target: [0, 0, 0] },
      back: { pos: [0, 0.04, -d], target: [0, 0, 0] },
    };
    const spec = presets[preset];
    this.desiredCamPos = new THREE.Vector3(...spec.pos);
    this.desiredTarget = new THREE.Vector3(...spec.target);
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png', 0.95);
  }

  public recordClip(durationMs = 5000): Promise<Blob> {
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
        videoBitsPerSecond: 4_500_000,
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

  private forceSort() {
    this.lastSortView.set(999, 999, 999);
    this.sortSplatsIfNeeded();
  }

  private sortSplatsIfNeeded() {
    if (!this.cloud || !this.splatMesh) return;

    const viewDir = new THREE.Vector3();
    this.camera.getWorldDirection(viewDir);
    const camPos = this.camera.position;

    if (
      viewDir.dot(this.lastSortView) > 0.9993 &&
      camPos.distanceToSquared(this.lastSortPos) < 0.0004 &&
      !this.options.autoSpin
    ) {
      return;
    }

    const t0 = performance.now();
    this.lastSortView.copy(viewDir);
    this.lastSortPos.copy(camPos);

    this.splatGroup.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);

    const mv = new THREE.Matrix4().multiplyMatrices(
      this.camera.matrixWorldInverse,
      this.splatGroup.matrixWorld
    );
    const e = mv.elements;
    const m2 = e[2]!;
    const m6 = e[6]!;
    const m10 = e[10]!;
    const m14 = e[14]!;

    const n = this.cloud.count;
    const pos = this.cloud.positions;
    const depths = this.depthScratch;

    let minD = Infinity;
    let maxD = -Infinity;
    for (let i = 0; i < n; i++) {
      const z = -(m2 * pos[i * 3]! + m6 * pos[i * 3 + 1]! + m10 * pos[i * 3 + 2]! + m14);
      depths[i] = z;
      if (z < minD) minD = z;
      if (z > maxD) maxD = z;
    }

    if (this.splatMat) {
      this.splatMat.uniforms.uNearRef!.value = Math.max(0.1, minD);
      this.splatMat.uniforms.uFarRef!.value = Math.max(minD + 0.1, maxD);
    }

    const range = Math.max(1e-5, maxD - minD);
    const scale = (SORT_BUCKETS - 1) / range;
    const counts = this.bucketCounts;
    const offsets = this.bucketOffsets;
    counts.fill(0);

    // Back-to-front: bucket 0 = farthest (maxD), bucket SORT_BUCKETS-1 = nearest (minD)
    for (let i = 0; i < n; i++) {
      const b = Math.max(
        0,
        Math.min(SORT_BUCKETS - 1, Math.floor((maxD - depths[i]!) * scale))
      );
      counts[b] = (counts[b] ?? 0) + 1;
    }

    let running = 0;
    for (let b = 0; b < SORT_BUCKETS; b++) {
      offsets[b] = running;
      running += counts[b]!;
    }

    const order = this.orderScratch;
    for (let i = 0; i < n; i++) {
      const b = Math.max(
        0,
        Math.min(SORT_BUCKETS - 1, Math.floor((maxD - depths[i]!) * scale))
      );
      const dst = offsets[b]!;
      offsets[b] = dst + 1;
      order[dst] = i;
    }

    const outC = this.orderedCenters;
    const outA = this.orderedCovA;
    const outB = this.orderedCovB;
    const outCol = this.orderedColors;
    const srcA = this.covAOrig;
    const srcB = this.covBOrig;
    const srcCol = this.colorFloatOrig;

    for (let dst = 0; dst < n; dst++) {
      const src = order[dst]!;
      const d3 = dst * 3;
      const s3 = src * 3;
      outC[d3] = pos[s3]!;
      outC[d3 + 1] = pos[s3 + 1]!;
      outC[d3 + 2] = pos[s3 + 2]!;

      outA[d3] = srcA[s3]!;
      outA[d3 + 1] = srcA[s3 + 1]!;
      outA[d3 + 2] = srcA[s3 + 2]!;

      outB[d3] = srcB[s3]!;
      outB[d3 + 1] = srcB[s3 + 1]!;
      outB[d3 + 2] = srcB[s3 + 2]!;

      const d4 = dst * 4;
      const s4 = src * 4;
      outCol[d4] = srcCol[s4]!;
      outCol[d4 + 1] = srcCol[s4 + 1]!;
      outCol[d4 + 2] = srcCol[s4 + 2]!;
      outCol[d4 + 3] = srcCol[s4 + 3]!;
    }

    const geo = this.splatMesh.geometry;
    (geo.attributes.aCenter as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geo.attributes.aCovA as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geo.attributes.aCovB as THREE.InstancedBufferAttribute).needsUpdate = true;
    (geo.attributes.aColor as THREE.InstancedBufferAttribute).needsUpdate = true;

    this.lastSortMs = Math.round((performance.now() - t0) * 10) / 10;
  }

  private emitTelemetry() {
    if (!this.onTelemetry || !this.cloud) return;
    this.onTelemetry({
      splatCount: this.cloud.count,
      sourceFormat: this.cloud.sourceFormat,
      fps: this.currentFps,
      sortMs: this.lastSortMs,
      label: this.cloudLabel,
    });
  }

  private handleResize() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    const dpr = this.renderer.getPixelRatio();
    if (this.splatMat) {
      this.splatMat.uniforms.uViewport!.value.set(width * dpr, height * dpr);
    }
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.08);

    this.frameCounter++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.frameCounter / this.fpsAccum);
      this.frameCounter = 0;
      this.fpsAccum = 0;
      this.emitTelemetry();
    }

    if (this.options.autoSpin) {
      this.splatGroup.rotation.y += dt * 0.45;
    }

    if (this.desiredCamPos && this.desiredTarget) {
      this.camera.position.lerp(this.desiredCamPos, 0.12);
      this.controls.target.lerp(this.desiredTarget, 0.12);
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.015) {
        this.desiredCamPos = null;
        this.desiredTarget = null;
      }
    }

    this.controls.update();
    this.sortSplatsIfNeeded();
    this.renderer.render(this.scene, this.camera);
  };

  private disposeSplatMesh() {
    if (this.splatMesh) {
      this.splatGroup.remove(this.splatMesh);
      this.splatMesh.geometry.dispose();
      this.splatMesh = null;
    }
    if (this.splatMat) {
      this.splatMat.dispose();
      this.splatMat = null;
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.disposeSplatMesh();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
