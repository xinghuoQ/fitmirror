import * as THREE from 'three';
import type { AvatarMorphScales } from '@/core/sizeEngine';
import type { HairStyleId } from '@/types/wardrobe';

export interface AvatarRig {
  root: THREE.Group;
  swayGroup: THREE.Group;
  breathGroup: THREE.Group;
  headGroup: THREE.Group;
  eyeGroup: THREE.Group;
  hairGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  torsoGroup: THREE.Group;
  skinMaterials: THREE.MeshStandardMaterial[];
  hairMaterials: THREE.MeshStandardMaterial[];
  setSkinTone(hex: string): void;
  setHairStyle(style: HairStyleId, hex: string): void;
  applyMorphs(morphs: AvatarMorphScales): void;
}

function createTorsoProfile(morphs: AvatarMorphScales): THREE.Vector2[] {
  const s = morphs.shoulderScale;
  const w = morphs.waistScale;
  const h = morphs.hipScale;
  return [
    new THREE.Vector2(0.001, 0.84),
    new THREE.Vector2(0.145 * h, 0.86),
    new THREE.Vector2(0.175 * h, 0.94),
    new THREE.Vector2(0.155 * h, 1.03),
    new THREE.Vector2(0.128 * w, 1.13),
    new THREE.Vector2(0.145 * s, 1.24),
    new THREE.Vector2(0.172 * s, 1.35),
    new THREE.Vector2(0.185 * s, 1.43),
    new THREE.Vector2(0.14 * s, 1.49),
    new THREE.Vector2(0.064, 1.52),
  ];
}

function buildHairMeshes(
  style: HairStyleId,
  hairMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // Top scalp cap sitting cleanly above the brow line (never intersecting the +Z face!)
  const crownGeo = new THREE.SphereGeometry(0.165, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.44);
  crownGeo.scale(1.01, 1.03, 1.02);
  const crown = new THREE.Mesh(crownGeo, hairMat);
  crown.position.set(0, 0.036, -0.012);
  crown.castShadow = true;
  group.add(crown);

  // Back-of-head spherical shell covering strictly the back half (-Z)
  const backCapGeo = new THREE.SphereGeometry(0.164, 24, 18, Math.PI * 1.05, Math.PI * 0.9, 0.28, Math.PI * 0.56);
  const backCap = new THREE.Mesh(backCapGeo, hairMat);
  backCap.position.set(0, 0.01, -0.014);
  group.add(backCap);

  // Chic brow-high front fringe tufts (positioned cleanly ABOVE eyes at y=+0.095..+0.115)
  [-0.068, 0, 0.068].forEach((fx, idx) => {
    const tuft = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.034, 0.042, 6, 10),
      hairMat
    );
    tuft.position.set(fx, 0.112 - Math.abs(idx - 1) * 0.01, 0.118 - Math.abs(idx - 1) * 0.016);
    tuft.rotation.x = 0.42;
    tuft.rotation.z = fx * 2.2;
    group.add(tuft);
  });

  if (style === 'bob') {
    // CylinderGeometry theta=PI is -Z (back of head). Span [0.44*PI, 1.56*PI] leaves front face 100% open!
    const backBob = new THREE.CylinderGeometry(0.158, 0.174, 0.23, 24, 1, false, Math.PI * 0.44, Math.PI * 1.12);
    const bobMesh = new THREE.Mesh(backBob, hairMat);
    bobMesh.position.set(0, -0.065, -0.018);
    bobMesh.castShadow = true;
    group.add(bobMesh);

    [-0.146, 0.146].forEach((x) => {
      const sideLock = new THREE.CapsuleGeometry(0.038, 0.14, 6, 12);
      const mesh = new THREE.Mesh(sideLock, hairMat);
      mesh.position.set(x, -0.05, 0.008);
      mesh.rotation.z = x < 0 ? 0.08 : -0.08;
      group.add(mesh);
    });
  } else if (style === 'long') {
    const longBack = new THREE.CylinderGeometry(0.16, 0.195, 0.43, 24, 1, false, Math.PI * 0.46, Math.PI * 1.08);
    const mesh = new THREE.Mesh(longBack, hairMat);
    mesh.position.set(0, -0.175, -0.03);
    mesh.castShadow = true;
    group.add(mesh);

    [-0.142, 0.142].forEach((x) => {
      const sideWave = new THREE.CapsuleGeometry(0.04, 0.28, 8, 12);
      const lock = new THREE.Mesh(sideWave, hairMat);
      lock.position.set(x, -0.13, 0.005);
      lock.rotation.z = x < 0 ? 0.07 : -0.07;
      group.add(lock);
    });
  } else if (style === 'bun') {
    const bunGeo = new THREE.SphereGeometry(0.082, 20, 20);
    const bun = new THREE.Mesh(bunGeo, hairMat);
    bun.position.set(0, 0.175, -0.065);
    bun.castShadow = true;
    group.add(bun);
  }

  return group;
}

export function buildSculptedAvatar(
  skinHex: string,
  hairHex: string,
  hairStyle: HairStyleId,
  morphs: AvatarMorphScales
): AvatarRig {
  const root = new THREE.Group();
  const swayGroup = new THREE.Group();
  const breathGroup = new THREE.Group();
  root.add(swayGroup);
  swayGroup.add(breathGroup);

  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinHex),
    roughness: 0.52,
    metalness: 0.02,
  });
  const skinShadowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinHex).multiplyScalar(0.92),
    roughness: 0.56,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hairHex),
    roughness: 0.62,
    metalness: 0.05,
  });
  const baseGarmentMat = new THREE.MeshStandardMaterial({
    color: 0xe9e4dc,
    roughness: 0.78,
  });

  const skinMaterials = [skinMat, skinShadowMat];
  const hairMaterials = [hairMat];

  // Sculpted Torso Group
  const torsoGroup = new THREE.Group();
  breathGroup.add(torsoGroup);

  const torsoGeo = new THREE.LatheGeometry(createTorsoProfile(morphs), 32);
  torsoGeo.scale(1.12, 1, 0.78);
  const torsoMesh = new THREE.Mesh(torsoGeo, skinMat);
  torsoMesh.name = 'avatar-torso';
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // Subtle seamless base neutral shorts & tank underneath clothing
  const baseTankGeo = new THREE.LatheGeometry(createTorsoProfile(morphs), 28);
  baseTankGeo.scale(1.14, 1.002, 0.80);
  const baseTank = new THREE.Mesh(baseTankGeo, baseGarmentMat);
  baseTank.name = 'avatar-base-tank';
  torsoGroup.add(baseTank);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.062, 0.11, 18),
    skinMat
  );
  neck.position.set(0, 1.54, 0);
  neck.castShadow = true;
  breathGroup.add(neck);

  // Head Group (facing +Z!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.71, 0.01);
  breathGroup.add(headGroup);

  const headGeo = new THREE.SphereGeometry(0.155, 32, 28);
  headGeo.scale(0.95, 1.07, 0.96);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Ears
  [-0.145, 0.145].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 12), skinShadowMat);
    ear.scale.set(0.55, 1.1, 0.7);
    ear.position.set(ex, -0.01, -0.01);
    headGroup.add(ear);
  });

  // Eyes facing +Z
  const eyeGroup = new THREE.Group();
  headGroup.add(eyeGroup);

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x261c18, roughness: 0.1 });
  const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = hairMat;

  [-0.056, 0.056].forEach((ex) => {
    const scleraGeo = new THREE.SphereGeometry(0.032, 16, 16);
    scleraGeo.scale(1.08, 0.88, 0.42);
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.position.set(ex, 0.018, 0.136);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 14), irisMat);
    iris.scale.set(1, 1.05, 0.45);
    iris.position.set(ex, 0.018, 0.146);
    eyeGroup.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), highlightMat);
    glint.position.set(ex + 0.008, 0.026, 0.154);
    eyeGroup.add(glint);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.042, 4, 8), browMat);
    brow.rotation.z = Math.PI / 2 + (ex < 0 ? 0.08 : -0.08);
    brow.position.set(ex, 0.062, 0.138);
    eyeGroup.add(brow);
  });

  // Nose, blush, gentle smile facing +Z
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 12), skinShadowMat);
  nose.scale.set(0.85, 1.05, 1.1);
  nose.position.set(0, -0.014, 0.151);
  headGroup.add(nose);

  const mouthMat = new THREE.MeshStandardMaterial({ color: 0xd9847c, roughness: 0.32 });
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 16, Math.PI), mouthMat);
  mouth.position.set(0, -0.052, 0.142);
  mouth.rotation.z = Math.PI;
  mouth.rotation.x = -0.15;
  headGroup.add(mouth);

  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf0a69e,
    roughness: 0.6,
    transparent: true,
    opacity: 0.28,
  });
  [-0.082, 0.082].forEach((bx) => {
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.024, 16), blushMat);
    blush.position.set(bx, -0.022, 0.136);
    blush.rotation.y = bx < 0 ? -0.35 : 0.35;
    headGroup.add(blush);
  });

  // Hair container
  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);
  hairGroup.add(buildHairMeshes(hairStyle, hairMat));

  // Arms with shoulder pivots tightly integrated into deltoids (zero shoulder gap)
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.188 * morphs.shoulderScale, 1.43, 0);
    pivot.rotation.z = side * 0.11;

    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), skinMat);
    pivot.add(shoulderBall);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.23, 8, 14), skinMat);
    upper.position.set(0, -0.15, 0);
    upper.castShadow = true;
    pivot.add(upper);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.23, 8, 14), skinMat);
    forearm.position.set(side * -0.01, -0.41, 0.025);
    forearm.rotation.x = -0.08;
    forearm.castShadow = true;
    pivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), skinMat);
    hand.scale.set(0.75, 1.2, 0.55);
    hand.position.set(side * -0.015, -0.57, 0.045);
    pivot.add(hand);

    return pivot;
  };

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  breathGroup.add(leftArmPivot, rightArmPivot);

  // Legs with hip pivots
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.095 * morphs.hipScale, 0.88, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.32, 8, 16), skinMat);
    thigh.position.set(0, -0.21, 0);
    thigh.castShadow = true;
    pivot.add(thigh);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.053, 0.33, 8, 16), skinMat);
    calf.position.set(0, -0.59, -0.01);
    calf.castShadow = true;
    pivot.add(calf);

    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), skinShadowMat);
    foot.scale.set(0.85, 0.52, 1.75);
    foot.position.set(0, -0.82, 0.045);
    foot.castShadow = true;
    pivot.add(foot);

    return pivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  breathGroup.add(leftLegPivot, rightLegPivot);

  const applyMorphs = (next: AvatarMorphScales) => {
    root.scale.set(1, next.heightScale, 1);

    const oldTorso = torsoGroup.getObjectByName('avatar-torso') as THREE.Mesh | undefined;
    const oldTank = torsoGroup.getObjectByName('avatar-base-tank') as THREE.Mesh | undefined;

    if (oldTorso) {
      oldTorso.geometry.dispose();
      const nextGeo = new THREE.LatheGeometry(createTorsoProfile(next), 32);
      nextGeo.scale(1.12, 1, 0.78);
      oldTorso.geometry = nextGeo;
    }
    if (oldTank) {
      oldTank.geometry.dispose();
      const nextTankGeo = new THREE.LatheGeometry(createTorsoProfile(next), 28);
      nextTankGeo.scale(1.14, 1.002, 0.80);
      oldTank.geometry = nextTankGeo;
    }

    leftArmPivot.position.x = -0.188 * next.shoulderScale;
    rightArmPivot.position.x = 0.188 * next.shoulderScale;
    leftArmPivot.scale.set(next.limbScale, 1, next.limbScale);
    rightArmPivot.scale.set(next.limbScale, 1, next.limbScale);

    leftLegPivot.position.x = -0.095 * next.hipScale;
    rightLegPivot.position.x = 0.095 * next.hipScale;
    leftLegPivot.scale.set(next.limbScale, 1, next.limbScale);
    rightLegPivot.scale.set(next.limbScale, 1, next.limbScale);
  };

  const setSkinTone = (hex: string) => {
    skinMat.color.set(hex);
    skinShadowMat.color.set(hex).multiplyScalar(0.92);
  };

  const setHairStyle = (style: HairStyleId, hex: string) => {
    hairMat.color.set(hex);
    while (hairGroup.children.length > 0) {
      const child = hairGroup.children[0]!;
      hairGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    }
    hairGroup.add(buildHairMeshes(style, hairMat));
  };

  applyMorphs(morphs);

  return {
    root,
    swayGroup,
    breathGroup,
    headGroup,
    eyeGroup,
    hairGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    torsoGroup,
    skinMaterials,
    hairMaterials,
    setSkinTone,
    setHairStyle,
    applyMorphs,
  };
}
