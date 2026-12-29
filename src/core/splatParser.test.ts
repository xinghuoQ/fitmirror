import { describe, expect, it } from 'vitest';
import {
  computeSplatBounds,
  parseAnyGaussianBuffer,
  parsePlyBuffer,
  parseSplatBuffer,
  serializeToSplat,
  type SplatCloudData,
} from './splatParser';

function createSampleCloud(): SplatCloudData {
  const positions = new Float32Array([0, 0, 0, 1, 2, -1]);
  const scales = new Float32Array([0.05, 0.08, 0.05, 0.1, 0.12, 0.09]);
  const rotations = new Float32Array([1, 0, 0, 0, 0.7071, 0.7071, 0, 0]);
  const colors = new Uint8Array([220, 180, 140, 245, 50, 90, 160, 200]);
  return {
    count: 2,
    positions,
    scales,
    rotations,
    colors,
    bounds: computeSplatBounds(positions, 2),
    sourceFormat: 'splat',
  };
}

function buildBinary3DGSPly(opacityLogit = 0): ArrayBuffer {
  const header = [
    'ply',
    'format binary_little_endian 1.0',
    'element vertex 1',
    'property float x',
    'property float y',
    'property float z',
    'property float f_dc_0',
    'property float f_dc_1',
    'property float f_dc_2',
    'property float opacity',
    'property float scale_0',
    'property float scale_1',
    'property float scale_2',
    'property float rot_0',
    'property float rot_1',
    'property float rot_2',
    'property float rot_3',
    'end_header\n',
  ].join('\n');

  const headerBytes = new TextEncoder().encode(header);
  const body = new ArrayBuffer(14 * 4);
  const dv = new DataView(body);
  dv.setFloat32(0, 0.5, true);
  dv.setFloat32(4, 1.2, true);
  dv.setFloat32(8, -0.3, true);
  dv.setFloat32(12, 1.77, true);
  dv.setFloat32(16, 0.0, true);
  dv.setFloat32(20, -1.77, true);
  dv.setFloat32(24, opacityLogit, true);
  dv.setFloat32(28, Math.log(0.05), true);
  dv.setFloat32(32, Math.log(0.08), true);
  dv.setFloat32(36, Math.log(0.04), true);
  dv.setFloat32(40, 1, true);
  dv.setFloat32(44, 0, true);
  dv.setFloat32(48, 0, true);
  dv.setFloat32(52, 0, true);

  const combined = new Uint8Array(headerBytes.length + body.byteLength);
  combined.set(headerBytes, 0);
  combined.set(new Uint8Array(body), headerBytes.length);
  return combined.buffer;
}

function buildBinaryPointCloudPly(): ArrayBuffer {
  const header = [
    'ply',
    'format binary_little_endian 1.0',
    'element vertex 1',
    'property double x',
    'property double y',
    'property double z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    'property uchar alpha',
    'end_header\r\n',
  ].join('\r\n');
  const headerBytes = new TextEncoder().encode(header);
  const body = new ArrayBuffer(28);
  const dv = new DataView(body);
  dv.setFloat64(0, 1.5, true);
  dv.setFloat64(8, -0.5, true);
  dv.setFloat64(16, 0.25, true);
  dv.setUint8(24, 120);
  dv.setUint8(25, 180);
  dv.setUint8(26, 240);
  dv.setUint8(27, 255);
  const combined = new Uint8Array(headerBytes.length + body.byteLength);
  combined.set(headerBytes, 0);
  combined.set(new Uint8Array(body), headerBytes.length);
  return combined.buffer;
}

describe('splatParser (3DGS .splat & .ply codec)', () => {
  it('round-trips standard 32-byte .splat buffers accurately', () => {
    const cloud = createSampleCloud();
    const buf = serializeToSplat(cloud);
    expect(buf.byteLength).toBe(64);

    const parsed = parseAnyGaussianBuffer(buf, 'scene.splat');
    expect(parsed.count).toBe(2);
    expect(parsed.sourceFormat).toBe('splat');
    expect(parsed.positions[3]).toBeCloseTo(1, 5);
    expect(parsed.scales[1]).toBeCloseTo(0.08, 5);
    expect(parsed.colors[0]).toBe(220);
    expect(parsed.colors[7]).toBe(200);
    expect(parsed.bounds.center).toEqual([0.5, 1, -0.5]);
  });

  it('parses standard binary_little_endian Inria/gsplat 3DGS .ply (positive & negative opacity)', () => {
    const parsed = parseAnyGaussianBuffer(buildBinary3DGSPly(0), 'avatar.ply');
    expect(parsed.count).toBe(1);
    expect(parsed.sourceFormat).toBe('ply-3dgs');
    expect(parsed.positions[0]).toBeCloseTo(0.5, 5);
    expect(parsed.scales[0]).toBeCloseTo(0.05, 4);
    expect(parsed.colors[0]).toBeGreaterThan(245);
    expect(parsed.colors[3]).toBe(128);

    const negOp = parsePlyBuffer(buildBinary3DGSPly(-2.0));
    expect(negOp.colors[3]).toBeLessThan(40);
  });

  it('parses binary RGB point cloud .ply and ASCII 3DGS + RGB .ply files', () => {
    const binPc = parsePlyBuffer(buildBinaryPointCloudPly());
    expect(binPc.sourceFormat).toBe('ply-pointcloud');
    expect(binPc.positions[0]).toBeCloseTo(1.5, 5);
    expect(binPc.colors[2]).toBe(240);

    const ascii3dgs = [
      'ply',
      'format ascii 1.0',
      'element vertex 1',
      'property float x',
      'property float y',
      'property float z',
      'property float f_dc_0',
      'property float f_dc_1',
      'property float f_dc_2',
      'property float opacity',
      'property float scale_0',
      'property float scale_1',
      'property float scale_2',
      'property float rot_0',
      'property float rot_1',
      'property float rot_2',
      'property float rot_3',
      'end_header',
      '0.1 0.2 0.3 0.0 0.0 0.0 2.0 -3.0 -3.0 -3.0 1 0 0 0',
    ].join('\n');
    const parsed3dgs = parsePlyBuffer(new TextEncoder().encode(ascii3dgs).buffer);
    expect(parsed3dgs.sourceFormat).toBe('ply-3dgs');
    expect(parsed3dgs.colors[3]).toBeGreaterThan(200);

    const asciiPc = [
      'ply',
      'format ascii 1.0',
      'element vertex 2',
      'property float x',
      'property float y',
      'property float z',
      'property uchar red',
      'property uchar green',
      'property uchar blue',
      'end_header',
      '0.0 0.5 0.0 255 100 50',
      '0.2 1.5 -0.2 20 40 200',
    ].join('\n');
    const parsedPc = parsePlyBuffer(new TextEncoder().encode(asciiPc).buffer);
    expect(parsedPc.sourceFormat).toBe('ply-pointcloud');
    expect(parsedPc.colors[6]).toBe(200);
  });

  it('handles empty bounds and rejects malformed/unsupported buffers cleanly', () => {
    expect(computeSplatBounds(new Float32Array(0), 0).radius).toBe(1);
    expect(() => parseSplatBuffer(new ArrayBuffer(8))).toThrow();
    expect(() => parsePlyBuffer(new TextEncoder().encode('not a ply').buffer)).toThrow();
    expect(() =>
      parsePlyBuffer(
        new TextEncoder().encode('ply\nformat binary_big_endian 1.0\nend_header\n').buffer
      )
    ).toThrow();
    expect(() =>
      parsePlyBuffer(
        new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 0\nend_header\n').buffer
      )
    ).toThrow();
  });
});
