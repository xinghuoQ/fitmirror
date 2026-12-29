import type { GarmentItem } from '@/types/wardrobe';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface LabColor {
  l: number;
  a: number;
  b: number;
}

export type HarmonyRule =
  | 'empty'
  | 'single'
  | 'monochromatic'
  | 'analogous'
  | 'complementary'
  | 'neutral_anchor'
  | 'triadic'
  | 'eclectic';

export interface HarmonyReport {
  score: number;
  rule: HarmonyRule;
  ruleLabel: string;
  palette: string[];
  accentCount: number;
  summary: string;
  tips: string[];
}

const FALLBACK_RGB: RgbColor = { r: 128, g: 128, b: 128 };

export function hexToRgb(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0]! + cleaned[0]!, 16);
    const g = parseInt(cleaned[1]! + cleaned[1]!, 16);
    const b = parseInt(cleaned[2]! + cleaned[2]!, 16);
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  return { ...FALLBACK_RGB };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return { h: (h / 6) * 360, s: s * 100, l: l * 100 };
}

function linearizeChannel(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function labPivot(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

export function rgbToLab({ r, g, b }: RgbColor): LabColor {
  const rl = linearizeChannel(r);
  const gl = linearizeChannel(g);
  const bl = linearizeChannel(b);

  // sRGB to XYZ (D65)
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;

  const fx = labPivot(x);
  const fy = labPivot(y);
  const fz = labPivot(z);

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function deltaE(lab1: LabColor, lab2: LabColor): number {
  const dl = lab1.l - lab2.l;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  return Math.sqrt(dl * dl + da * da + db * db);
}

export function isNeutralColor(hex: string): boolean {
  const rgb = hexToRgb(hex);
  const { s, l } = rgbToHsl(rgb);
  const lab = rgbToLab(rgb);
  const chroma = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
  return chroma < 14 || s < 16 || l > 91 || l < 13;
}

export function extractDominantColors(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  count = 3
): string[] {
  const totalPixels = width * height;
  const step = Math.max(1, Math.floor(totalPixels / 12000));
  const buckets = new Map<
    string,
    { rSum: number; gSum: number; bSum: number; weight: number }
  >();

  for (let p = 0; p < totalPixels; p += step) {
    const idx = p * 4;
    const alpha = data[idx + 3] ?? 0;
    if (alpha < 160) continue;

    const r = data[idx] ?? 0;
    const g = data[idx + 1] ?? 0;
    const b = data[idx + 2] ?? 0;
    const qr = r >> 4;
    const qg = g >> 4;
    const qb = b >> 4;
    const key = `${qr}-${qg}-${qb}`;

    const entry = buckets.get(key);
    if (entry) {
      entry.rSum += r;
      entry.gSum += g;
      entry.bSum += b;
      entry.weight += 1;
    } else {
      buckets.set(key, { rSum: r, gSum: g, bSum: b, weight: 1 });
    }
  }

  if (buckets.size === 0) {
    return ['#847D74'];
  }

  const ranked = [...buckets.values()]
    .sort((a, b) => b.weight - a.weight)
    .map((bucket) => ({
      rgb: {
        r: Math.round(bucket.rSum / bucket.weight),
        g: Math.round(bucket.gSum / bucket.weight),
        b: Math.round(bucket.bSum / bucket.weight),
      },
      lab: rgbToLab({
        r: Math.round(bucket.rSum / bucket.weight),
        g: Math.round(bucket.gSum / bucket.weight),
        b: Math.round(bucket.bSum / bucket.weight),
      }),
    }));

  const selected: typeof ranked = [];
  for (const candidate of ranked) {
    const tooClose = selected.some((existing) => deltaE(existing.lab, candidate.lab) < 18);
    if (!tooClose) {
      selected.push(candidate);
    }
    if (selected.length >= count) break;
  }

  return selected.map((c) => rgbToHex(c.rgb));
}

function hueDiff(h1: number, h2: number): number {
  const raw = Math.abs(h1 - h2) % 360;
  return raw > 180 ? 360 - raw : raw;
}

function clusterHues(hues: number[]): number[] {
  const clusters: number[] = [];
  for (const hue of hues) {
    if (!clusters.some((c) => hueDiff(c, hue) < 18)) {
      clusters.push(hue);
    }
  }
  return clusters;
}

export function analyzeOutfitHarmony(items: GarmentItem[]): HarmonyReport {
  if (items.length === 0) {
    return {
      score: 0,
      rule: 'empty',
      ruleLabel: '待搭配造型',
      palette: [],
      accentCount: 0,
      summary: '从左侧衣橱挑选单品，开启今日高定穿搭诊断。',
      tips: ['点击任意上衣、下装或外套即可实时上身试穿。'],
    };
  }

  const uniquePalette: string[] = [];
  for (const item of items) {
    const hex = item.dominantColor.toUpperCase();
    if (!uniquePalette.includes(hex)) {
      uniquePalette.push(hex);
    }
  }

  if (items.length === 1) {
    return {
      score: 76,
      rule: 'single',
      ruleLabel: '单品起稿',
      palette: uniquePalette,
      accentCount: isNeutralColor(uniquePalette[0]!) ? 0 : 1,
      summary: '已选定核心单品，继续叠加下装或外套以完善廓形比例。',
      tips: ['遵循「全身不超过 3 个主色」原则，更显高级质感。'],
    };
  }

  const chromaticHues: number[] = [];
  let neutralCount = 0;

  for (const hex of uniquePalette) {
    if (isNeutralColor(hex)) {
      neutralCount += 1;
    } else {
      chromaticHues.push(rgbToHsl(hexToRgb(hex)).h);
    }
  }

  const hueClusters = clusterHues(chromaticHues);
  const accentCount = hueClusters.length;
  const hasOuterLayer = items.some((i) => i.category === 'outerwear');
  const hasAccessory = items.some((i) => i.category === 'accessory' || i.category === 'hat');
  const layerBonus = (hasOuterLayer ? 3 : 0) + (hasAccessory ? 3 : 0);

  if (accentCount === 0) {
    return {
      score: Math.min(98, 90 + layerBonus),
      rule: 'neutral_anchor',
      ruleLabel: '极简中性美学',
      palette: uniquePalette,
      accentCount: 0,
      summary: '纯粹的黑、白、米、灰与大地色层次克制耐看，自带高级秀场松弛感。',
      tips: hasAccessory
        ? ['材质与明暗对比已很均衡，可直接导出 OOTD 海报留念。']
        : ['可点缀一件焦糖皮包或玳瑁墨镜，为极简造型增添视觉焦点。'],
    };
  }

  if (accentCount === 1) {
    const isMono = chromaticHues.length >= 2 && neutralCount === 0;
    return {
      score: Math.min(99, (isMono ? 92 : 91) + layerBonus),
      rule: isMono ? 'monochromatic' : 'neutral_anchor',
      ruleLabel: isMono ? '同色系顺色层次' : '中性色锚定法则',
      palette: uniquePalette,
      accentCount: 1,
      summary: isMono
        ? '同色系深浅渐进过渡，视觉纵向延展，高级感拉满。'
        : '大面积中性基底衬托单一视觉主色，干净利落不杂乱。',
      tips: [
        hasOuterLayer
          ? '内外层次明晰，可尝试「塞衣角」进一步优化腰线比例。'
          : '叠加一件廓形外套或配饰可让整套穿搭更具完整度。',
      ],
    };
  }

  if (accentCount === 2) {
    const diff = hueDiff(hueClusters[0]!, hueClusters[1]!);
    if (diff <= 55) {
      return {
        score: Math.min(97, 88 + layerBonus),
        rule: 'analogous',
        ruleLabel: '邻近色柔和过渡',
        palette: uniquePalette,
        accentCount: 2,
        summary: '双色色相相近且过渡自然，整体氛围温润统一。',
        tips: ['保持鞋履或帽饰与主色呼应，能让造型更显精致。'],
      };
    }
    if (diff >= 135) {
      return {
        score: Math.min(96, 86 + layerBonus),
        rule: 'complementary',
        ruleLabel: '互补撞色焦点',
        palette: uniquePalette,
        accentCount: 2,
        summary: '冷暖互补色形成鲜明张力，街拍回头率极高。',
        tips: [
          neutralCount > 0
            ? '中性单品有效缓冲了撞色冲击，视觉平衡恰到好处。'
            : '建议加入白色或炭灰中性单品做过渡，让撞色更显质感。',
        ],
      };
    }
    return {
      score: Math.min(93, 83 + layerBonus),
      rule: 'triadic',
      ruleLabel: '明快对比配色',
      palette: uniquePalette,
      accentCount: 2,
      summary: '双色对比明快有活力，兼具日常实穿与个人风格。',
      tips: ['遵循主色 70% + 辅助色 30% 面积分配效果最佳。'],
    };
  }

  if (accentCount === 3) {
    return {
      score: Math.min(89, 78 + layerBonus),
      rule: 'triadic',
      ruleLabel: '三色复古碰撞',
      palette: uniquePalette,
      accentCount: 3,
      summary: '多色层次丰富大胆，带有复古杂志大片张力。',
      tips: ['可将鞋履或外套换成黑/白/米中性色，进一步收敛视觉重心。'],
    };
  }

  return {
    score: Math.max(58, 72 - (accentCount - 3) * 6),
    rule: 'eclectic',
    ruleLabel: '高饱和多元混搭',
    palette: uniquePalette,
    accentCount,
    summary: `当前包含 ${accentCount} 个独立色系，色彩焦点略分散。`,
    tips: [
      '建议将其中 1–2 件单品替换为米白、炭黑或丹宁蓝以回归「三色原则」。',
      '试试右侧的「一键灵感搭配」，快速生成高协调度造型。',
    ],
  };
}
