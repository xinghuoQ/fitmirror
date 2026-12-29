import type { HarmonyReport } from './colorHarmony';
import { computeEditorialZIndex } from './outfitEngine';
import { recommendGarmentSize, type BodyProfile } from './sizeEngine';
import {
  CATEGORIES,
  DEFAULT_FIT_TRANSFORM,
  type GarmentCategory,
  type GarmentItem,
  type ModelPreset,
  type OutfitState,
  type ScenePreset,
} from '@/types/wardrobe';

export interface PosterPayload {
  model: ModelPreset;
  scene: ScenePreset;
  outfit: OutfitState;
  wornItems: Partial<Record<GarmentCategory, GarmentItem | null>>;
  harmony: HarmonyReport;
  bodyProfile: BodyProfile;
  customStageDataUrl?: string | null;
  title?: string;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const scale = Math.min(dw / img.width, dh / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function generateOotdPoster(payload: PosterPayload): Promise<string> {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法初始化海报画布');
  }

  // Editorial warm alabaster paper background
  ctx.fillStyle = '#F7F4EF';
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative outer border
  ctx.strokeStyle = '#E2DACD';
  ctx.lineWidth = 2;
  roundRect(ctx, 28, 28, W - 56, H - 56, 28);
  ctx.stroke();

  // Header masthead
  ctx.fillStyle = '#B08A5A';
  ctx.font = '600 18px "Inter", "PingFang SC", sans-serif';
  ctx.fillText('FITMIRROR ATELIER  ·  VIRTUAL LOOKBOOK PROPOSAL', 68, 86);

  ctx.fillStyle = '#181614';
  ctx.font = '700 44px Georgia, "Noto Serif SC", serif';
  ctx.fillText(payload.title || '今日高定穿搭方案书', 68, 142);

  const dateText = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  ctx.fillStyle = '#847D74';
  ctx.font = '500 20px "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(dateText, W - 68, 86);
  ctx.fillText(
    `${payload.bodyProfile.heightCm}cm / ${payload.bodyProfile.weightKg}kg`,
    W - 68,
    120
  );
  ctx.textAlign = 'left';

  // Main hero visual box (left/top visual stage)
  const stageX = 68;
  const stageY = 176;
  const stageW = 630;
  const stageH = 840;

  ctx.save();
  roundRect(ctx, stageX, stageY, stageW, stageH, 26);
  ctx.clip();

  if (payload.customStageDataUrl) {
    const snap = await loadImage(payload.customStageDataUrl);
    if (snap) {
      drawCover(ctx, snap, stageX, stageY, stageW, stageH);
    }
  } else {
    // Render editorial backdrop + model + layered garments at crisp 1080p scale
    ctx.fillStyle = '#EFEAE1';
    ctx.fillRect(stageX, stageY, stageW, stageH);

    if (payload.scene.imageUrl) {
      const bgImg = await loadImage(payload.scene.imageUrl);
      if (bgImg) drawCover(ctx, bgImg, stageX, stageY, stageW, stageH);
    }

    const modelImg = await loadImage(payload.model.imageUrl);
    if (modelImg) {
      ctx.save();
      ctx.shadowColor = 'rgba(24,22,20,0.22)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 14;
      drawContain(ctx, modelImg, stageX + 20, stageY + 24, stageW - 40, stageH - 48);
      ctx.restore();
    }

    const sortedCats = [...CATEGORIES].sort(
      (a, b) =>
        computeEditorialZIndex(a.id, payload.outfit.tuckTop) -
        computeEditorialZIndex(b.id, payload.outfit.tuckTop)
    );

    for (const cat of sortedCats) {
      const item = payload.wornItems[cat.id];
      if (!item) continue;
      const gImg = await loadImage(item.imageUrl);
      if (!gImg) continue;

      const anchor = payload.model.anchors[cat.id];
      const fit = payload.outfit.fits[cat.id] ?? DEFAULT_FIT_TRANSFORM;
      const cx = stageX + ((anchor.cx + fit.offsetX) / 100) * stageW;
      const cy = stageY + ((anchor.cy + fit.offsetY) / 100) * stageH;
      const gw = (anchor.width / 100) * stageW * fit.scale;
      const gh = (anchor.height / 100) * stageH * fit.scale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((fit.rotation * Math.PI) / 180);
      ctx.shadowColor = `rgba(24,22,20,${(fit.shadow * 0.34).toFixed(2)})`;
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 8;
      drawContain(ctx, gImg, -gw / 2, -gh / 2, gw, gh);
      ctx.restore();
    }
  }
  ctx.restore();

  // Right Spec Column (Score + Palette + SKU Items)
  const colX = 724;
  const colW = W - colX - 68;

  // Harmony Score Card
  ctx.fillStyle = '#181614';
  roundRect(ctx, colX, stageY, colW, 210, 22);
  ctx.fill();

  ctx.fillStyle = '#D6B485';
  ctx.font = '600 16px "Inter", sans-serif';
  ctx.fillText('STYLE HARMONY SCORE', colX + 24, stageY + 38);

  ctx.fillStyle = '#F7F4EF';
  ctx.font = '700 68px Georgia, serif';
  ctx.fillText(String(payload.harmony.score), colX + 24, stageY + 116);

  ctx.fillStyle = '#D6B485';
  ctx.font = '600 20px "PingFang SC", sans-serif';
  ctx.fillText(payload.harmony.ruleLabel, colX + 24, stageY + 158);

  // Palette swatches
  payload.harmony.palette.slice(0, 6).forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(colX + 36 + idx * 36, stageY + 186, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Worn Garment Spec Cards
  const activeList = CATEGORIES.map((cat) => ({
    cat,
    item: payload.wornItems[cat.id] ?? null,
  })).filter(
    (entry): entry is { cat: (typeof CATEGORIES)[number]; item: GarmentItem } =>
      Boolean(entry.item)
  );

  let cardY = stageY + 230;
  for (const { cat, item } of activeList.slice(0, 6)) {
    const rec = recommendGarmentSize(payload.bodyProfile, cat.id);
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, colX, cardY, colW, 92, 16);
    ctx.fill();
    ctx.strokeStyle = '#EAE4DA';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Swatch + thumbnail
    const thumb = await loadImage(item.imageUrl);
    ctx.fillStyle = '#F3EFE8';
    roundRect(ctx, colX + 12, cardY + 12, 68, 68, 12);
    ctx.fill();
    if (thumb) {
      drawContain(ctx, thumb, colX + 16, cardY + 16, 60, 60);
    }

    ctx.fillStyle = '#181614';
    ctx.font = '600 18px "PingFang SC", sans-serif';
    const shortName = item.name.length > 10 ? `${item.name.slice(0, 10)}…` : item.name;
    ctx.fillText(shortName, colX + 92, cardY + 38);

    ctx.fillStyle = '#847D74';
    ctx.font = '500 14px "Inter", "PingFang SC", sans-serif';
    ctx.fillText(`${cat.label} · 推荐 ${rec.size}`, colX + 92, cardY + 64);

    if (item.priceCny) {
      ctx.fillStyle = '#C4654A';
      ctx.font = '700 16px "Inter", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`¥${item.priceCny}`, colX + colW - 16, cardY + 64);
      ctx.textAlign = 'left';
    }

    cardY += 102;
  }

  // Bottom editorial summary bar
  const footY = 1054;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 68, footY, W - 136, 260, 24);
  ctx.fill();
  ctx.strokeStyle = '#E6DFD3';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const totalPrice = activeList.reduce((s, e) => s + (e.item.priceCny ?? 0), 0);

  ctx.fillStyle = '#B08A5A';
  ctx.font = '600 16px "Inter", sans-serif';
  ctx.fillText('STYLING EDITORIAL NOTES & COMMERCIAL SUMMARY', 102, footY + 46);

  ctx.fillStyle = '#181614';
  ctx.font = '600 24px "PingFang SC", sans-serif';
  ctx.fillText(payload.harmony.summary.slice(0, 34), 102, footY + 94);

  if (payload.harmony.tips[0]) {
    ctx.fillStyle = '#5C564F';
    ctx.font = '400 20px "PingFang SC", sans-serif';
    ctx.fillText(`建议：${payload.harmony.tips[0].slice(0, 38)}`, 102, footY + 138);
  }

  ctx.fillStyle = '#847D74';
  ctx.font = '500 18px "PingFang SC", sans-serif';
  ctx.fillText(
    `共 ${activeList.length} 件精选单品 · 模特：${payload.model.name} · 场景：${payload.scene.name}`,
    102,
    footY + 206
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#847D74';
  ctx.font = '500 18px "PingFang SC", sans-serif';
  ctx.fillText('整套参考总价', W - 102, footY + 178);
  ctx.fillStyle = '#181614';
  ctx.font = '700 42px Georgia, serif';
  ctx.fillText(`¥${totalPrice.toLocaleString()}`, W - 102, footY + 224);
  ctx.textAlign = 'left';

  // Footer signature
  ctx.fillStyle = '#847D74';
  ctx.font = '500 16px "Inter", sans-serif';
  ctx.fillText('Generated by FitMirror Atelier · https://xinghuoq.github.io/fitmirror/', 68, H - 58);

  return canvas.toDataURL('image/png', 0.96);
}
