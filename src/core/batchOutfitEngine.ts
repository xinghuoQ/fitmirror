import { analyzeOutfitHarmony, type HarmonyReport } from './colorHarmony';
import { createInitialOutfit } from './outfitEngine';
import type {
  GarmentCategory,
  GarmentItem,
  GarmentSilhouette,
  OutfitState,
  StyleTag,
} from '@/types/wardrobe';

export interface InferredGarmentType {
  category: GarmentCategory;
  silhouette: GarmentSilhouette;
}

export interface RankedOutfitCandidate {
  id: string;
  title: string;
  outfit: OutfitState;
  items: GarmentItem[];
  harmony: HarmonyReport;
  customItemCount: number;
}

export interface OutfitMatrixOptions {
  prioritizeCustom?: boolean;
  maxOutfits?: number;
  includeOuterwear?: boolean;
  styleFilter?: StyleTag | 'all';
}

export function inferCategoryFromFilename(filename: string): InferredGarmentType {
  const lower = filename.toLowerCase();

  if (/风衣|trench/.test(lower)) return { category: 'outerwear', silhouette: 'trench' };
  if (/西装|blazer|suit/.test(lower)) return { category: 'outerwear', silhouette: 'blazer' };
  if (/外套|夹克|大衣|羽绒|棉服|皮衣|开衫|jacket|coat|outer|cardigan/.test(lower)) {
    return { category: 'outerwear', silhouette: 'jacket' };
  }

  if (/裙|skirt|dress/.test(lower)) return { category: 'bottom', silhouette: 'skirt' };
  if (/工装|阔腿|cargo|wide/.test(lower)) return { category: 'bottom', silhouette: 'cargo' };
  if (/裤|牛仔|jeans|pants|trouser|short|bottom/.test(lower)) {
    return { category: 'bottom', silhouette: 'jeans' };
  }

  if (/靴|boot|chelsea/.test(lower)) return { category: 'shoes', silhouette: 'boots' };
  if (/乐福|皮鞋|玛丽珍|高跟|loafer|heel|oxford/.test(lower)) {
    return { category: 'shoes', silhouette: 'loafers' };
  }
  if (/鞋|运动|帆布|板鞋|德训|shoe|sneaker|trainer/.test(lower)) {
    return { category: 'shoes', silhouette: 'sneakers' };
  }

  if (/卫衣|hoodie|sweatshirt/.test(lower)) return { category: 'top', silhouette: 'hoodie' };

  if (/贝雷|beret/.test(lower)) return { category: 'hat', silhouette: 'beret' };
  if (/冷帽|毛线帽|针织帽|beanie/.test(lower)) return { category: 'hat', silhouette: 'beanie' };
  if (/帽|cap|hat|bucket/.test(lower)) return { category: 'hat', silhouette: 'cap' };

  if (/墨镜|眼镜|sunglass|glass/.test(lower)) {
    return { category: 'accessory', silhouette: 'sunglasses' };
  }
  if (/围巾|丝巾|领带|scarf/.test(lower)) return { category: 'accessory', silhouette: 'scarf' };
  if (/包|袋|配饰|项链|腰带|bag|tote|belt|acc/.test(lower)) {
    return { category: 'accessory', silhouette: 'bag' };
  }

  if (/衬衫|长袖|毛衣|针织|打底|shirt|sweater|knit|long/.test(lower)) {
    return { category: 'top', silhouette: 'longsleeve' };
  }

  return { category: 'top', silhouette: 'tee' };
}

function sortPool(items: GarmentItem[], prioritizeCustom: boolean): GarmentItem[] {
  return [...items].sort((a, b) => {
    if (prioritizeCustom) {
      const aCustom = a.isBuiltin ? 0 : 1;
      const bCustom = b.isBuiltin ? 0 : 1;
      if (aCustom !== bCustom) return bCustom - aCustom;
    }
    return b.createdAt - a.createdAt;
  });
}

export function generateOutfitMatrix(
  wardrobe: GarmentItem[],
  options: OutfitMatrixOptions = {}
): RankedOutfitCandidate[] {
  const {
    prioritizeCustom = true,
    maxOutfits = 12,
    includeOuterwear = true,
    styleFilter = 'all',
  } = options;

  const filterByStyle = (list: GarmentItem[]) => {
    if (styleFilter === 'all') return list;
    const matched = list.filter((g) => g.tags.includes(styleFilter));
    return matched.length > 0 ? matched : list;
  };

  const tops = sortPool(
    filterByStyle(wardrobe.filter((g) => g.category === 'top')),
    prioritizeCustom
  ).slice(0, 8);
  const bottoms = sortPool(
    filterByStyle(wardrobe.filter((g) => g.category === 'bottom')),
    prioritizeCustom
  ).slice(0, 6);
  const outerList = includeOuterwear
    ? sortPool(
        filterByStyle(wardrobe.filter((g) => g.category === 'outerwear')),
        prioritizeCustom
      ).slice(0, 4)
    : [];
  const shoes = sortPool(
    filterByStyle(wardrobe.filter((g) => g.category === 'shoes')),
    prioritizeCustom
  ).slice(0, 4);
  const hats = sortPool(
    filterByStyle(wardrobe.filter((g) => g.category === 'hat')),
    prioritizeCustom
  ).slice(0, 3);
  const accs = sortPool(
    filterByStyle(wardrobe.filter((g) => g.category === 'accessory')),
    prioritizeCustom
  ).slice(0, 3);

  if (tops.length === 0 && bottoms.length === 0) {
    return [];
  }

  const effectiveTops: Array<GarmentItem | null> = tops.length > 0 ? tops : [null];
  const effectiveBottoms: Array<GarmentItem | null> =
    bottoms.length > 0 ? bottoms : [null];
  const outerChoices: Array<GarmentItem | null> = includeOuterwear
    ? [null, ...outerList]
    : [null];

  const candidates: RankedOutfitCandidate[] = [];
  const seenKeys = new Set<string>();

  let comboIdx = 0;
  for (const top of effectiveTops) {
    for (const bottom of effectiveBottoms) {
      for (const outer of outerChoices) {
        const shoe = shoes.length > 0 ? shoes[comboIdx % shoes.length]! : null;
        const hat =
          hats.length > 0 && comboIdx % 3 === 0 ? hats[comboIdx % hats.length]! : null;
        const acc =
          accs.length > 0 && comboIdx % 2 === 0 ? accs[comboIdx % accs.length]! : null;
        comboIdx += 1;

        const key = [
          hat?.id ?? '-',
          outer?.id ?? '-',
          top?.id ?? '-',
          bottom?.id ?? '-',
          shoe?.id ?? '-',
          acc?.id ?? '-',
        ].join('|');

        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const items = [hat, outer, top, bottom, shoe, acc].filter(
          (x): x is GarmentItem => Boolean(x)
        );
        if (items.length < 2) continue;

        const harmony = analyzeOutfitHarmony(items);
        const customItemCount = items.filter((i) => !i.isBuiltin).length;
        const outfit = createInitialOutfit(
          {
            hat: hat?.id ?? null,
            outerwear: outer?.id ?? null,
            top: top?.id ?? null,
            bottom: bottom?.id ?? null,
            shoes: shoe?.id ?? null,
            accessory: acc?.id ?? null,
          },
          Boolean(bottom?.silhouette === 'skirt' || outer?.silhouette === 'blazer')
        );

        const leadName = outer?.name ?? top?.name ?? bottom?.name ?? '精选组合';
        const pairName = bottom?.name ?? top?.name ?? '';
        const title =
          pairName && pairName !== leadName
            ? `${leadName.slice(0, 6)} × ${pairName.slice(0, 6)}`
            : leadName;

        candidates.push({
          id: `matrix-${comboIdx}`,
          title,
          outfit,
          items,
          harmony,
          customItemCount,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    if (prioritizeCustom && a.customItemCount !== b.customItemCount) {
      return b.customItemCount - a.customItemCount;
    }
    return b.harmony.score - a.harmony.score;
  });

  // Encourage visual diversity across the returned top N (avoid repeating identical top+bottom)
  const diverse: RankedOutfitCandidate[] = [];
  const usedPairs = new Set<string>();
  for (const cand of candidates) {
    const pairKey = `${cand.outfit.slots.top ?? ''}_${cand.outfit.slots.bottom ?? ''}_${cand.outfit.slots.outerwear ?? ''}`;
    if (usedPairs.has(pairKey)) continue;
    usedPairs.add(pairKey);
    diverse.push(cand);
    if (diverse.length >= maxOutfits) break;
  }

  return diverse;
}
