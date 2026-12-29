import * as THREE from 'three';
import type { AvatarMorphScales, ZoneFitStatus } from '@/core/sizeEngine';

export interface FitHeatmapState {
  chest: ZoneFitStatus;
  waist: ZoneFitStatus;
  hip: ZoneFitStatus;
  showHeatmap: boolean;
  showLaserRings: boolean;
  finish: 'porcelain' | 'obsidian' | 'champagne';
}

export interface ParametricMannequinRig {
  root: THREE.Group;
  applyMorphs(morphs: AvatarMorphScales): void;
  applyVisualState(state: FitHeatmapState): void;
  updateAnimation(elapsed: number, autoSpin: boolean, dt: number): void;
  dispose(): void;
}

const FINISH_PALETTE = {
  porcelain: { color: 0xf1ece4, roughness: 0.32, metalness: 0.06 },
  obsidian: { color: 0x252321, roughness: 0.28, metalness: 0.22 },
  champagne: { color: 0xcbb494, roughness: 0.26, metalness: 0.45 },
} as const;

const HEATMAP_COLOR: Record<ZoneFitStatus, number> = {
  ideal: 0x10b981, // emerald comfortable fit
  snug: 0xe0603e, // terracotta/coral snug tension
  roomy: 0x3b82f6, // crisp atelier sky roomy ease
};

/**
 * Generates an anatomical, sculptural faceless haute-couture dress-form torso
 * (inspired by CLO3D / Dior / Maison Margiela tailoring forms — zero cartoonish features).
 */
function buildSculptedTorsoGeometry(morphs: AvatarMorphScales): THREE.BufferGeometry {
  const s = morphs.shoulderScale;
  const w = morphs.waistScale;
  const h = morphs.hipScale;

  // Smooth anatomical profile from upper thigh line (0.76) up to sculpted neckline finial (1.56)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.76),
    new THREE.Vector2(0.115 * h, 0.775),
    new THREE.Vector2(0.168 * h, 0.84),
    new THREE.Vector2(0.192 * h, 0.93),
    new THREE.Vector2(0.172 * h, 1.01),
    new THREE.Vector2(0.132 * w, 1.11),
    new THREE.Vector2(0.138 * w, 1.18),
    new THREE.Vector2(0.168 * s, 1.28),
    new THREE.Vector2(0.196 * s, 1.38),
    new THREE.Vector2(0.205 * s, 1.44),
    new THREE.Vector2(0.145 * s, 1.49),
    new THREE.Vector2(0.068, 1.525),
    new THREE.Vector2(0.058, 1.58),
    new THREE.Vector2(0.002, 1.59),
  ];

  const geo = new THREE.LatheGeometry(pts, 64);
  geo.scale(1.14, 1.0, 0.72);
  geo.computeVertexNormals();
  return geo;
}

function buildMeasurementRing(
  radiusX: number,
  radiusZ: number,
  y: number,
  colorHex: number
): THREE.Mesh {
  const curvePts: THREE.Vector3[] = [];
  const segments = 72;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    curvePts.push(new THREE.Vector3(Math.cos(a) * radiusX, 0, Math.sin(a) * radiusZ));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts, true);
  const geo = new THREE.TubeGeometry(curve, 72, 0.0055, 10, true);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.4,
    transparent: true,
    opacity: 0.92,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  return mesh;
}

function buildHeatZoneBand(
  radiusTop: number,
  radiusBot: number,
  height: number,
  y: number,
  colorHex: number
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBot, height, 48, 1, true);
  geo.scale(1.16, 1.0, 0.745);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.45,
    roughness: 0.4,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  return mesh;
}

export function createParametricMannequin(
  initialMorphs: AvatarMorphScales,
  initialState: FitHeatmapState
): ParametricMannequinRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const finishSpec = FINISH_PALETTE[initialState.finish];
  const formMat = new THREE.MeshStandardMaterial({
    color: finishSpec.color,
    roughness: finishSpec.roughness,
    metalness: finishSpec.metalness,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc8a46b,
    roughness: 0.24,
    metalness: 0.88,
  });

  const seamLineMat = new THREE.MeshStandardMaterial({
    color: 0x9c825a,
    roughness: 0.38,
    metalness: 0.55,
  });

  // Sculpted haute-couture torso
  const torsoMesh = new THREE.Mesh(buildSculptedTorsoGeometry(initialMorphs), formMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  // Sculpted faceless abstract studio head ovoid (subtle architectural gallery aesthetic)
  const headGeo = new THREE.SphereGeometry(0.118, 36, 28);
  headGeo.scale(0.86, 1.18, 0.94);
  const headMesh = new THREE.Mesh(headGeo, formMat);
  headMesh.position.set(0, 1.72, 0.005);
  headMesh.castShadow = true;
  bodyGroup.add(headMesh);

  // Brushed brass couture neck collar ring
  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 12, 36), brassMat);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 1.565;
  bodyGroup.add(neckCollar);

  // Tailoring articulated shoulder caps (minimal luxury wooden/brass dressmaker caps)
  const leftShoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 24, 20), brassMat);
  leftShoulderCap.scale.set(0.65, 1.0, 0.85);
  const rightShoulderCap = leftShoulderCap.clone();
  bodyGroup.add(leftShoulderCap, rightShoulderCap);

  // Subtle couture center vertical seam (front & back princess tailoring detail)
  const centerSeam = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.78, 8), seamLineMat);
  centerSeam.position.set(0, 1.17, 0.145);
  bodyGroup.add(centerSeam);

  // Sleek Atelier Brushed Brass Pedestal Column connecting form to runway floor
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.79, 24), brassMat);
  pole.position.y = 0.39;
  pole.castShadow = true;
  root.add(pole);

  const collarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.04, 32), brassMat);
  collarBase.position.y = 0.765;
  bodyGroup.add(collarBase);

  const footBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.032, 48), brassMat);
  footBase.position.y = 0.016;
  footBase.receiveShadow = true;
  footBase.castShadow = true;
  root.add(footBase);

  // Dynamic overlay containers for laser rings & heatmap zones
  const ringsGroup = new THREE.Group();
  const heatGroup = new THREE.Group();
  bodyGroup.add(ringsGroup, heatGroup);

  let currentMorphs = initialMorphs;
  let currentState = initialState;

  const disposeChildren = (grp: THREE.Group) => {
    grp.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    });
    grp.clear();
  };

  const rebuildOverlays = () => {
    disposeChildren(ringsGroup);
    disposeChildren(heatGroup);

    const s = currentMorphs.shoulderScale;
    const w = currentMorphs.waistScale;
    const h = currentMorphs.hipScale;

    if (currentState.showLaserRings) {
      ringsGroup.add(
        buildMeasurementRing(0.222 * s, 0.146 * s, 1.35, HEATMAP_COLOR[currentState.chest]),
        buildMeasurementRing(0.158 * w, 0.106 * w, 1.12, HEATMAP_COLOR[currentState.waist]),
        buildMeasurementRing(0.228 * h, 0.148 * h, 0.92, HEATMAP_COLOR[currentState.hip])
      );
    }

    if (currentState.showHeatmap) {
      heatGroup.add(
        buildHeatZoneBand(0.202 * s, 0.172 * s, 0.15, 1.35, HEATMAP_COLOR[currentState.chest]),
        buildHeatZoneBand(0.146 * w, 0.148 * w, 0.12, 1.12, HEATMAP_COLOR[currentState.waist]),
        buildHeatZoneBand(0.184 * h, 0.194 * h, 0.14, 0.92, HEATMAP_COLOR[currentState.hip])
      );
    }
  };

  const applyMorphs = (morphs: AvatarMorphScales) => {
    currentMorphs = morphs;
    bodyGroup.scale.set(1, morphs.heightScale, 1);
    bodyGroup.position.y = (1 - morphs.heightScale) * 0.76;

    torsoMesh.geometry.dispose();
    torsoMesh.geometry = buildSculptedTorsoGeometry(morphs);

    const shoulderX = 0.236 * morphs.shoulderScale;
    leftShoulderCap.position.set(-shoulderX, 1.43, 0);
    rightShoulderCap.position.set(shoulderX, 1.43, 0);
    centerSeam.position.z = 0.145 * Math.max(morphs.shoulderScale, morphs.waistScale);

    rebuildOverlays();
  };

  const applyVisualState = (state: FitHeatmapState) => {
    currentState = state;
    const spec = FINISH_PALETTE[state.finish];
    formMat.color.setHex(spec.color);
    formMat.roughness = spec.roughness;
    formMat.metalness = spec.metalness;
    rebuildOverlays();
  };

  const updateAnimation = (elapsed: number, autoSpin: boolean, dt: number) => {
    if (autoSpin) {
      root.rotation.y += dt * 0.48;
    }
    // Gentle pulse on glowing laser measurement rings
    const pulse = 0.65 + Math.sin(elapsed * 2.6) * 0.25;
    ringsGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.material instanceof THREE.MeshStandardMaterial) {
        m.material.emissiveIntensity = pulse;
      }
    });
  };

  const dispose = () => {
    disposeChildren(ringsGroup);
    disposeChildren(heatGroup);
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
      }
    });
    formMat.dispose();
    brassMat.dispose();
    seamLineMat.dispose();
  };

  applyMorphs(initialMorphs);
  applyVisualState(initialState);

  return {
    root,
    applyMorphs,
    applyVisualState,
    updateAnimation,
    dispose,
  };
}
