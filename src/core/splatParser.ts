/**
 * Pure TypeScript Parser & Serializer for Standard 3D Gaussian Splatting formats:
 *  - `.splat` (antimatter15 / WebGL 3DGS 32-byte packed binary format)
 *  - `.ply`   (Inria gaussian-splatting / gsplat / Nerfstudio / LGM / PostShot binary_little_endian & ascii)
 *  - Plain RGB `.ply` point clouds (auto-converted to uniform isotropic Gaussians)
 */

export type SplatSourceFormat = 'splat' | 'ply-3dgs' | 'ply-pointcloud';

export interface SplatBounds {
  min: [number, number, number];
  max: [number, number, number];
  center: [number, number, number];
  radius: number;
}

export interface SplatCloudData {
  count: number;
  /** Interleaved [x, y, z] per splat */
  positions: Float32Array;
  /** Interleaved [sx, sy, sz] positive scales per splat */
  scales: Float32Array;
  /** Normalized quaternion [qw, qx, qy, qz] per splat */
  rotations: Float32Array;
  /** RGBA [0..255] per splat */
  colors: Uint8Array;
  bounds: SplatBounds;
  sourceFormat: SplatSourceFormat;
}

const SH_C0 = 0.28209479177387814;

function clampByte(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(255, Math.round(v)));
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

export function computeSplatBounds(
  positions: Float32Array,
  count: number
): SplatBounds {
  if (count === 0) {
    return {
      min: [0, 0, 0],
      max: [0, 0, 0],
      center: [0, 0, 0],
      radius: 1,
    };
  }

  // Use percentile-resistant clamping? Standard AABB + robust radius around center
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < count; i++) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    const z = positions[i * 3 + 2]!;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  if (!Number.isFinite(minX)) {
    return { min: [0, 0, 0], max: [0, 0, 0], center: [0, 0, 0], radius: 1 };
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;
  const radius = Math.max(0.05, Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.5);

  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    center: [cx, cy, cz],
    radius,
  };
}

/**
 * Parses standard 32-byte-per-splat binary `.splat` files.
 */
export function parseSplatBuffer(buffer: ArrayBuffer): SplatCloudData {
  const rowBytes = 32;
  const count = Math.floor(buffer.byteLength / rowBytes);
  if (count <= 0) {
    throw new Error('无效的 .splat 文件：数据长度不足 32 字节');
  }

  const view = new DataView(buffer);
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 4);
  const colors = new Uint8Array(count * 4);

  for (let i = 0; i < count; i++) {
    const base = i * rowBytes;
    positions[i * 3] = view.getFloat32(base + 0, true);
    positions[i * 3 + 1] = view.getFloat32(base + 4, true);
    positions[i * 3 + 2] = view.getFloat32(base + 8, true);

    scales[i * 3] = Math.max(1e-5, Math.abs(view.getFloat32(base + 12, true)));
    scales[i * 3 + 1] = Math.max(1e-5, Math.abs(view.getFloat32(base + 16, true)));
    scales[i * 3 + 2] = Math.max(1e-5, Math.abs(view.getFloat32(base + 20, true)));

    colors[i * 4] = view.getUint8(base + 24);
    colors[i * 4 + 1] = view.getUint8(base + 25);
    colors[i * 4 + 2] = view.getUint8(base + 26);
    colors[i * 4 + 3] = view.getUint8(base + 27);

    const qw = (view.getUint8(base + 28) - 128) / 128;
    const qx = (view.getUint8(base + 29) - 128) / 128;
    const qy = (view.getUint8(base + 30) - 128) / 128;
    const qz = (view.getUint8(base + 31) - 128) / 128;
    const qLen = Math.hypot(qw, qx, qy, qz) || 1;
    rotations[i * 4] = qw / qLen;
    rotations[i * 4 + 1] = qx / qLen;
    rotations[i * 4 + 2] = qy / qLen;
    rotations[i * 4 + 3] = qz / qLen;
  }

  return {
    count,
    positions,
    scales,
    rotations,
    colors,
    bounds: computeSplatBounds(positions, count),
    sourceFormat: 'splat',
  };
}

/**
 * Serializes any `SplatCloudData` into compact standard 32-byte `.splat` binary format.
 */
export function serializeToSplat(cloud: SplatCloudData): ArrayBuffer {
  const rowBytes = 32;
  const buffer = new ArrayBuffer(cloud.count * rowBytes);
  const view = new DataView(buffer);

  for (let i = 0; i < cloud.count; i++) {
    const base = i * rowBytes;
    view.setFloat32(base + 0, cloud.positions[i * 3]!, true);
    view.setFloat32(base + 4, cloud.positions[i * 3 + 1]!, true);
    view.setFloat32(base + 8, cloud.positions[i * 3 + 2]!, true);

    view.setFloat32(base + 12, cloud.scales[i * 3]!, true);
    view.setFloat32(base + 16, cloud.scales[i * 3 + 1]!, true);
    view.setFloat32(base + 20, cloud.scales[i * 3 + 2]!, true);

    view.setUint8(base + 24, cloud.colors[i * 4]!);
    view.setUint8(base + 25, cloud.colors[i * 4 + 1]!);
    view.setUint8(base + 26, cloud.colors[i * 4 + 2]!);
    view.setUint8(base + 27, cloud.colors[i * 4 + 3]!);

    const qw = cloud.rotations[i * 4]!;
    const qx = cloud.rotations[i * 4 + 1]!;
    const qy = cloud.rotations[i * 4 + 2]!;
    const qz = cloud.rotations[i * 4 + 3]!;
    const qLen = Math.hypot(qw, qx, qy, qz) || 1;
    view.setUint8(base + 28, clampByte((qw / qLen) * 128 + 128));
    view.setUint8(base + 29, clampByte((qx / qLen) * 128 + 128));
    view.setUint8(base + 30, clampByte((qy / qLen) * 128 + 128));
    view.setUint8(base + 31, clampByte((qz / qLen) * 128 + 128));
  }

  return buffer;
}

interface PlyProperty {
  name: string;
  type: string;
  byteSize: number;
  offset: number;
}

const PLY_TYPE_SIZE: Record<string, number> = {
  char: 1,
  int8: 1,
  uchar: 1,
  uint8: 1,
  short: 2,
  int16: 2,
  ushort: 2,
  uint16: 2,
  int: 4,
  int32: 4,
  uint: 4,
  uint32: 4,
  float: 4,
  float32: 4,
  double: 8,
  float64: 8,
};

function readPlyScalar(view: DataView, offset: number, type: string): number {
  switch (type) {
    case 'float':
    case 'float32':
      return view.getFloat32(offset, true);
    case 'double':
    case 'float64':
      return view.getFloat64(offset, true);
    case 'uchar':
    case 'uint8':
      return view.getUint8(offset);
    case 'char':
    case 'int8':
      return view.getInt8(offset);
    case 'ushort':
    case 'uint16':
      return view.getUint16(offset, true);
    case 'short':
    case 'int16':
      return view.getInt16(offset, true);
    case 'uint':
    case 'uint32':
      return view.getUint32(offset, true);
    case 'int':
    case 'int32':
      return view.getInt32(offset, true);
    default:
      return 0;
  }
}

/**
 * Parses standard 3DGS `.ply` (Inria, gsplat, Nerfstudio, LGM) as well as plain RGB `.ply` point clouds.
 */
export function parsePlyBuffer(buffer: ArrayBuffer): SplatCloudData {
  const bytes = new Uint8Array(buffer);
  const maxHeaderScan = Math.min(bytes.length, 32768);
  const headerSlice = new TextDecoder('ascii').decode(bytes.subarray(0, maxHeaderScan));
  const endToken = 'end_header';
  const endIdx = headerSlice.indexOf(endToken);
  if (endIdx < 0) {
    throw new Error('无效的 .ply 文件：未找到 end_header 标记');
  }

  let dataOffset = endIdx + endToken.length;
  if (bytes[dataOffset] === 13) dataOffset++; // \r
  if (bytes[dataOffset] === 10) dataOffset++; // \n

  const headerLines = headerSlice
    .slice(0, endIdx)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let format: 'binary_little_endian' | 'ascii' = 'binary_little_endian';
  let vertexCount = 0;
  let inVertexElement = false;
  const props: PlyProperty[] = [];
  let rowStride = 0;

  for (const line of headerLines) {
    const parts = line.split(/\s+/);
    if (parts[0] === 'format') {
      if (parts[1] === 'ascii') format = 'ascii';
      else if (parts[1] === 'binary_little_endian') format = 'binary_little_endian';
      else throw new Error(`不支持的 PLY 编码格式：${parts[1]}`);
    } else if (parts[0] === 'element') {
      inVertexElement = parts[1] === 'vertex';
      if (inVertexElement) {
        vertexCount = Number.parseInt(parts[2] ?? '0', 10);
      }
    } else if (parts[0] === 'property' && inVertexElement && parts[1] !== 'list') {
      const type = parts[1]!;
      const name = parts[2]!;
      const byteSize = PLY_TYPE_SIZE[type] ?? 4;
      props.push({ name, type, byteSize, offset: rowStride });
      rowStride += byteSize;
    }
  }

  if (vertexCount <= 0) {
    throw new Error('无效的 .ply 文件：vertex 数量为 0');
  }

  const propMap = new Map<string, PlyProperty>();
  const propIdxMap = new Map<string, number>();
  props.forEach((p, idx) => {
    propMap.set(p.name, p);
    propIdxMap.set(p.name, idx);
  });

  const is3DGS =
    propMap.has('f_dc_0') &&
    propMap.has('scale_0') &&
    propMap.has('rot_0') &&
    propMap.has('opacity');

  const positions = new Float32Array(vertexCount * 3);
  const scales = new Float32Array(vertexCount * 3);
  const rotations = new Float32Array(vertexCount * 4);
  const colors = new Uint8Array(vertexCount * 4);

  if (format === 'binary_little_endian') {
    const view = new DataView(buffer, dataOffset);
    const getVal = (rowStart: number, name: string, fallback = 0): number => {
      const p = propMap.get(name);
      if (!p) return fallback;
      return readPlyScalar(view, rowStart + p.offset, p.type);
    };

    for (let i = 0; i < vertexCount; i++) {
      const row = i * rowStride;
      if (row + rowStride > view.byteLength) break;

      positions[i * 3] = getVal(row, 'x');
      positions[i * 3 + 1] = getVal(row, 'y');
      positions[i * 3 + 2] = getVal(row, 'z');

      if (is3DGS) {
        scales[i * 3] = Math.exp(getVal(row, 'scale_0', -4));
        scales[i * 3 + 1] = Math.exp(getVal(row, 'scale_1', -4));
        scales[i * 3 + 2] = Math.exp(getVal(row, 'scale_2', -4));

        const qw = getVal(row, 'rot_0', 1);
        const qx = getVal(row, 'rot_1', 0);
        const qy = getVal(row, 'rot_2', 0);
        const qz = getVal(row, 'rot_3', 0);
        const qLen = Math.hypot(qw, qx, qy, qz) || 1;
        rotations[i * 4] = qw / qLen;
        rotations[i * 4 + 1] = qx / qLen;
        rotations[i * 4 + 2] = qy / qLen;
        rotations[i * 4 + 3] = qz / qLen;

        const r = (0.5 + SH_C0 * getVal(row, 'f_dc_0', 0)) * 255;
        const g = (0.5 + SH_C0 * getVal(row, 'f_dc_1', 0)) * 255;
        const b = (0.5 + SH_C0 * getVal(row, 'f_dc_2', 0)) * 255;
        const a = sigmoid(getVal(row, 'opacity', 2)) * 255;
        colors[i * 4] = clampByte(r);
        colors[i * 4 + 1] = clampByte(g);
        colors[i * 4 + 2] = clampByte(b);
        colors[i * 4 + 3] = clampByte(a);
      } else {
        scales[i * 3] = 0.008;
        scales[i * 3 + 1] = 0.008;
        scales[i * 3 + 2] = 0.008;
        rotations[i * 4] = 1;
        colors[i * 4] = clampByte(getVal(row, 'red', 210));
        colors[i * 4 + 1] = clampByte(getVal(row, 'green', 200));
        colors[i * 4 + 2] = clampByte(getVal(row, 'blue', 190));
        colors[i * 4 + 3] = clampByte(getVal(row, 'alpha', 240));
      }
    }
  } else {
    const bodyText = new TextDecoder('ascii').decode(bytes.subarray(dataOffset));
    const rows = bodyText.split(/\r?\n/);
    const readAscii = (cols: string[], name: string, fallback = 0): number => {
      const idx = propIdxMap.get(name);
      if (idx === undefined) return fallback;
      const v = Number(cols[idx]);
      return Number.isFinite(v) ? v : fallback;
    };

    for (let i = 0; i < vertexCount && i < rows.length; i++) {
      const line = rows[i]?.trim();
      if (!line) continue;
      const cols = line.split(/\s+/);
      positions[i * 3] = readAscii(cols, 'x');
      positions[i * 3 + 1] = readAscii(cols, 'y');
      positions[i * 3 + 2] = readAscii(cols, 'z');

      if (is3DGS) {
        scales[i * 3] = Math.exp(readAscii(cols, 'scale_0', -4));
        scales[i * 3 + 1] = Math.exp(readAscii(cols, 'scale_1', -4));
        scales[i * 3 + 2] = Math.exp(readAscii(cols, 'scale_2', -4));

        const qw = readAscii(cols, 'rot_0', 1);
        const qx = readAscii(cols, 'rot_1', 0);
        const qy = readAscii(cols, 'rot_2', 0);
        const qz = readAscii(cols, 'rot_3', 0);
        const qLen = Math.hypot(qw, qx, qy, qz) || 1;
        rotations[i * 4] = qw / qLen;
        rotations[i * 4 + 1] = qx / qLen;
        rotations[i * 4 + 2] = qy / qLen;
        rotations[i * 4 + 3] = qz / qLen;

        colors[i * 4] = clampByte((0.5 + SH_C0 * readAscii(cols, 'f_dc_0', 0)) * 255);
        colors[i * 4 + 1] = clampByte((0.5 + SH_C0 * readAscii(cols, 'f_dc_1', 0)) * 255);
        colors[i * 4 + 2] = clampByte((0.5 + SH_C0 * readAscii(cols, 'f_dc_2', 0)) * 255);
        colors[i * 4 + 3] = clampByte(sigmoid(readAscii(cols, 'opacity', 2)) * 255);
      } else {
        scales[i * 3] = 0.008;
        scales[i * 3 + 1] = 0.008;
        scales[i * 3 + 2] = 0.008;
        rotations[i * 4] = 1;
        colors[i * 4] = clampByte(readAscii(cols, 'red', 210));
        colors[i * 4 + 1] = clampByte(readAscii(cols, 'green', 200));
        colors[i * 4 + 2] = clampByte(readAscii(cols, 'blue', 190));
        colors[i * 4 + 3] = clampByte(readAscii(cols, 'alpha', 240));
      }
    }
  }

  return {
    count: vertexCount,
    positions,
    scales,
    rotations,
    colors,
    bounds: computeSplatBounds(positions, vertexCount),
    sourceFormat: is3DGS ? 'ply-3dgs' : 'ply-pointcloud',
  };
}

/**
 * Auto-detects `.ply` vs `.splat` from magic bytes (`ply`) or filename.
 */
export function parseAnyGaussianBuffer(
  buffer: ArrayBuffer,
  filename = ''
): SplatCloudData {
  const bytes = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  const isPlyMagic =
    bytes.length >= 3 && bytes[0] === 0x70 && bytes[1] === 0x6c && bytes[2] === 0x79;
  if (isPlyMagic || filename.toLowerCase().endsWith('.ply')) {
    return parsePlyBuffer(buffer);
  }
  return parseSplatBuffer(buffer);
}
