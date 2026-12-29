import * as THREE from 'three';

/**
 * Recursively disposes every Geometry, Material, and owned Texture under a Three.js Object3D
 * so rapid view switching never leaks GPU VRAM or triggers WebGL context loss.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const renderable = obj as THREE.Mesh | THREE.Line | THREE.Points;
    if (renderable.geometry && !seenGeos.has(renderable.geometry)) {
      seenGeos.add(renderable.geometry);
      renderable.geometry.dispose();
    }

    const matField = renderable.material;
    if (!matField) return;
    const mats = Array.isArray(matField) ? matField : [matField];
    for (const mat of mats) {
      if (!mat || seenMats.has(mat)) continue;
      seenMats.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const value of Object.values(record)) {
        if (value instanceof THREE.Texture && !seenTex.has(value)) {
          seenTex.add(value);
          value.dispose();
        }
      }
      mat.dispose();
    }
  });
}

/**
 * Records a clean WebM video clip directly from any live WebGL canvas.
 */
export function recordCanvasWebM(
  canvas: HTMLCanvasElement,
  durationMs = 5000,
  videoBitsPerSecond = 4_500_000
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      reject(new Error('当前浏览器不支持 WebGL 视频录制'));
      return;
    }

    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond,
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
      reject(new Error('视频录制失败'));
    };

    recorder.start(200);
    window.setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, durationMs);
  });
}
