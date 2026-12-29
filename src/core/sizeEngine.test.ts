import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BODY_PROFILE,
  computeAvatarMorphScales,
  estimateCommercialImpact,
  recommendGarmentSize,
  type BodyProfile,
} from './sizeEngine';

describe('sizeEngine', () => {
  it('recommends M for standard balanced female measurements', () => {
    const rec = recommendGarmentSize(DEFAULT_BODY_PROFILE, 'top');
    expect(rec.size).toBe('M');
    expect(rec.confidence).toBeGreaterThanOrEqual(82);
    expect(rec.zones.length).toBeGreaterThanOrEqual(3);
  });

  it('scales size up for taller/heavier frame and respects loose preference', () => {
    const tallMale: BodyProfile = {
      gender: 'male',
      heightCm: 184,
      weightKg: 82,
      chestCm: 102,
      waistCm: 86,
      hipCm: 100,
      fitPreference: 'relaxed',
    };
    const rec = recommendGarmentSize(tallMale, 'outerwear');
    expect(['XL', 'XXL']).toContain(rec.size);
    expect(rec.rationale.length).toBeGreaterThan(0);
  });

  it('recommends XS/S for petite measurements with slim preference', () => {
    const petite: BodyProfile = {
      gender: 'female',
      heightCm: 156,
      weightKg: 45,
      chestCm: 79,
      waistCm: 61,
      hipCm: 85,
      fitPreference: 'slim',
    };
    const rec = recommendGarmentSize(petite, 'bottom');
    expect(['XS', 'S']).toContain(rec.size);
    expect(rec.zones.some((z) => z.label === '腰围')).toBe(true);
  });

  it('returns EU shoe size for footwear category', () => {
    const shoeRec = recommendGarmentSize(DEFAULT_BODY_PROFILE, 'shoes');
    expect(shoeRec.size).toMatch(/^EU \d{2}$/);
  });

  it('computes bounded 3D avatar morph scales from body measurements', () => {
    const slim = computeAvatarMorphScales({
      ...DEFAULT_BODY_PROFILE,
      heightCm: 162,
      weightKg: 46,
      chestCm: 80,
      waistCm: 60,
      hipCm: 84,
    });
    const broad = computeAvatarMorphScales({
      ...DEFAULT_BODY_PROFILE,
      heightCm: 186,
      weightKg: 88,
      chestCm: 106,
      waistCm: 90,
      hipCm: 104,
    });

    expect(broad.heightScale).toBeGreaterThan(slim.heightScale);
    expect(broad.shoulderScale).toBeGreaterThan(slim.shoulderScale);
    expect(broad.waistScale).toBeGreaterThan(slim.waistScale);
    expect(broad.hipScale).toBeGreaterThan(slim.hipScale);
    expect(broad.heightScale).toBeLessThanOrEqual(1.16);
    expect(slim.waistScale).toBeGreaterThanOrEqual(0.76);
  });

  it('estimates retail commercial ROI impact cleanly', () => {
    const impact = estimateCommercialImpact(12, 3, 91);
    expect(impact.estimatedReturnDropPct).toBeGreaterThan(15);
    expect(impact.estimatedConversionLiftPct).toBeGreaterThan(10);
    expect(impact.engagementIndex).toBeGreaterThan(0);
  });
});
