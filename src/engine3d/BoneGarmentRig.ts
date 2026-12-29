import * as THREE from 'three';
import type { GarmentCategory, GarmentItem } from '@/types/wardrobe';
import { createFabricMaterial, inferFabricKind } from './FabricTextures';

/**
 * Calibrated Mixamo Bone-Parented PBR 3D Couture Garment Rig for Xbot.glb.
 *
 * Verified directly from Xbot.glb bone transforms (Armature scale = 0.01 → bone units = cm):
 * - Spine/Neck/Head progress along +Y (Hips=104, Spine1=124, Spine2=133, Neck=150, Head=160, HeadTop=+17.8)
 * - LeftArm → LeftForeArm → LeftHand progress along +X (+27.84 cm, +28.33 cm)
 * - RightArm → RightForeArm → RightHand progress along -X (-27.84 cm, -28.33 cm)
 * - LeftUpLeg/RightUpLeg → Leg → Foot progress along -Y (-44.37 cm, -44.43 cm)
 * - LeftFoot/RightFoot → ToeBase = (0, -8.73, +10.71) → ToeEnd = +9.28 along +Z
 */
export interface BoneGarmentController {
  syncOutfit(items: Partial<Record<GarmentCategory, GarmentItem | null>>): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const BONE_NAMES = {
  head: 'mixamorig:Head',
  neck: 'mixamorig:Neck',
  chest: 'mixamorig:Spine2',
  waist: 'mixamorig:Spine1',
  hips: 'mixamorig:Hips',
  lArm: 'mixamorig:LeftArm',
  rArm: 'mixamorig:RightArm',
  lForeArm: 'mixamorig:LeftForeArm',
  rForeArm: 'mixamorig:RightForeArm',
  lThigh: 'mixamorig:LeftUpLeg',
  rThigh: 'mixamorig:RightUpLeg',
  lShin: 'mixamorig:LeftLeg',
  rShin: 'mixamorig:RightLeg',
  lFoot: 'mixamorig:LeftFoot',
  rFoot: 'mixamorig:RightFoot',
} as const;

type BoneSlotKey = keyof typeof BONE_NAMES;

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        const p = m as THREE.MeshPhysicalMaterial;
        p.map?.dispose();
        m.dispose();
      });
    }
  });
  group.clear();
}

export function createBoneGarmentController(xbotRoot: THREE.Object3D): BoneGarmentController {
  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin('anonymous');

  const bones = new Map<BoneSlotKey, THREE.Object3D>();
  const normalizeBoneName = (n: string) => n.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const normalizedTarget = new Map<string, BoneSlotKey>(
    Object.entries(BONE_NAMES).map(([key, boneName]) => [
      normalizeBoneName(boneName),
      key as BoneSlotKey,
    ])
  );
  xbotRoot.traverse((obj) => {
    const matched = normalizedTarget.get(normalizeBoneName(obj.name));
    if (matched) {
      bones.set(matched, obj);
    }
  });

  // Bone space is in centimeters when Armature root is scaled 0.01
  const worldScale = new THREE.Vector3(1, 1, 1);
  bones.get('chest')?.getWorldScale(worldScale);
  const cm = worldScale.y > 0.2 ? 0.01 : 1; // Multiply cm measurements by `cm`

  const catGroups: Record<GarmentCategory, THREE.Group[]> = {
    hat: [],
    outerwear: [],
    top: [],
    bottom: [],
    shoes: [],
    accessory: [],
  };

  let isVisible = true;
  let lastItems: Partial<Record<GarmentCategory, GarmentItem | null>> = {};

  const mountOnBone = (
    cat: GarmentCategory,
    boneKey: BoneSlotKey
  ): THREE.Group | null => {
    const bone = bones.get(boneKey);
    if (!bone) return null;
    const grp = new THREE.Group();
    grp.visible = isVisible;
    bone.add(grp);
    catGroups[cat].push(grp);
    return grp;
  };

  const clearCategory = (cat: GarmentCategory) => {
    for (const grp of catGroups[cat]) {
      disposeGroup(grp);
      grp.parent?.remove(grp);
    }
    catGroups[cat] = [];
  };

  const createFrontArtDecal = (
    width: number,
    height: number,
    zPos: number,
    curveR: number,
    imageUrl: string
  ): THREE.Mesh => {
    const geo = new THREE.PlaneGeometry(width, height, 14, 1);
    const pos = geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const a = x / curveR;
        pos.setX(i, Math.sin(a) * curveR);
        pos.setZ(i, (Math.cos(a) - 1) * curveR + zPos);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    texLoader.load(
      imageUrl,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        mat.map = tex;
        mat.needsUpdate = true;
      },
      undefined,
      () => {}
    );
    return new THREE.Mesh(geo, mat);
  };

  /**
   * Builds a tapered cylindrical sleeve aligned along Xbot's T-pose arm axis (+X for left, -X for right).
   */
  const addArmSegment = (
    parent: THREE.Group,
    side: 'left' | 'right',
    rNear: number,
    rFar: number,
    length: number,
    mat: THREE.Material,
    addShoulderCap = false
  ) => {
    const dir = side === 'left' ? 1 : -1;
    if (addShoulderCap) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(rNear * 1.03, 18, 14), mat);
      cap.position.set(dir * 0.6 * cm, 0, 0);
      cap.castShadow = true;
      parent.add(cap);
    }
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(rFar, rNear, length, 22),
      mat
    );
    // Cylinder +Y maps to +X when rotation.z = -PI/2 (left), or -X when rotation.z = +PI/2 (right)
    cyl.rotation.z = side === 'left' ? -Math.PI / 2 : Math.PI / 2;
    cyl.position.set(dir * (length * 0.5), 0, 0);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    parent.add(cyl);
  };

  const buildHat = (item: GarmentItem) => {
    const grp = mountOnBone('hat', 'head');
    if (!grp) return;
    const mat = createFabricMaterial(item.dominantColor, inferFabricKind(item.silhouette));

    if (item.silhouette === 'beret') {
      const beret = new THREE.Mesh(
        new THREE.CylinderGeometry(13.2 * cm, 9.8 * cm, 4.6 * cm, 32),
        mat
      );
      beret.position.set(1.6 * cm, 17.0 * cm, 1.4 * cm);
      beret.rotation.z = -0.22;
      beret.rotation.x = -0.1;
      beret.castShadow = true;
      grp.add(beret);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5 * cm, 0.7 * cm, 2.2 * cm, 8),
        mat
      );
      stem.position.set(2.3 * cm, 20.0 * cm, 1.0 * cm);
      stem.rotation.z = -0.22;
      grp.add(stem);
    } else if (item.silhouette === 'beanie') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(10.8 * cm, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
        mat
      );
      dome.scale.set(1.0, 1.15, 1.08);
      dome.position.set(0, 11.2 * cm, 1.6 * cm);
      dome.castShadow = true;
      grp.add(dome);

      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(10.4 * cm, 1.9 * cm, 14, 32),
        mat
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 12.2 * cm, 1.6 * cm);
      grp.add(cuff);
    } else {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(10.9 * cm, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.54),
        mat
      );
      dome.scale.set(1.0, 1.02, 1.08);
      dome.position.set(0, 11.6 * cm, 1.5 * cm);
      dome.castShadow = true;
      grp.add(dome);

      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(
          10.8 * cm,
          12.0 * cm,
          1.1 * cm,
          24,
          1,
          false,
          -Math.PI * 0.34,
          Math.PI * 0.68
        ),
        mat
      );
      visor.position.set(0, 12.0 * cm, 7.2 * cm);
      visor.rotation.x = 0.14;
      visor.castShadow = true;
      grp.add(visor);
    }
  };

  const buildTop = (item: GarmentItem) => {
    const chestGrp = mountOnBone('top', 'chest');
    const waistGrp = mountOnBone('top', 'waist');
    const lArmGrp = mountOnBone('top', 'lArm');
    const rArmGrp = mountOnBone('top', 'rArm');
    if (!chestGrp) return;

    const mat = createFabricMaterial(item.dominantColor, inferFabricKind(item.silhouette));

    // Sculpted upper torso shell centered on Spine2 (full clearance over Xbot chest plate)
    const chestPts = [
      new THREE.Vector2(13.2 * cm, -8.0 * cm),
      new THREE.Vector2(15.6 * cm, 2.0 * cm),
      new THREE.Vector2(17.2 * cm, 10.5 * cm),
      new THREE.Vector2(14.2 * cm, 15.0 * cm),
      new THREE.Vector2(8.0 * cm, 16.2 * cm),
    ];
    const chestGeo = new THREE.LatheGeometry(chestPts, 36);
    chestGeo.scale(1.12, 1.0, 0.94);
    const chestMesh = new THREE.Mesh(chestGeo, mat);
    chestMesh.position.set(0, 0, 0.4 * cm);
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    chestGrp.add(chestMesh);

    // Subtle curved front textile graphic/stripe panel cleanly in front of chest shell
    const decal = createFrontArtDecal(
      23 * cm,
      26 * cm,
      16.2 * cm,
      24 * cm,
      item.imageUrl
    );
    decal.position.set(0, 2.5 * cm, 0);
    chestGrp.add(decal);

    if (item.silhouette === 'hoodie') {
      const hood = new THREE.Mesh(
        new THREE.TorusGeometry(9.2 * cm, 3.0 * cm, 14, 28),
        mat
      );
      hood.rotation.x = Math.PI / 2 + 0.32;
      hood.position.set(0, 16.2 * cm, -3.5 * cm);
      chestGrp.add(hood);
    }

    // Lower torso shell on Spine1 (bridges cleanly down over Hips without gaps)
    if (waistGrp) {
      const midGeo = new THREE.CylinderGeometry(13.2 * cm, 14.0 * cm, 21 * cm, 32);
      midGeo.scale(1.08, 1.0, 0.78);
      const midMesh = new THREE.Mesh(midGeo, mat);
      midMesh.position.set(0, -4.0 * cm, -0.3 * cm);
      midMesh.castShadow = true;
      waistGrp.add(midMesh);
    }

    const isShort = item.silhouette === 'tee';
    const upperLen = (isShort ? 17.5 : 27.8) * cm;

    if (lArmGrp) {
      addArmSegment(lArmGrp, 'left', 6.8 * cm, 6.4 * cm, upperLen, mat, true);
    }
    if (rArmGrp) {
      addArmSegment(rArmGrp, 'right', 6.8 * cm, 6.4 * cm, upperLen, mat, true);
    }

    if (!isShort) {
      const lForeGrp = mountOnBone('top', 'lForeArm');
      const rForeGrp = mountOnBone('top', 'rForeArm');
      if (lForeGrp) {
        addArmSegment(lForeGrp, 'left', 6.3 * cm, 4.4 * cm, 24.5 * cm, mat, true);
      }
      if (rForeGrp) {
        addArmSegment(rForeGrp, 'right', 6.3 * cm, 4.4 * cm, 24.5 * cm, mat, true);
      }
    }
  };

  const buildOuterwear = (item: GarmentItem) => {
    const chestGrp = mountOnBone('outerwear', 'chest');
    const hipsGrp = mountOnBone('outerwear', 'hips');
    const lArmGrp = mountOnBone('outerwear', 'lArm');
    const rArmGrp = mountOnBone('outerwear', 'rArm');
    if (!chestGrp) return;

    const mat = createFabricMaterial(item.dominantColor, inferFabricKind(item.silhouette));
    const isLong = item.silhouette === 'trench';

    // Open-front architectural jacket/coat shell (opening faces +Z so inner shirt shows!)
    const coatPts = [
      new THREE.Vector2(16.4 * cm, -16.5 * cm),
      new THREE.Vector2(17.8 * cm, 1.5 * cm),
      new THREE.Vector2(19.2 * cm, 11.8 * cm),
      new THREE.Vector2(15.6 * cm, 16.0 * cm),
      new THREE.Vector2(9.8 * cm, 17.4 * cm),
    ];
    const coatGeo = new THREE.LatheGeometry(coatPts, 36, Math.PI * 0.16, Math.PI * 1.68);
    coatGeo.scale(1.14, 1.0, 0.96);
    const coatMesh = new THREE.Mesh(coatGeo, mat);
    coatMesh.position.set(0, 0, 0.2 * cm);
    coatMesh.castShadow = true;
    coatMesh.receiveShadow = true;
    chestGrp.add(coatMesh);

    // Structured tailored notched lapels
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(
        new THREE.BoxGeometry(4.6 * cm, 20.5 * cm, 1.6 * cm),
        mat
      );
      lapel.position.set(side * 9.0 * cm, 7.0 * cm, 16.4 * cm);
      lapel.rotation.z = side * -0.18;
      lapel.rotation.y = side * 0.24;
      lapel.castShadow = true;
      chestGrp.add(lapel);
    });

    // Long flowing trench coat lower drape on Hips
    if (isLong && hipsGrp) {
      const skirtPts = [
        new THREE.Vector2(26.2 * cm, -48 * cm),
        new THREE.Vector2(22.2 * cm, -22 * cm),
        new THREE.Vector2(18.6 * cm, 4 * cm),
        new THREE.Vector2(17.8 * cm, 14 * cm),
      ];
      const skirtGeo = new THREE.LatheGeometry(skirtPts, 36, Math.PI * 0.16, Math.PI * 1.68);
      skirtGeo.scale(1.14, 1.0, 0.95);
      const skirtMesh = new THREE.Mesh(skirtGeo, mat);
      skirtMesh.position.set(0, 0, 0.2 * cm);
      skirtMesh.castShadow = true;
      hipsGrp.add(skirtMesh);

      // Tailored waist belt hugging trench contour cleanly
      const belt = new THREE.Mesh(
        new THREE.TorusGeometry(17.4 * cm, 1.2 * cm, 10, 44),
        mat
      );
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1.15, 0.96, 1);
      belt.position.set(0, 12.2 * cm, 0.2 * cm);
      hipsGrp.add(belt);

      const buckle = new THREE.Mesh(
        new THREE.BoxGeometry(4.0 * cm, 3.2 * cm, 1.4 * cm),
        new THREE.MeshStandardMaterial({
          color: 0xc9a368,
          roughness: 0.24,
          metalness: 0.9,
        })
      );
      buckle.position.set(0, 12.2 * cm, 17.6 * cm);
      hipsGrp.add(buckle);
    }

    // Outer sleeves locked to arm bones (full elbow armor clearance)
    if (lArmGrp) {
      addArmSegment(lArmGrp, 'left', 7.8 * cm, 7.2 * cm, 28.0 * cm, mat, true);
    }
    if (rArmGrp) {
      addArmSegment(rArmGrp, 'right', 7.8 * cm, 7.2 * cm, 28.0 * cm, mat, true);
    }
    const lForeGrp = mountOnBone('outerwear', 'lForeArm');
    const rForeGrp = mountOnBone('outerwear', 'rForeArm');
    if (lForeGrp) {
      addArmSegment(lForeGrp, 'left', 7.2 * cm, 5.2 * cm, 25.0 * cm, mat, true);
    }
    if (rForeGrp) {
      addArmSegment(rForeGrp, 'right', 7.2 * cm, 5.2 * cm, 25.0 * cm, mat, true);
    }
  };

  const buildBottom = (item: GarmentItem) => {
    const hipsGrp = mountOnBone('bottom', 'hips');
    if (!hipsGrp) return;

    const mat = createFabricMaterial(item.dominantColor, inferFabricKind(item.silhouette));

    if (item.silhouette === 'skirt') {
      const pts = [
        new THREE.Vector2(23.5 * cm, -44 * cm),
        new THREE.Vector2(19.2 * cm, -22 * cm),
        new THREE.Vector2(16.2 * cm, -4 * cm),
        new THREE.Vector2(14.0 * cm, 8 * cm),
      ];
      const geo = new THREE.LatheGeometry(pts, 44);
      geo.scale(1.1, 1.0, 0.82);
      const skirt = new THREE.Mesh(geo, mat);
      skirt.position.set(0, 0, -0.4 * cm);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      hipsGrp.add(skirt);
      return;
    }

    // Tailored high-waisted pelvis yoke on Hips (full outer-hip armor clearance)
    const yokeGeo = new THREE.CylinderGeometry(16.0 * cm, 19.2 * cm, 21 * cm, 36);
    yokeGeo.scale(1.22, 1.0, 0.96);
    const yoke = new THREE.Mesh(yokeGeo, mat);
    yoke.position.set(0, -2.5 * cm, 0.4 * cm);
    yoke.castShadow = true;
    hipsGrp.add(yoke);

    const isWide = item.silhouette === 'cargo';
    const buildLeg = (thighKey: BoneSlotKey, shinKey: BoneSlotKey, sideDir: number) => {
      const thighGrp = mountOnBone('bottom', thighKey);
      if (thighGrp) {
        const hipCap = new THREE.Mesh(
          new THREE.SphereGeometry((isWide ? 11.8 : 11.2) * cm, 18, 14),
          mat
        );
        hipCap.scale.set(1.16, 1.0, 1.08);
        hipCap.position.set(sideDir * 1.4 * cm, -1.0 * cm, 0.8 * cm);
        thighGrp.add(hipCap);

        const thigh = new THREE.Mesh(
          new THREE.CylinderGeometry(
            (isWide ? 12.2 : 11.4) * cm,
            (isWide ? 10.4 : 8.8) * cm,
            45.5 * cm,
            26
          ),
          mat
        );
        thigh.scale.set(1.14, 1.0, 1.08);
        // Legs go along -Y in Xbot bone space; slight lateral + forward clearance wraps outer hip cleanly
        thigh.position.set(sideDir * 1.2 * cm, -22.2 * cm, 0.9 * cm);
        thigh.castShadow = true;
        thigh.receiveShadow = true;
        thighGrp.add(thigh);
      }

      const shinGrp = mountOnBone('bottom', shinKey);
      if (shinGrp) {
        const kneeCap = new THREE.Mesh(
          new THREE.SphereGeometry((isWide ? 10.2 : 8.6) * cm, 16, 12),
          mat
        );
        kneeCap.position.set(0, 0, 0.6 * cm);
        shinGrp.add(kneeCap);

        const shin = new THREE.Mesh(
          new THREE.CylinderGeometry(
            (isWide ? 10.2 : 8.5) * cm,
            (isWide ? 9.4 : 6.8) * cm,
            43.5 * cm,
            26
          ),
          mat
        );
        shin.position.set(0, -21.2 * cm, 0.1 * cm);
        shin.castShadow = true;
        shin.receiveShadow = true;
        shinGrp.add(shin);
      }
    };

    buildLeg('lThigh', 'lShin', 1);
    buildLeg('rThigh', 'rShin', -1);
  };

  const buildShoes = (item: GarmentItem) => {
    const mat = createFabricMaterial(item.dominantColor, inferFabricKind(item.silhouette));
    const soleMat = new THREE.MeshStandardMaterial({
      color: item.silhouette === 'sneakers' ? 0xf2ede4 : 0x1a1817,
      roughness: 0.65,
    });
    const isBoot = item.silhouette === 'boots';

    (['lFoot', 'rFoot'] as const).forEach((footKey) => {
      const grp = mountOnBone('shoes', footKey);
      if (!grp) return;

      // Ankle cuff (higher for Chelsea boots)
      const shaftH = (isBoot ? 15 : 8.0) * cm;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(5.8 * cm, 5.5 * cm, shaftH, 22),
        mat
      );
      shaft.position.set(0, (isBoot ? 2.5 : -2.2) * cm, -0.2 * cm);
      shaft.castShadow = true;
      grp.add(shaft);

      // Sculpted shoe vamp fully enclosing Xbot foot & toe mesh
      const upper = new THREE.Mesh(
        new THREE.CapsuleGeometry(6.4 * cm, 15.0 * cm, 12, 22),
        mat
      );
      upper.rotation.x = Math.PI / 2;
      upper.scale.set(1.06, 1.0, 0.94);
      upper.position.set(0, -4.6 * cm, 8.2 * cm);
      upper.castShadow = true;
      grp.add(upper);

      // Grounded sole plate
      const sole = new THREE.Mesh(
        new THREE.BoxGeometry(11.4 * cm, 3.0 * cm, 26.0 * cm),
        soleMat
      );
      sole.position.set(0, -9.2 * cm, 8.0 * cm);
      sole.castShadow = true;
      grp.add(sole);
    });
  };

  const buildAccessory = (item: GarmentItem) => {
    const mat = createFabricMaterial(item.dominantColor, inferFabricKind(item.silhouette));

    if (item.silhouette === 'sunglasses') {
      const grp = mountOnBone('accessory', 'head');
      if (!grp) return;
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: 0x171310,
        roughness: 0.08,
        metalness: 0.35,
        clearcoat: 1,
      });
      // Exact Xbot eyes are at [±3.07, +6.41, +9.28] cm!
      [-3.6, 3.6].forEach((lx) => {
        const lens = new THREE.Mesh(
          new THREE.BoxGeometry(4.8 * cm, 3.2 * cm, 0.8 * cm),
          lensMat
        );
        lens.position.set(lx * cm, 6.4 * cm, 11.2 * cm);
        grp.add(lens);
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(5.4 * cm, 3.8 * cm, 0.7 * cm),
          mat
        );
        frame.position.set(lx * cm, 6.4 * cm, 11.0 * cm);
        grp.add(frame);
      });
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(2.6 * cm, 0.7 * cm, 0.8 * cm),
        mat
      );
      bridge.position.set(0, 7.0 * cm, 11.1 * cm);
      grp.add(bridge);
    } else if (item.silhouette === 'scarf') {
      const grp = mountOnBone('accessory', 'neck');
      if (!grp) return;
      const loop = new THREE.Mesh(
        new THREE.TorusGeometry(7.8 * cm, 2.8 * cm, 14, 28),
        mat
      );
      loop.rotation.x = Math.PI / 2 + 0.08;
      loop.position.set(0, 2.0 * cm, 0.8 * cm);
      loop.castShadow = true;
      grp.add(loop);

      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(7.4 * cm, 24 * cm, 2.0 * cm),
        mat
      );
      tail.position.set(5.2 * cm, -11.5 * cm, 11.5 * cm);
      tail.rotation.z = -0.06;
      tail.castShadow = true;
      grp.add(tail);
    } else {
      // Structured luxury top-handle bag hanging cleanly beside right hip (zero arm clip)
      const hipsGrp = mountOnBone('accessory', 'hips');
      if (!hipsGrp) return;
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xd4b078,
        roughness: 0.25,
        metalness: 0.9,
      });

      const bagBody = new THREE.Mesh(
        new THREE.BoxGeometry(7.2 * cm, 13.5 * cm, 21.0 * cm),
        mat
      );
      bagBody.position.set(-22.5 * cm, -7.5 * cm, 3.0 * cm);
      bagBody.castShadow = true;
      hipsGrp.add(bagBody);

      const clasp = new THREE.Mesh(
        new THREE.BoxGeometry(1.0 * cm, 2.2 * cm, 3.8 * cm),
        brassMat
      );
      clasp.position.set(-26.2 * cm, -4.5 * cm, 3.0 * cm);
      hipsGrp.add(clasp);

      const handle = new THREE.Mesh(
        new THREE.TorusGeometry(6.2 * cm, 0.75 * cm, 8, 24, Math.PI),
        mat
      );
      handle.rotation.y = Math.PI / 2;
      handle.position.set(-22.5 * cm, -0.8 * cm, 3.0 * cm);
      hipsGrp.add(handle);
    }
  };

  const syncOutfit = (items: Partial<Record<GarmentCategory, GarmentItem | null>>) => {
    const categories: GarmentCategory[] = [
      'hat',
      'outerwear',
      'top',
      'bottom',
      'shoes',
      'accessory',
    ];
    for (const cat of categories) {
      const next = items[cat] ?? null;
      const prev = lastItems[cat] ?? null;
      if (next?.id === prev?.id && next?.imageUrl === prev?.imageUrl) continue;
      lastItems = { ...lastItems, [cat]: next };
      clearCategory(cat);
      if (!next) continue;
      if (cat === 'hat') buildHat(next);
      else if (cat === 'top') buildTop(next);
      else if (cat === 'outerwear') buildOuterwear(next);
      else if (cat === 'bottom') buildBottom(next);
      else if (cat === 'shoes') buildShoes(next);
      else if (cat === 'accessory') buildAccessory(next);
    }
  };

  const setVisible = (visible: boolean) => {
    isVisible = visible;
    (Object.keys(catGroups) as GarmentCategory[]).forEach((cat) => {
      catGroups[cat].forEach((g) => {
        g.visible = visible;
      });
    });
  };

  const dispose = () => {
    (Object.keys(catGroups) as GarmentCategory[]).forEach(clearCategory);
  };

  return { syncOutfit, setVisible, dispose };
}
