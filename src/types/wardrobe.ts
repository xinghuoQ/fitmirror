export type GarmentCategory =
  | 'hat'
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'accessory';

export type GarmentSilhouette =
  | 'cap'
  | 'beret'
  | 'beanie'
  | 'trench'
  | 'jacket'
  | 'blazer'
  | 'tee'
  | 'longsleeve'
  | 'hoodie'
  | 'jeans'
  | 'cargo'
  | 'skirt'
  | 'sneakers'
  | 'boots'
  | 'loafers'
  | 'sunglasses'
  | 'bag'
  | 'scarf';

export type StyleTag =
  | '极简'
  | '法式'
  | '复古'
  | '街头'
  | '通勤'
  | '学院';

export type SeasonTag = '四季' | '春夏' | '秋冬';

export type MirrorMode = 'editorial' | 'fit3d' | 'compare' | 'flatlay';

export type ModelPresetId = 'female' | 'male' | 'stylized' | (string & {});

export type ScenePresetId = 'studio' | 'atelier' | 'street' | 'runway';

export type LightingPresetId = 'daylight' | 'golden' | 'spotlight' | 'editorial';

export type RunwayPoseId = 'idle' | 'runway' | 'chic' | 'turntable';

export type BodyShapeId = 'balanced' | 'slim' | 'athletic';

export type HairStyleId = 'bob' | 'long' | 'short' | 'bun';

export interface FitTransform {
  /** Horizontal offset as percentage of mirror width (-30 to +30) */
  offsetX: number;
  /** Vertical offset as percentage of mirror height (-30 to +30) */
  offsetY: number;
  /** Uniform scale multiplier (0.4 to 2.0) */
  scale: number;
  /** Rotation in degrees (-45 to +45) */
  rotation: number;
  /** Brightness / studio light blend (0.7 to 1.3) */
  brightness: number;
  /** Shadow intensity (0 to 1) */
  shadow: number;
}

export interface GarmentItem {
  id: string;
  name: string;
  category: GarmentCategory;
  silhouette: GarmentSilhouette;
  imageUrl: string;
  dominantColor: string;
  secondaryColors?: string[];
  tags: StyleTag[];
  season: SeasonTag;
  favorite?: boolean;
  isBuiltin?: boolean;
  createdAt: number;
  /** Default anchor tuning per model preset when first worn */
  defaultFit?: Partial<FitTransform>;
  /** Commercial SKU metadata for retail & proposal showcases */
  sku?: string;
  brand?: string;
  priceCny?: number;
  fabric?: string;
}

export interface TryOnTelemetry {
  tryOnEvents: number;
  modeSwitches: number;
  looksSaved: number;
  postersExported: number;
  customUploads: number;
  categoryHits: Record<GarmentCategory, number>;
  sessionStartedAt: number;
}

export type OutfitSlots = Record<GarmentCategory, string | null>;

export type OutfitFits = Partial<Record<GarmentCategory, FitTransform>>;

export interface OutfitState {
  slots: OutfitSlots;
  fits: OutfitFits;
  /** Whether the top is tucked into the bottom in 2D editorial view */
  tuckTop: boolean;
}

export interface LookMotionVideos {
  spin360?: string;
  action?: string;
  actionLabel?: string;
}

export interface SavedLook {
  id: string;
  name: string;
  occasion: string;
  outfit: OutfitState;
  modelId: ModelPresetId;
  sceneId: ScenePresetId;
  thumbnailUrl?: string;
  /** Flow-generated photorealistic studio render of this exact outfit */
  photorealisticUrl?: string;
  /** Flow Veo studio motion & interactive 360-degree scrubbable videos */
  motionVideos?: LookMotionVideos;
  createdAt: number;
  isCurated?: boolean;
}

export interface Avatar3DConfig {
  bodyShape: BodyShapeId;
  skinTone: string;
  hairColor: string;
  hairStyle: HairStyleId;
  lighting: LightingPresetId;
  pose: RunwayPoseId;
}

export interface CategoryMeta {
  id: GarmentCategory;
  label: string;
  enLabel: string;
  shortcut: string;
  zIndexBase: number;
  silhouettes: { id: GarmentSilhouette; label: string }[];
}

export interface ModelAnchorBox {
  /** Center X in percentage (0-100) of mirror canvas */
  cx: number;
  /** Center Y in percentage (0-100) of mirror canvas */
  cy: number;
  /** Base width in percentage of mirror canvas */
  width: number;
  /** Base height in percentage of mirror canvas */
  height: number;
}

export interface ModelPreset {
  id: ModelPresetId;
  name: string;
  subtitle: string;
  imageUrl: string;
  anchors: Record<GarmentCategory, ModelAnchorBox>;
  isCustom?: boolean;
}

export interface ScenePreset {
  id: ScenePresetId;
  name: string;
  enName: string;
  imageUrl?: string;
  gradient: string;
  darkUi?: boolean;
}

export interface WardrobeBackupBundle {
  version: number;
  exportedAt: string;
  customItems: GarmentItem[];
  savedLooks: SavedLook[];
  currentOutfit: OutfitState;
  avatar3D: Avatar3DConfig;
  /** Optional V7+ extensions preserved across backup/restore */
  customModels?: ModelPreset[];
  rackIds?: string[];
}

export const DEFAULT_FIT_TRANSFORM: FitTransform = {
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  rotation: 0,
  brightness: 1,
  shadow: 0.45,
};

export const EMPTY_OUTFIT_SLOTS: OutfitSlots = {
  hat: null,
  outerwear: null,
  top: null,
  bottom: null,
  shoes: null,
  accessory: null,
};

export const DEFAULT_AVATAR_3D: Avatar3DConfig = {
  bodyShape: 'balanced',
  skinTone: '#F2CBB8',
  hairColor: '#2E221B',
  hairStyle: 'bob',
  lighting: 'spotlight',
  pose: 'idle',
};

export const CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'hat',
    label: '帽子',
    enLabel: 'Headwear',
    shortcut: '1',
    zIndexBase: 55,
    silhouettes: [
      { id: 'cap', label: '棒球帽' },
      { id: 'beret', label: '贝雷帽' },
      { id: 'beanie', label: '针织冷帽' },
    ],
  },
  {
    id: 'outerwear',
    label: '外套',
    enLabel: 'Outerwear',
    shortcut: '2',
    zIndexBase: 45,
    silhouettes: [
      { id: 'trench', label: '经典风衣' },
      { id: 'jacket', label: '丹宁夹克' },
      { id: 'blazer', label: '廓形西装' },
    ],
  },
  {
    id: 'top',
    label: '上衣',
    enLabel: 'Tops',
    shortcut: '3',
    zIndexBase: 35,
    silhouettes: [
      { id: 'tee', label: '廓形T恤' },
      { id: 'longsleeve', label: '长袖衫' },
      { id: 'hoodie', label: '连帽卫衣' },
    ],
  },
  {
    id: 'bottom',
    label: '下装',
    enLabel: 'Bottoms',
    shortcut: '4',
    zIndexBase: 30,
    silhouettes: [
      { id: 'jeans', label: '直筒长裤' },
      { id: 'cargo', label: '工装阔腿裤' },
      { id: 'skirt', label: '百褶半身裙' },
    ],
  },
  {
    id: 'shoes',
    label: '鞋履',
    enLabel: 'Footwear',
    shortcut: '5',
    zIndexBase: 25,
    silhouettes: [
      { id: 'sneakers', label: '德训运动鞋' },
      { id: 'boots', label: '切尔西短靴' },
      { id: 'loafers', label: '复古乐福鞋' },
    ],
  },
  {
    id: 'accessory',
    label: '配饰',
    enLabel: 'Accessories',
    shortcut: '6',
    zIndexBase: 60,
    silhouettes: [
      { id: 'sunglasses', label: '复古墨镜' },
      { id: 'bag', label: '极简腋下包' },
      { id: 'scarf', label: '羊绒围巾' },
    ],
  },
] as const;

export const STYLE_TAGS: readonly StyleTag[] = [
  '极简',
  '法式',
  '复古',
  '街头',
  '通勤',
  '学院',
] as const;
