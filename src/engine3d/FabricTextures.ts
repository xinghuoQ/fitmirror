import * as THREE from 'three';

export type FabricTextureKind = 'cotton' | 'denim' | 'wool' | 'knit' | 'leather';

const bumpCache = new Map<FabricTextureKind, THREE.CanvasTexture>();

/**
 * Generates high-frequency procedural woven fabric bump/roughness maps on an offscreen canvas
 * so every 3D garment reacts to studio key & rim lighting like real textile rather than plastic.
 */
export function getFabricBumpTexture(kind: FabricTextureKind): THREE.CanvasTexture {
  const existing = bumpCache.get(kind);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    if (kind === 'denim') {
      // Diagonal twill weave
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      for (let i = -size; i < size * 2; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      for (let y = 0; y < size; y += 4) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
    } else if (kind === 'knit') {
      // Ribbed vertical sweater / beanie columns
      for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, 0, 4, size);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      for (let y = 0; y < size; y += 6) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
    } else if (kind === 'wool') {
      // Fine cross-hatched suiting wool
      for (let y = 0; y < size; y += 3) {
        for (let x = 0; x < size; x += 3) {
          const v = ((x * 17 + y * 31) % 36) + 110;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
    } else if (kind === 'leather') {
      // Subtle organic pebbled leather grain
      for (let i = 0; i < 1400; i++) {
        const x = (i * 73) % size;
        const y = (i * 139) % size;
        const r = 1.5 + (i % 3);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Crisp fine woven cotton poplin
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      for (let x = 0; x < size; x += 4) ctx.fillRect(x, 0, 1, size);
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'knit' ? 3 : 5, kind === 'knit' ? 3 : 5);
  bumpCache.set(kind, tex);
  return tex;
}

export function createFabricMaterial(
  hexColor: string,
  kind: FabricTextureKind,
  extra?: Partial<THREE.MeshPhysicalMaterialParameters>
): THREE.MeshPhysicalMaterial {
  const bump = getFabricBumpTexture(kind);
  const isLeather = kind === 'leather';
  const baseColor = new THREE.Color(hexColor);
  // Subtle physical studio tone calibration so light textiles keep crisp folds under key light
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);
  baseColor.setHSL(hsl.h, Math.min(1, hsl.s * 1.12), Math.max(0.08, hsl.l * 0.88));

  return new THREE.MeshPhysicalMaterial({
    color: baseColor,
    bumpMap: bump,
    bumpScale: isLeather ? 0.005 : kind === 'knit' ? 0.015 : 0.009,
    roughness: isLeather ? 0.36 : kind === 'wool' ? 0.88 : 0.84,
    metalness: isLeather ? 0.06 : 0.0,
    sheen: isLeather ? 0.1 : 0.24,
    sheenRoughness: 0.78,
    sheenColor: baseColor.clone().lerp(new THREE.Color('#fff5e6'), 0.22),
    clearcoat: isLeather ? 0.28 : 0,
    side: THREE.DoubleSide,
    ...extra,
  });
}

export function inferFabricKind(silhouette: string): FabricTextureKind {
  if (silhouette === 'jacket' || silhouette === 'jeans') return 'denim';
  if (silhouette === 'beanie' || silhouette === 'scarf' || silhouette === 'hoodie') return 'knit';
  if (silhouette === 'blazer' || silhouette === 'beret' || silhouette === 'skirt') return 'wool';
  if (silhouette === 'boots' || silhouette === 'loafers' || silhouette === 'bag') return 'leather';
  return 'cotton';
}
