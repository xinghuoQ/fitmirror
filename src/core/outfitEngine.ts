import {
  CATEGORIES,
  DEFAULT_AVATAR_3D,
  DEFAULT_FIT_TRANSFORM,
  EMPTY_OUTFIT_SLOTS,
  type Avatar3DConfig,
  type FitTransform,
  type GarmentCategory,
  type GarmentItem,
  type OutfitSlots,
  type OutfitState,
  type StyleTag,
  type WardrobeBackupBundle,
} from '@/types/wardrobe';

export interface OutfitHistory {
  past: OutfitState[];
  present: OutfitState;
  future: OutfitState[];
}

const VALID_CATEGORIES = new Set<GarmentCategory>(CATEGORIES.map((c) => c.id));

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function sanitizeFitTransform(
  fit?: Partial<FitTransform>
): FitTransform {
  return {
    offsetX: clamp(fit?.offsetX ?? DEFAULT_FIT_TRANSFORM.offsetX, -30, 30),
    offsetY: clamp(fit?.offsetY ?? DEFAULT_FIT_TRANSFORM.offsetY, -30, 30),
    scale: clamp(fit?.scale ?? DEFAULT_FIT_TRANSFORM.scale, 0.4, 2.0),
    rotation: clamp(fit?.rotation ?? DEFAULT_FIT_TRANSFORM.rotation, -45, 45),
    brightness: clamp(
      fit?.brightness ?? DEFAULT_FIT_TRANSFORM.brightness,
      0.7,
      1.3
    ),
    shadow: clamp(fit?.shadow ?? DEFAULT_FIT_TRANSFORM.shadow, 0, 1),
  };
}

export function createInitialOutfit(
  slots?: Partial<OutfitSlots>,
  tuckTop = false
): OutfitState {
  return {
    slots: { ...EMPTY_OUTFIT_SLOTS, ...slots },
    fits: {},
    tuckTop,
  };
}

export function toggleGarmentInOutfit(
  outfit: OutfitState,
  item: GarmentItem
): OutfitState {
  const isAlreadyWorn = outfit.slots[item.category] === item.id;
  if (isAlreadyWorn) {
    const nextFits = { ...outfit.fits };
    delete nextFits[item.category];
    return {
      ...outfit,
      slots: {
        ...outfit.slots,
        [item.category]: null,
      },
      fits: nextFits,
    };
  }

  return {
    ...outfit,
    slots: {
      ...outfit.slots,
      [item.category]: item.id,
    },
    fits: {
      ...outfit.fits,
      [item.category]: sanitizeFitTransform(item.defaultFit),
    },
  };
}

export function updateSlotFit(
  outfit: OutfitState,
  category: GarmentCategory,
  patch: Partial<FitTransform>
): OutfitState {
  const current = outfit.fits[category] ?? DEFAULT_FIT_TRANSFORM;
  return {
    ...outfit,
    fits: {
      ...outfit.fits,
      [category]: sanitizeFitTransform({ ...current, ...patch }),
    },
  };
}

export function resetSlotFit(
  outfit: OutfitState,
  category: GarmentCategory,
  defaultFit?: Partial<FitTransform>
): OutfitState {
  return {
    ...outfit,
    fits: {
      ...outfit.fits,
      [category]: sanitizeFitTransform(defaultFit),
    },
  };
}

export function toggleTuckTop(outfit: OutfitState): OutfitState {
  return {
    ...outfit,
    tuckTop: !outfit.tuckTop,
  };
}

export function clearOutfit(): OutfitState {
  return createInitialOutfit();
}

export function computeEditorialZIndex(
  category: GarmentCategory,
  tuckTop: boolean
): number {
  if (tuckTop) {
    if (category === 'top') return 28;
    if (category === 'bottom') return 36;
  }
  const meta = CATEGORIES.find((c) => c.id === category);
  return meta?.zIndexBase ?? 30;
}

export function createHistory(initial: OutfitState): OutfitHistory {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function pushHistory(
  history: OutfitHistory,
  next: OutfitState,
  limit = 30
): OutfitHistory {
  const past = [...history.past, history.present].slice(-limit);
  return {
    past,
    present: next,
    future: [],
  };
}

export function undoHistory(history: OutfitHistory): OutfitHistory {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoHistory(history: OutfitHistory): OutfitHistory {
  if (history.future.length === 0) return history;
  const next = history.future[0]!;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

function pickFrom<T>(items: T[], rng: () => number): T | null {
  if (items.length === 0) return null;
  const idx = Math.floor(clamp(rng(), 0, 0.999999) * items.length);
  return items[idx] ?? null;
}

export function generateStyledOutfit(
  wardrobe: GarmentItem[],
  theme: StyleTag | 'random',
  rng: () => number = Math.random
): OutfitState {
  const pickForCategory = (
    category: GarmentCategory,
    optionalChance = 1
  ): GarmentItem | null => {
    if (optionalChance < 1 && rng() > optionalChance) {
      return null;
    }
    const allInCat = wardrobe.filter((g) => g.category === category);
    if (allInCat.length === 0) return null;
    if (theme === 'random') return pickFrom(allInCat, rng);
    const matching = allInCat.filter((g) => g.tags.includes(theme));
    return pickFrom(matching.length > 0 ? matching : allInCat, rng);
  };

  const chosen: Partial<Record<GarmentCategory, GarmentItem | null>> = {
    top: pickForCategory('top', 1),
    bottom: pickForCategory('bottom', 1),
    shoes: pickForCategory('shoes', 1),
    outerwear: pickForCategory('outerwear', 0.72),
    hat: pickForCategory('hat', 0.55),
    accessory: pickForCategory('accessory', 0.75),
  };

  const slots: OutfitSlots = { ...EMPTY_OUTFIT_SLOTS };
  const fits: OutfitState['fits'] = {};

  for (const cat of CATEGORIES) {
    const picked = chosen[cat.id];
    if (picked) {
      slots[cat.id] = picked.id;
      if (picked.defaultFit) {
        fits[cat.id] = sanitizeFitTransform(picked.defaultFit);
      }
    }
  }

  return {
    slots,
    fits,
    tuckTop: theme === '法式' || theme === '通勤' || theme === '学院',
  };
}

export function serializeBackup(
  bundle: Omit<WardrobeBackupBundle, 'version' | 'exportedAt'>
): string {
  const payload: WardrobeBackupBundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...bundle,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackup(json: string): WardrobeBackupBundle {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('备份文件格式无效：不是合法的 JSON');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('备份文件内容为空或结构错误');
  }

  const record = raw as Record<string, unknown>;
  if (record.version !== 1) {
    throw new Error(`不支持的备份版本: ${String(record.version)}`);
  }

  if (!Array.isArray(record.customItems) || !Array.isArray(record.savedLooks)) {
    throw new Error('备份文件缺少衣橱或造型本字段');
  }

  const validItems = record.customItems.filter(
    (item): item is GarmentItem =>
      Boolean(
        item &&
          typeof item === 'object' &&
          typeof (item as GarmentItem).id === 'string' &&
          typeof (item as GarmentItem).name === 'string' &&
          typeof (item as GarmentItem).imageUrl === 'string' &&
          VALID_CATEGORIES.has((item as GarmentItem).category)
      )
  );

  const rawOutfit = (record.currentOutfit ?? {}) as Partial<OutfitState>;
  const currentOutfit: OutfitState = {
    slots: { ...EMPTY_OUTFIT_SLOTS, ...(rawOutfit.slots ?? {}) },
    fits: rawOutfit.fits ?? {},
    tuckTop: Boolean(rawOutfit.tuckTop),
  };

  const avatar3D: Avatar3DConfig = {
    ...DEFAULT_AVATAR_3D,
    ...((record.avatar3D as Partial<Avatar3DConfig>) ?? {}),
  };

  const customModels = Array.isArray(record.customModels)
    ? record.customModels.filter(
        (m): m is NonNullable<WardrobeBackupBundle['customModels']>[number] =>
          Boolean(
            m &&
              typeof m === 'object' &&
              typeof (m as { id?: unknown }).id === 'string' &&
              typeof (m as { imageUrl?: unknown }).imageUrl === 'string'
          )
      )
    : undefined;

  const rackIds = Array.isArray(record.rackIds)
    ? record.rackIds.filter((id): id is string => typeof id === 'string')
    : undefined;

  return {
    version: 1,
    exportedAt:
      typeof record.exportedAt === 'string'
        ? record.exportedAt
        : new Date().toISOString(),
    customItems: validItems,
    savedLooks: record.savedLooks as WardrobeBackupBundle['savedLooks'],
    currentOutfit,
    avatar3D,
    ...(customModels ? { customModels } : {}),
    ...(rackIds ? { rackIds } : {}),
  };
}
