import * as THREE from 'three';
import type { AvatarMorphScales } from '@/core/sizeEngine';
import type { GarmentCategory, GarmentItem } from '@/types/wardrobe';
import type { AvatarRig } from './AvatarBuilder';

export interface GarmentMeshController {
  applyItem(item: GarmentItem | null, category: GarmentCategory, morphs: AvatarMorphScales): void;
  updateMorphs(morphs: AvatarMorphScales, currentItems: Partial<Record<GarmentCategory, GarmentItem | null>>): void;
  dispose(): void;
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        m.dispose();
      });
    }
  });
  group.clear();
}

function loadGarmentTexture(
  loader: THREE.TextureLoader,
  url: string,
  onReady: (tex: THREE.Texture) => void
) {
  loader.load(
    url,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      onReady(tex);
    },
    undefined,
    () => {
      // Fallback safely to fabric color if image fails to load
    }
  );
}

function createFrontOverlayPlane(
  width: number,
  height: number,
  loader: THREE.TextureLoader,
  imageUrl: string,
  zOffset: number,
  curveRadius = 0.24
): THREE.Mesh {
  const segX = 14;
  const geo = new THREE.PlaneGeometry(width, height, segX, 1);
  const pos = geo.attributes.position;
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const angle = x / curveRadius;
      pos.setX(i, Math.sin(angle) * curveRadius);
      pos.setZ(i, (Math.cos(angle) - 1) * curveRadius + zOffset);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  loadGarmentTexture(loader, imageUrl, (tex) => {
    mat.map = tex;
    mat.needsUpdate = true;
  });

  return new THREE.Mesh(geo, mat);
}

export function createGarmentMeshController(rig: AvatarRig): GarmentMeshController {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  const containers: Record<GarmentCategory, THREE.Group> = {
    hat: new THREE.Group(),
    outerwear: new THREE.Group(),
    top: new THREE.Group(),
    bottom: new THREE.Group(),
    shoes: new THREE.Group(),
    accessory: new THREE.Group(),
  };

  rig.headGroup.add(containers.hat);
  rig.breathGroup.add(containers.outerwear);
  rig.breathGroup.add(containers.top);
  rig.breathGroup.add(containers.bottom);
  rig.breathGroup.add(containers.shoes);
  rig.breathGroup.add(containers.accessory);

  const buildHat = (item: GarmentItem) => {
    const group = containers.hat;
    const baseMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.dominantColor),
      roughness: 0.72,
    });

    if (item.silhouette === 'beret') {
      const beretGeo = new THREE.CylinderGeometry(0.195, 0.16, 0.078, 28);
      const beret = new THREE.Mesh(beretGeo, baseMat);
      beret.position.set(0.02, 0.175, -0.01);
      beret.rotation.z = -0.2;
      beret.rotation.x = -0.08;
      beret.castShadow = true;
      group.add(beret);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.032, 8), baseMat);
      stem.position.set(0.03, 0.22, -0.015);
      stem.rotation.z = -0.2;
      group.add(stem);
    } else if (item.silhouette === 'beanie') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.184, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
        baseMat
      );
      dome.scale.set(1.02, 1.15, 1.04);
      dome.position.set(0, 0.068, -0.008);
      dome.castShadow = true;
      group.add(dome);

      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.178, 0.026, 12, 28),
        baseMat
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 0.082, -0.008);
      group.add(cuff);
    } else {
      // Baseball cap
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.184, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
        baseMat
      );
      dome.position.set(0, 0.072, -0.008);
      dome.castShadow = true;
      group.add(dome);

      const visorGeo = new THREE.CylinderGeometry(0.165, 0.18, 0.014, 20, 1, false, -Math.PI * 0.34, Math.PI * 0.68);
      const visor = new THREE.Mesh(visorGeo, baseMat);
      visor.position.set(0, 0.078, 0.082);
      visor.rotation.x = 0.12;
      visor.castShadow = true;
      group.add(visor);

      const emblem = createFrontOverlayPlane(0.11, 0.08, loader, item.imageUrl, 0.186, 0.19);
      emblem.position.set(0, 0.132, 0);
      group.add(emblem);
    }
  };

  const buildTop = (item: GarmentItem, morphs: AvatarMorphScales) => {
    const group = containers.top;
    const s = morphs.shoulderScale;
    const w = morphs.waistScale;
    const h = morphs.hipScale;

    const fabricMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.dominantColor),
      roughness: 0.78,
    });

    const pts = [
      new THREE.Vector2(0.165 * h, 0.94),
      new THREE.Vector2(0.162 * w, 1.07),
      new THREE.Vector2(0.176 * s, 1.24),
      new THREE.Vector2(0.205 * s, 1.42),
      new THREE.Vector2(0.148 * s, 1.50),
      new THREE.Vector2(0.085, 1.51),
    ];
    const shellGeo = new THREE.LatheGeometry(pts, 32);
    shellGeo.scale(1.13, 1, 0.82);
    const shell = new THREE.Mesh(shellGeo, fabricMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    group.add(shell);

    // Sleeves with integrated deltoid shoulder caps (eliminates shoulder gap)
    const isShort = item.silhouette === 'tee';
    const sleeveLen = isShort ? 0.21 : 0.44;
    const sleeveY = isShort ? 1.33 : 1.21;
    [-1, 1].forEach((side) => {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.068 * morphs.limbScale, 16, 14),
        fabricMat
      );
      cap.position.set(side * 0.19 * s, 1.43, 0);
      cap.castShadow = true;
      group.add(cap);

      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062 * morphs.limbScale, 0.055 * morphs.limbScale, sleeveLen, 16),
        fabricMat
      );
      sleeve.position.set(side * (0.205 * s + (isShort ? 0.008 : 0.02)), sleeveY, 0.01);
      sleeve.rotation.z = side * 0.11;
      sleeve.castShadow = true;
      group.add(sleeve);
    });

    if (item.silhouette === 'hoodie') {
      const hood = new THREE.Mesh(
        new THREE.TorusGeometry(0.115, 0.042, 12, 24),
        fabricMat
      );
      hood.rotation.x = Math.PI / 2 + 0.35;
      hood.position.set(0, 1.50, -0.05);
      group.add(hood);
    }

    // Front photo texture artwork mapped cleanly across the chest
    const front = createFrontOverlayPlane(0.36 * s, 0.50, loader, item.imageUrl, 0.165, 0.28);
    front.position.set(0, 1.22, 0.01);
    group.add(front);
  };

  const buildOuterwear = (item: GarmentItem, morphs: AvatarMorphScales) => {
    const group = containers.outerwear;
    const s = morphs.shoulderScale;
    const h = morphs.hipScale;
    const isLong = item.silhouette === 'trench';
    const hemY = isLong ? 0.56 : item.silhouette === 'blazer' ? 0.84 : 0.96;

    const fabricMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.dominantColor),
      roughness: item.silhouette === 'jacket' ? 0.84 : 0.7,
      side: THREE.DoubleSide,
    });

    // Open-front coat shell centered cleanly on +Z (LatheGeometry phi=0 is +Z!)
    const pts = [
      new THREE.Vector2((isLong ? 0.24 : 0.20) * h, hemY),
      new THREE.Vector2(0.205 * h, 0.96),
      new THREE.Vector2(0.195 * s, 1.18),
      new THREE.Vector2(0.225 * s, 1.44),
      new THREE.Vector2(0.155 * s, 1.51),
    ];
    const coatGeo = new THREE.LatheGeometry(pts, 32, Math.PI * 0.16, Math.PI * 1.68);
    coatGeo.scale(1.16, 1, 0.86);
    const coat = new THREE.Mesh(coatGeo, fabricMat);
    coat.castShadow = true;
    coat.receiveShadow = true;
    group.add(coat);

    // Structured collar lapels + integrated shoulder caps & outer sleeves
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.018), fabricMat);
      lapel.position.set(side * 0.095 * s, 1.36, 0.168);
      lapel.rotation.z = side * -0.22;
      lapel.rotation.y = side * 0.28;
      group.add(lapel);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.076 * morphs.limbScale, 16, 14),
        fabricMat
      );
      cap.position.set(side * 0.198 * s, 1.435, 0);
      cap.castShadow = true;
      group.add(cap);

      // Outer sleeves
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072 * morphs.limbScale, 0.062 * morphs.limbScale, 0.46, 16),
        fabricMat
      );
      sleeve.position.set(side * (0.218 * s + 0.018), 1.21, 0.01);
      sleeve.rotation.z = side * 0.11;
      sleeve.castShadow = true;
      group.add(sleeve);
    });
  };

  const buildBottom = (item: GarmentItem, morphs: AvatarMorphScales) => {
    const group = containers.bottom;
    const h = morphs.hipScale;
    const w = morphs.waistScale;
    const fabricMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.dominantColor),
      roughness: 0.82,
      side: THREE.DoubleSide,
    });

    if (item.silhouette === 'skirt') {
      const skirtPts = [
        new THREE.Vector2(0.245 * h, 0.48),
        new THREE.Vector2(0.205 * h, 0.72),
        new THREE.Vector2(0.175 * h, 0.90),
        new THREE.Vector2(0.145 * w, 1.01),
      ];
      const skirtGeo = new THREE.LatheGeometry(skirtPts, 36);
      skirtGeo.scale(1.12, 1, 0.84);
      const skirt = new THREE.Mesh(skirtGeo, fabricMat);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      group.add(skirt);

      const front = createFrontOverlayPlane(0.36 * h, 0.44, loader, item.imageUrl, 0.19, 0.30);
      front.position.set(0, 0.74, 0.01);
      group.add(front);
      return;
    }

    // Hip waistband yoke
    const yokePts = [
      new THREE.Vector2(0.175 * h, 0.80),
      new THREE.Vector2(0.184 * h, 0.91),
      new THREE.Vector2(0.148 * w, 1.02),
    ];
    const yokeGeo = new THREE.LatheGeometry(yokePts, 28);
    yokeGeo.scale(1.12, 1, 0.82);
    const yoke = new THREE.Mesh(yokeGeo, fabricMat);
    yoke.castShadow = true;
    group.add(yoke);

    const isWide = item.silhouette === 'cargo';
    const topR = (isWide ? 0.102 : 0.088) * morphs.limbScale;
    const botR = (isWide ? 0.098 : 0.068) * morphs.limbScale;

    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(topR, botR, 0.72, 20),
        fabricMat
      );
      leg.position.set(side * 0.096 * h, 0.49, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      group.add(leg);

      if (isWide) {
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.13, 0.095), fabricMat);
        pocket.position.set(side * (0.096 * h + topR), 0.56, 0.01);
        group.add(pocket);
      }
    });
  };

  const buildShoes = (item: GarmentItem, morphs: AvatarMorphScales) => {
    const group = containers.shoes;
    const upperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.dominantColor),
      roughness: item.silhouette === 'sneakers' ? 0.55 : 0.3,
      metalness: item.silhouette === 'sneakers' ? 0.02 : 0.12,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: item.silhouette === 'sneakers' ? 0xf2eee6 : 0x1c1a18,
      roughness: 0.68,
    });

    [-1, 1].forEach((side) => {
      const x = side * 0.096 * morphs.hipScale;
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(x, 0.045, 0.035);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.034, 0.215), soleMat);
      sole.position.set(0, -0.01, 0.01);
      sole.castShadow = true;
      shoeGroup.add(sole);

      const vamp = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), upperMat);
      vamp.scale.set(0.92, 0.65, 1.85);
      vamp.position.set(0, 0.022, 0.015);
      vamp.castShadow = true;
      shoeGroup.add(vamp);

      if (item.silhouette === 'boots') {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.17, 16), upperMat);
        shaft.position.set(0, 0.105, -0.035);
        shaft.castShadow = true;
        shoeGroup.add(shaft);
      } else if (item.silhouette === 'loafers') {
        const buckle = new THREE.Mesh(
          new THREE.BoxGeometry(0.046, 0.008, 0.014),
          new THREE.MeshStandardMaterial({ color: 0xc9a363, roughness: 0.25, metalness: 0.85 })
        );
        buckle.position.set(0, 0.052, 0.04);
        shoeGroup.add(buckle);
      }

      group.add(shoeGroup);
    });
  };

  const buildAccessory = (item: GarmentItem, morphs: AvatarMorphScales) => {
    const group = containers.accessory;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(item.dominantColor),
      roughness: 0.35,
      metalness: 0.15,
    });

    if (item.silhouette === 'sunglasses') {
      const glassGroup = new THREE.Group();
      glassGroup.position.set(0, 1.728, 0.16);
      const lensMat = new THREE.MeshStandardMaterial({
        color: 0x1e1815,
        roughness: 0.12,
        metalness: 0.4,
      });
      [-0.055, 0.055].forEach((lx) => {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.012), lensMat);
        lens.position.set(lx, 0, 0);
        glassGroup.add(lens);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.05, 0.009), mat);
        frame.position.set(lx, 0, -0.002);
        glassGroup.add(frame);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.01), mat);
      bridge.position.set(0, 0.01, -0.001);
      glassGroup.add(bridge);
      group.add(glassGroup);
    } else if (item.silhouette === 'scarf') {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.036, 12, 26), mat);
      loop.rotation.x = Math.PI / 2 + 0.12;
      loop.position.set(0, 1.515, 0.015);
      loop.castShadow = true;
      group.add(loop);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.30, 0.025), mat);
      tail.position.set(0.065, 1.35, 0.165);
      tail.rotation.z = -0.1;
      tail.castShadow = true;
      group.add(tail);
    } else {
      // Shoulder/underarm bag on right side
      const bagGroup = new THREE.Group();
      bagGroup.position.set(0.24 * morphs.shoulderScale + 0.04, 1.03, 0.07);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.23), mat);
      body.castShadow = true;
      bagGroup.add(body);

      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.011, 8, 22, Math.PI), mat);
      strap.rotation.y = Math.PI / 2;
      strap.position.set(-0.02, 0.16, -0.02);
      bagGroup.add(strap);

      const clasp = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.025, 0.038),
        new THREE.MeshStandardMaterial({ color: 0xd4af68, metalness: 0.85, roughness: 0.2 })
      );
      clasp.position.set(0.038, 0.015, 0);
      bagGroup.add(clasp);
      group.add(bagGroup);
    }
  };

  const applyItem = (
    item: GarmentItem | null,
    category: GarmentCategory,
    morphs: AvatarMorphScales
  ) => {
    disposeGroup(containers[category]);
    if (!item) return;

    switch (category) {
      case 'hat':
        buildHat(item);
        break;
      case 'top':
        buildTop(item, morphs);
        break;
      case 'outerwear':
        buildOuterwear(item, morphs);
        break;
      case 'bottom':
        buildBottom(item, morphs);
        break;
      case 'shoes':
        buildShoes(item, morphs);
        break;
      case 'accessory':
        buildAccessory(item, morphs);
        break;
    }
  };

  const updateMorphs = (
    morphs: AvatarMorphScales,
    currentItems: Partial<Record<GarmentCategory, GarmentItem | null>>
  ) => {
    (Object.keys(containers) as GarmentCategory[]).forEach((cat) => {
      const item = currentItems[cat] ?? null;
      if (item) {
        applyItem(item, cat, morphs);
      }
    });
  };

  const dispose = () => {
    (Object.keys(containers) as GarmentCategory[]).forEach((cat) => {
      disposeGroup(containers[cat]);
    });
  };

  return { applyItem, updateMorphs, dispose };
}
