import type { GarmentCategory } from '@/types/wardrobe';

export type FitPreference = 'slim' | 'regular' | 'relaxed';
export type BodyGenderFrame = 'female' | 'male' | 'neutral';
export type ApparelSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
export type ZoneFitStatus = 'snug' | 'ideal' | 'roomy';

export interface BodyProfile {
  gender: BodyGenderFrame;
  heightCm: number;
  weightKg: number;
  chestCm: number;
  waistCm: number;
  hipCm: number;
  fitPreference: FitPreference;
}

export interface FitZoneScore {
  label: string;
  status: ZoneFitStatus;
  statusLabel: string;
  /** 0 (very tight) to 100 (very loose), ~50 is ideal */
  meter: number;
}

export interface SizeRecommendation {
  size: string;
  confidence: number;
  fitLabel: string;
  rationale: string;
  zones: FitZoneScore[];
}

export interface AvatarMorphScales {
  heightScale: number;
  shoulderScale: number;
  waistScale: number;
  hipScale: number;
  limbScale: number;
}

export interface CommercialImpactEstimate {
  estimatedReturnDropPct: number;
  estimatedConversionLiftPct: number;
  engagementIndex: number;
}

export const DEFAULT_BODY_PROFILE: BodyProfile = {
  gender: 'female',
  heightCm: 168,
  weightKg: 54,
  chestCm: 86,
  waistCm: 66,
  hipCm: 92,
  fitPreference: 'regular',
};

const SIZE_ORDER: readonly ApparelSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

interface SizeSpec {
  size: ApparelSize;
  chest: number;
  waist: number;
  hip: number;
  height: number;
}

const FEMALE_SIZE_CHART: readonly SizeSpec[] = [
  { size: 'XS', chest: 78, waist: 60, hip: 84, height: 156 },
  { size: 'S', chest: 82, waist: 63, hip: 88, height: 162 },
  { size: 'M', chest: 86, waist: 67, hip: 92, height: 168 },
  { size: 'L', chest: 91, waist: 72, hip: 97, height: 173 },
  { size: 'XL', chest: 97, waist: 78, hip: 103, height: 178 },
  { size: 'XXL', chest: 104, waist: 85, hip: 110, height: 182 },
];

const MALE_SIZE_CHART: readonly SizeSpec[] = [
  { size: 'XS', chest: 86, waist: 70, hip: 88, height: 164 },
  { size: 'S', chest: 90, waist: 74, hip: 92, height: 170 },
  { size: 'M', chest: 95, waist: 79, hip: 96, height: 175 },
  { size: 'L', chest: 100, waist: 84, hip: 100, height: 180 },
  { size: 'XL', chest: 106, waist: 90, hip: 105, height: 185 },
  { size: 'XXL', chest: 112, waist: 96, hip: 111, height: 190 },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function classifyZone(diffCm: number, label: string): FitZoneScore {
  // diffCm = garmentSpec - userMeasurement; positive means more room
  const meter = Math.round(clamp(50 + diffCm * 4.5, 10, 92));
  if (diffCm <= -3.5) {
    return { label, status: 'snug', statusLabel: '偏修身', meter };
  }
  if (diffCm >= 4.5) {
    return { label, status: 'roomy', statusLabel: '偏宽松', meter };
  }
  return { label, status: 'ideal', statusLabel: '贴合舒适', meter };
}

export function recommendGarmentSize(
  profile: BodyProfile,
  category: GarmentCategory
): SizeRecommendation {
  if (category === 'shoes') {
    const baseEu =
      profile.gender === 'male'
        ? Math.round(clamp((profile.heightCm - 100) * 0.28 + 20.5, 38, 46))
        : Math.round(clamp((profile.heightCm - 100) * 0.25 + 20, 35, 42));
    return {
      size: `EU ${baseEu}`,
      confidence: 88,
      fitLabel: '标准楦型',
      rationale: `基于身高 ${profile.heightCm}cm 与足型经验模型推荐 EU ${baseEu} 码，宽脚建议选大半码。`,
      zones: [
        { label: '脚长余量', status: 'ideal', statusLabel: '留余 5mm', meter: 54 },
        { label: '足背包裹', status: 'ideal', statusLabel: '贴合舒适', meter: 50 },
        { label: '后跟稳固', status: 'ideal', statusLabel: '贴合舒适', meter: 48 },
      ],
    };
  }

  if (category === 'hat' || category === 'accessory') {
    const size = profile.gender === 'male' && profile.heightCm >= 178 ? 'M/L (均码偏大)' : 'OS 均码';
    return {
      size,
      confidence: 95,
      fitLabel: '可调节设计',
      rationale: '配饰采用通用调节结构，适配 55–59cm 头围与日常穿搭比例。',
      zones: [
        { label: '佩戴舒适度', status: 'ideal', statusLabel: '无压迫感', meter: 52 },
        { label: '视觉比例', status: 'ideal', statusLabel: '协调修饰', meter: 50 },
      ],
    };
  }

  const chart = profile.gender === 'male' ? MALE_SIZE_CHART : FEMALE_SIZE_CHART;
  let bestIndex = 2;
  let bestLoss = Number.POSITIVE_INFINITY;

  chart.forEach((spec, idx) => {
    const loss =
      category === 'bottom'
        ? Math.abs(spec.waist - profile.waistCm) * 1.4 +
          Math.abs(spec.hip - profile.hipCm) * 1.1 +
          Math.abs(spec.height - profile.heightCm) * 0.35
        : Math.abs(spec.chest - profile.chestCm) * 1.35 +
          Math.abs(spec.waist - profile.waistCm) * 0.7 +
          Math.abs(spec.height - profile.heightCm) * 0.4;

    if (loss < bestLoss) {
      bestLoss = loss;
      bestIndex = idx;
    }
  });

  const prefShift =
    profile.fitPreference === 'relaxed'
      ? 1
      : profile.fitPreference === 'slim'
        ? -1
        : 0;
  const layerShift = category === 'outerwear' && profile.fitPreference !== 'slim' ? 0 : 0;
  const finalIdx = clamp(bestIndex + prefShift + layerShift, 0, SIZE_ORDER.length - 1);
  const spec = chart[finalIdx]!;

  const confidence = Math.round(clamp(96 - bestLoss * 0.65, 76, 97));
  const easeBonus =
    profile.fitPreference === 'relaxed' ? 3 : profile.fitPreference === 'slim' ? -2 : 0;

  const zones: FitZoneScore[] =
    category === 'bottom'
      ? [
          classifyZone(spec.waist - profile.waistCm + easeBonus, '腰围'),
          classifyZone(spec.hip - profile.hipCm + easeBonus, '臀围'),
          classifyZone((spec.height - profile.heightCm) * 0.5, '裤长/裙长'),
        ]
      : [
          classifyZone(spec.chest - profile.chestCm + easeBonus, '肩胸围'),
          classifyZone(spec.waist - profile.waistCm + easeBonus + 2, '腰腹余量'),
          classifyZone((spec.height - profile.heightCm) * 0.45, '衣长比例'),
        ];

  const fitMap: Record<FitPreference, string> = {
    slim: '修身利落版型',
    regular: '标准合身版型',
    relaxed: '松弛廓形余量',
  };

  const rationale =
    category === 'bottom'
      ? `匹配腰围 ${profile.waistCm}cm / 臀围 ${profile.hipCm}cm，${spec.size} 码在${fitMap[profile.fitPreference]}下活动自如。`
      : `匹配胸围 ${profile.chestCm}cm / 身高 ${profile.heightCm}cm，建议选择 ${spec.size} 码呈现${fitMap[profile.fitPreference]}。`;

  return {
    size: spec.size,
    confidence,
    fitLabel: fitMap[profile.fitPreference],
    rationale,
    zones,
  };
}

export function computeAvatarMorphScales(profile: BodyProfile): AvatarMorphScales {
  const refHeight = profile.gender === 'male' ? 176 : 168;
  const refChest = profile.gender === 'male' ? 95 : 86;
  const refWaist = profile.gender === 'male' ? 79 : 66;
  const refHip = profile.gender === 'male' ? 96 : 92;

  const heightScale = clamp(1 + (profile.heightCm - refHeight) * 0.0065, 0.88, 1.15);
  const shoulderScale = clamp(
    (profile.gender === 'male' ? 1.08 : 0.98) * (1 + (profile.chestCm - refChest) * 0.009),
    0.82,
    1.26
  );
  const waistScale = clamp(1 + (profile.waistCm - refWaist) * 0.011, 0.78, 1.28);
  const hipScale = clamp(
    (profile.gender === 'female' ? 1.04 : 0.96) * (1 + (profile.hipCm - refHip) * 0.009),
    0.82,
    1.25
  );
  const bmi = profile.weightKg / Math.pow(profile.heightCm / 100, 2);
  const limbScale = clamp(1 + (bmi - 20) * 0.025, 0.84, 1.22);

  return {
    heightScale,
    shoulderScale,
    waistScale,
    hipScale,
    limbScale,
  };
}

export function estimateCommercialImpact(
  tryOnCount: number,
  savedLooksCount: number,
  avgSizeConfidence: number
): CommercialImpactEstimate {
  const confidenceFactor = clamp((avgSizeConfidence - 70) / 30, 0.2, 1);
  const estimatedReturnDropPct = Math.round((18 + confidenceFactor * 14) * 10) / 10;
  const estimatedConversionLiftPct = Math.round(
    (14 + Math.min(tryOnCount, 20) * 0.65 + Math.min(savedLooksCount, 5) * 1.4) * 10
  ) / 10;
  const engagementIndex = Math.min(
    99,
    Math.round(52 + tryOnCount * 2.8 + savedLooksCount * 6)
  );

  return {
    estimatedReturnDropPct,
    estimatedConversionLiftPct,
    engagementIndex,
  };
}
