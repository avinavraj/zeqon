import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GlossIcon } from '../../components/icons/GlossIcon';
import {
  loadOpenYogaPoseDoc,
  OPEN_YOGA_CHARACTERS,
  resolveYogaCharacterUrl,
  type YogaCatalogPose,
  type YogaCharacterPalette,
  type YogaPoseDoc,
} from './openYogaService';

/** Rest axes further apart than this (radians) are too different to align cleanly. */
const MAX_ALIGN = 1.05;
const TRANSITION_MS = 420;

interface LoadedBody {
  root: THREE.Group;
  frame: THREE.Object3D;
  mesh: THREE.SkinnedMesh;
  bones: Record<string, THREE.Bone>;
  order: string[];
  restQ: Record<string, THREE.Quaternion>;
  restAxis: Record<string, THREE.Vector3>;
  restPos: Record<string, THREE.Vector3>;
}

function qFrom(a: [number, number, number, number]): THREE.Quaternion {
  return new THREE.Quaternion(a[1], a[2], a[3], a[0]).normalize();
}

function correction(
  body: LoadedBody,
  boneName: string,
  axes?: Record<string, [number, number, number]>
): THREE.Quaternion | null {
  const ax = axes?.[boneName];
  if (!ax) return null;
  const restAxis = body.restAxis[boneName];
  if (!restAxis) return null;
  const src = new THREE.Vector3(ax[0], ax[1], ax[2]).normalize();
  if (restAxis.angleTo(src) >= MAX_ALIGN) return null;
  return new THREE.Quaternion().setFromUnitVectors(restAxis, src);
}

function framedMatrix(body: LoadedBody, obj: THREE.Object3D): THREE.Matrix4 {
  body.frame.updateMatrixWorld(true);
  return new THREE.Matrix4()
    .copy(body.frame.matrixWorld)
    .invert()
    .multiply(obj.matrixWorld);
}

function setSrgbColor(target: THREE.Color, rgb: [number, number, number]) {
  target.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
}

const WARDROBE_GLSL_HEAD = /* glsl */ `
uniform vec3 cSkin, cTop, cBottom, cHair, cAccent;
`;

const WARDROBE_GLSL_COLOR = /* glsl */ `
#ifdef USE_COLOR_ALPHA
  vec4 lkF = vColor;
#else
  vec4 lkF = vec4(vColor, 1.0);
#endif
  vec3 col = cSkin;
  if (lkF.g > 0.5) { col = cBottom; }
  if (lkF.r > 0.5) { col = cTop; }
  if (lkF.b > 0.5) { col = cHair; }
  if (lkF.a < 0.5) { col = cAccent; }
  diffuseColor.rgb = col;
`;

function createWardrobeMaterial(
  palette: YogaCharacterPalette,
  hasVertexColor: boolean
): THREE.MeshStandardMaterial {
  if (!hasVertexColor) {
    const fallback = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xc9b8a8),
      roughness: 0.72,
      metalness: 0,
    });
    return fallback;
  }

  const uniforms = {
    cSkin: { value: new THREE.Color() },
    cTop: { value: new THREE.Color() },
    cBottom: { value: new THREE.Color() },
    cHair: { value: new THREE.Color() },
    cAccent: { value: new THREE.Color() },
  };
  setSrgbColor(uniforms.cSkin.value, palette.skin);
  setSrgbColor(uniforms.cTop.value, palette.top);
  setSrgbColor(uniforms.cBottom.value, palette.bottom);
  setSrgbColor(uniforms.cHair.value, palette.hair);
  setSrgbColor(uniforms.cAccent.value, palette.top);

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.74,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = (WARDROBE_GLSL_HEAD + shader.fragmentShader).replace(
      '#include <color_fragment>',
      WARDROBE_GLSL_COLOR
    );
  };
  return material;
}

function lowestZ(body: LoadedBody): number {
  const pos = body.mesh.geometry.getAttribute('position');
  if (!pos) return 0;
  const inv = new THREE.Matrix4()
    .copy(body.frame.matrixWorld)
    .invert()
    .multiply(body.mesh.matrixWorld);
  const v = new THREE.Vector3();
  body.mesh.skeleton?.update();
  let lo = Infinity;
  for (let i = 0; i < pos.count; i++) {
    body.mesh.getVertexPosition(i, v);
    v.applyMatrix4(inv);
    if (v.z < lo) lo = v.z;
  }
  return Number.isFinite(lo) ? lo : 0;
}

function computeBodyBounds(body: LoadedBody): THREE.Box3 {
  const box = new THREE.Box3();
  const pos = body.mesh.geometry.getAttribute('position');
  if (!pos) return box;
  const v = new THREE.Vector3();
  body.mesh.skeleton?.update();
  for (let i = 0; i < pos.count; i += 4) {
    body.mesh.getVertexPosition(i, v);
    box.expandByPoint(v.applyMatrix4(body.mesh.matrixWorld));
  }
  return box;
}

function applyPoseImmediate(body: LoadedBody, doc: YogaPoseDoc) {
  const bones = doc.bones;
  const axes = doc.restAxes;
  const delta: Record<string, THREE.Quaternion> = {};
  const posed: Record<string, THREE.Quaternion> = {};

  for (const name of body.order) {
    const bone = body.bones[name];
    const parent =
      bone.parent && (bone.parent as THREE.Bone).isBone
        ? bone.parent.name
        : null;
    let d: THREE.Quaternion;
    if (bones[name]) {
      d = qFrom(bones[name]);
      const corr = correction(body, name, axes);
      if (corr) d.multiply(corr);
    } else {
      d = parent && delta[parent] ? delta[parent].clone() : new THREE.Quaternion();
    }
    delta[name] = d;
    posed[name] = d.clone().multiply(body.restQ[name]);
    const parentPosed =
      parent && posed[parent] ? posed[parent] : new THREE.Quaternion();
    bone.quaternion.copy(parentPosed.clone().invert().multiply(posed[name]));
    bone.position.copy(body.restPos[name]);
  }

  if (doc.root?.head) {
    body.bones.root.position.set(
      doc.root.head[0],
      doc.root.head[1],
      doc.root.head[2]
    );
  }
  body.root.updateMatrixWorld(true);
  body.bones.root.position.z -= lowestZ(body);
  body.root.updateMatrixWorld(true);
}

function disposeBody(body: LoadedBody | null) {
  if (!body) return;
  body.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) mat?.dispose();
    }
  });
}

async function loadCharacterBody(
  charId: string,
  fallbackPalette: YogaCharacterPalette
): Promise<LoadedBody> {
  const url = resolveYogaCharacterUrl(charId);
  if (!url) throw new Error('Invalid character ID');

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  const frame = root.getObjectByName('pose_frame');

  const bones: Record<string, THREE.Bone> = {};
  let mesh: THREE.SkinnedMesh | null = null;
  const parserJson = gltf.parser.json as {
    nodes?: Array<{ name?: string }>;
    extras?: { yoga?: { palette?: Partial<YogaCharacterPalette> } };
  };

  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const assoc = gltf.parser.associations.get(obj) as
        | { nodes?: number }
        | undefined;
      const rawName =
        assoc?.nodes !== undefined
          ? parserJson.nodes?.[assoc.nodes]?.name
          : undefined;
      if (rawName) obj.name = rawName;
      bones[obj.name] = obj as THREE.Bone;
    }
    if (!mesh && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      mesh = obj as THREE.SkinnedMesh;
    }
  });

  if (!frame || !mesh || !bones.root) {
    throw new Error('Body missing pose_frame, skinned mesh, or root bone');
  }

  const skinnedMesh = mesh as THREE.SkinnedMesh;
  const paletteFromGlb = parserJson.extras?.yoga?.palette;
  const palette: YogaCharacterPalette = {
    skin: paletteFromGlb?.skin ?? fallbackPalette.skin,
    top: paletteFromGlb?.top ?? fallbackPalette.top,
    bottom: paletteFromGlb?.bottom ?? fallbackPalette.bottom,
    hair: paletteFromGlb?.hair ?? fallbackPalette.hair,
  };
  const hasVertexColor = Boolean(skinnedMesh.geometry.getAttribute('color'));
  skinnedMesh.material = createWardrobeMaterial(palette, hasVertexColor);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = false;
  skinnedMesh.frustumCulled = false;

  root.updateMatrixWorld(true);

  const order: string[] = [];
  const walk = (bone: THREE.Bone) => {
    order.push(bone.name);
    for (const child of bone.children) {
      if ((child as THREE.Bone).isBone) walk(child as THREE.Bone);
    }
  };
  walk(bones.root);

  const restQ: Record<string, THREE.Quaternion> = {};
  const restAxis: Record<string, THREE.Vector3> = {};
  const restPos: Record<string, THREE.Vector3> = {};
  const tmpHead = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();

  const body: LoadedBody = {
    root,
    frame,
    mesh: skinnedMesh,
    bones,
    order,
    restQ,
    restAxis,
    restPos,
  };

  for (const name of order) {
    const q = new THREE.Quaternion();
    framedMatrix(body, bones[name]).decompose(tmpHead, q, tmpScale);
    restQ[name] = q;
    restAxis[name] = new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize();
    restPos[name] = bones[name].position.clone();
  }

  return body;
}

function getIsDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

interface TransitionState {
  startTime: number;
  fromQ: Record<string, THREE.Quaternion>;
  toQ: Record<string, THREE.Quaternion>;
  fromRootPos: THREE.Vector3;
  toRootPos: THREE.Vector3;
}

export interface YogaPose3DViewerProps {
  pose: YogaCatalogPose;
  className?: string;
}

const YogaPose3DViewer: React.FC<YogaPose3DViewerProps> = ({
  pose,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [characterId, setCharacterId] = useState<string>(
    OPEN_YOGA_CHARACTERS[0].id
  );
  const [breathing, setBreathing] = useState<boolean>(
    () => !prefersReducedMotion()
  );
  const [loadingBody, setLoadingBody] = useState(true);
  const [loadingPose, setLoadingPose] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);
  const floorGroupRef = useRef<THREE.Group | null>(null);
  const matRef = useRef<THREE.Mesh | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const bodyRef = useRef<LoadedBody | null>(null);
  const hasFramedRef = useRef(false);
  const transitionRef = useRef<TransitionState | null>(null);
  const targetBoneQRef = useRef<Record<string, THREE.Quaternion> | null>(null);
  const breathingRef = useRef(breathing);
  const activePoseRef = useRef(pose);

  useEffect(() => {
    breathingRef.current = breathing;
  }, [breathing]);

  useEffect(() => {
    activePoseRef.current = pose;
  }, [pose]);

  const frameCameraToBody = useCallback((body: LoadedBody) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    body.root.updateMatrixWorld(true);
    body.frame.updateMatrixWorld(true);

    // Align floor & yoga mat exactly with the GLB's pose_frame (Z = 0)
    const floorGroup = floorGroupRef.current;
    if (floorGroup) {
      floorGroup.matrixAutoUpdate = false;
      floorGroup.matrix.copy(body.frame.matrixWorld);
      floorGroup.matrixWorldNeedsUpdate = true;
    }

    const box = computeBodyBounds(body);
    if (box.isEmpty()) return;
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    // Match open-yoga-poses frame conventions: -Y forward, +Z up in pose_frame
    const front = new THREE.Vector3(0, -1, 0)
      .transformDirection(body.frame.matrixWorld)
      .normalize();
    const up = new THREE.Vector3(0, 0, 1)
      .transformDirection(body.frame.matrixWorld)
      .normalize();
    const right = new THREE.Vector3().crossVectors(front, up).normalize();

    const span = Math.max(size.x, size.y, size.z, 0.7);
    const tanHalf =
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
      Math.min(1, camera.aspect);
    const dist = (span / (2 * tanHalf)) * 1.44;
    // Look down smoothly on low/lying floor poses so they are never edge-on
    const flatness = 1 - Math.min(1, Math.abs(size.dot(up)) / span);

    // Auto-align the yoga mat lengthwise under the pose's widest horizontal axis
    const mat = matRef.current;
    if (mat) {
      const invFrame = new THREE.Matrix4().copy(body.frame.matrixWorld).invert();
      const localBox = box.clone().applyMatrix4(invFrame);
      const localCenter = new THREE.Vector3();
      const localSize = new THREE.Vector3();
      localBox.getCenter(localCenter);
      localBox.getSize(localSize);
      const alignAlongX = localSize.x > localSize.y * 1.15;
      mat.rotation.z = alignAlongX ? Math.PI / 2 : 0;
      mat.position.set(localCenter.x, localCenter.y, -0.003);
    }

    camera.up.copy(up);
    camera.position
      .copy(center)
      .addScaledVector(front, dist * 0.92)
      .addScaledVector(right, dist * 0.34)
      .addScaledVector(up, dist * (0.12 + 0.54 * flatness));
    controls.target.copy(center);
    controls.update();

    const key = keyLightRef.current;
    if (key) {
      key.position
        .copy(center)
        .addScaledVector(up, 4.0)
        .addScaledVector(front, 2.0)
        .addScaledVector(right, 1.5);
      key.target.position.copy(center);
      key.target.updateMatrixWorld();
    }
  }, []);

  const handleResetView = useCallback(() => {
    const body = bodyRef.current;
    if (body) {
      frameCameraToBody(body);
      return;
    }
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    camera.position.set(1.9, 1.35, 2.35);
    controls.target.set(0, 0.78, 0);
    controls.update();
  }, [frameCameraToBody]);

  // Initialize Three.js renderer, scene, lights, floor mat, OrbitControls
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'default',
      });
    } catch {
      setError('WebGL is unavailable on this device.');
      setLoadingBody(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;

    const initialW = Math.max(container.clientWidth, 280);
    const initialH = Math.max(container.clientHeight, 220);
    renderer.setSize(initialW, initialH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Add GLB root directly — GLTFLoader already converts Blender Z-up to Three.js Y-up
    const holder = new THREE.Group();
    scene.add(holder);
    holderRef.current = holder;

    const camera = new THREE.PerspectiveCamera(34, initialW / initialH, 0.05, 50);
    camera.position.set(1.2, 1.35, 2.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 0.85;
    controls.maxDistance = 6.2;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 0.82, 0);
    controls.update();
    controlsRef.current = controls;

    // Soft 3-point studio lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x64748b, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffaf0, 1.65);
    key.position.set(3.2, 4.8, 3.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    const d = 2.4;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    scene.add(key);
    scene.add(key.target);
    keyLightRef.current = key;

    const rim = new THREE.DirectionalLight(0xc7d2fe, 0.55);
    rim.position.set(-2.8, 2.6, -2.5);
    scene.add(rim);

    // Floor disc + yoga mat aligned to pose_frame (XY plane, Z = 0 is top of mat)
    const floorGroup = new THREE.Group();
    floorGroup.rotation.x = -Math.PI / 2;
    scene.add(floorGroup);
    floorGroupRef.current = floorGroup;

    const floorGeo = new THREE.CircleGeometry(3.4, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xeef0f3,
      roughness: 0.96,
      metalness: 0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.z = -0.008;
    floor.receiveShadow = true;
    floorGroup.add(floor);

    const matGeo = new THREE.BoxGeometry(0.72, 1.92, 0.006);
    const matMat = new THREE.MeshStandardMaterial({
      color: 0x3b8278,
      roughness: 0.88,
      metalness: 0,
    });
    const yogaMat = new THREE.Mesh(matGeo, matMat);
    yogaMat.position.z = -0.003;
    yogaMat.receiveShadow = true;
    floorGroup.add(yogaMat);
    matRef.current = yogaMat;

    const applyThemeColors = () => {
      const dark = getIsDarkTheme();
      scene.background = new THREE.Color(dark ? 0x15181c : 0xf2f4f7);
      floorMat.color.setHex(dark ? 0x1c2026 : 0xe9ecef);
      matMat.color.setHex(dark ? 0x2f6b64 : 0x3d8479);
      hemi.intensity = dark ? 0.8 : 0.95;
    };
    applyThemeColors();

    const themeObserver = new MutationObserver(applyThemeColors);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
    });
    resizeObserver.observe(container);

    const breathQuat = new THREE.Quaternion();
    const xAxis = new THREE.Vector3(1, 0, 0);
    let rafId = 0;
    const renderLoop = (now: number) => {
      rafId = window.requestAnimationFrame(renderLoop);
      const body = bodyRef.current;

      if (body && transitionRef.current) {
        const tr = transitionRef.current;
        const rawT = (now - tr.startTime) / TRANSITION_MS;
        if (rawT >= 1) {
          for (const name of body.order) {
            body.bones[name].quaternion.copy(tr.toQ[name]);
          }
          body.bones.root.position.copy(tr.toRootPos);
          transitionRef.current = null;
        } else {
          const eased = 1 - Math.pow(1 - Math.max(0, rawT), 3);
          for (const name of body.order) {
            body.bones[name].quaternion.slerpQuaternions(
              tr.fromQ[name],
              tr.toQ[name],
              eased
            );
          }
          body.bones.root.position.lerpVectors(
            tr.fromRootPos,
            tr.toRootPos,
            eased
          );
        }
      } else if (body && breathingRef.current && targetBoneQRef.current) {
        const spine = body.bones['spine02'] ?? body.bones['spine03'];
        const baseQ = spine ? targetBoneQRef.current[spine.name] : undefined;
        if (spine && baseQ) {
          const phase = Math.sin((now / 1000) * ((Math.PI * 2) / 4.8));
          breathQuat.setFromAxisAngle(xAxis, phase * 0.014);
          spine.quaternion.copy(baseQ).multiply(breathQuat);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      controls.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      matGeo.dispose();
      matMat.dispose();
      if (bodyRef.current) {
        holder.remove(bodyRef.current.root);
        disposeBody(bodyRef.current);
        bodyRef.current = null;
      }
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
      holderRef.current = null;
      floorGroupRef.current = null;
      matRef.current = null;
      keyLightRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, []);

  // Load selected CC0 character GLB once (reused across all 291 poses!)
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    let cancelled = false;
    setLoadingBody(true);
    setError(null);
    const charMeta =
      OPEN_YOGA_CHARACTERS.find((c) => c.id === characterId) ??
      OPEN_YOGA_CHARACTERS[0];

    loadCharacterBody(characterId, charMeta.palette)
      .then((nextBody) => {
        if (cancelled) {
          disposeBody(nextBody);
          return;
        }
        if (bodyRef.current) {
          holder.remove(bodyRef.current.root);
          disposeBody(bodyRef.current);
        }
        transitionRef.current = null;
        targetBoneQRef.current = null;
        bodyRef.current = nextBody;
        holder.add(nextBody.root);
        hasFramedRef.current = false;
        setLoadingBody(false);

        // Immediately apply the latest active pose if already fetched
        const currentPose = activePoseRef.current;
        if (currentPose.has3D !== false) {
          const targetPoseId = currentPose.id;
          loadOpenYogaPoseDoc(targetPoseId).then((doc) => {
            if (
              cancelled ||
              !doc ||
              bodyRef.current !== nextBody ||
              activePoseRef.current.id !== targetPoseId
            ) {
              return;
            }
            applyPoseImmediate(nextBody, doc);
            const targetQs: Record<string, THREE.Quaternion> = {};
            for (const name of nextBody.order) {
              targetQs[name] = nextBody.bones[name].quaternion.clone();
            }
            targetBoneQRef.current = targetQs;
            frameCameraToBody(nextBody);
            hasFramedRef.current = true;
          });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setError('Could not load 3D model. Check your connection and retry.');
        setLoadingBody(false);
      });

    return () => {
      cancelled = true;
    };
    // Only reload GLB when character or retry changes — NOT when switching poses!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characterId, retryToken]);

  // Apply pose doc with smooth slerp transition when switching poses
  useEffect(() => {
    if (pose.has3D === false) {
      setLoadingPose(false);
      return;
    }
    let cancelled = false;
    setLoadingPose(true);
    setError(null);

    loadOpenYogaPoseDoc(pose.id).then((doc) => {
      if (cancelled) return;
      setLoadingPose(false);
      if (!doc) {
        setError('3D pose file unavailable offline.');
        return;
      }
      const body = bodyRef.current;
      if (!body) return;

      const animate = hasFramedRef.current && !prefersReducedMotion();
      const fromQ: Record<string, THREE.Quaternion> = {};
      const fromRootPos = body.bones.root.position.clone();
      if (animate) {
        for (const name of body.order) {
          fromQ[name] = body.bones[name].quaternion.clone();
        }
      }

      applyPoseImmediate(body, doc);

      const toQ: Record<string, THREE.Quaternion> = {};
      for (const name of body.order) {
        toQ[name] = body.bones[name].quaternion.clone();
      }
      const toRootPos = body.bones.root.position.clone();
      targetBoneQRef.current = toQ;

      if (animate) {
        for (const name of body.order) {
          body.bones[name].quaternion.copy(fromQ[name]);
        }
        body.bones.root.position.copy(fromRootPos);
        transitionRef.current = {
          startTime: performance.now(),
          fromQ,
          toQ,
          fromRootPos,
          toRootPos,
        };
      } else {
        transitionRef.current = null;
      }

      frameCameraToBody(body);
      hasFramedRef.current = true;
    });

    return () => {
      cancelled = true;
    };
  }, [pose.id, pose.has3D, retryToken, frameCameraToBody]);

  const showFallback = pose.has3D === false || Boolean(error);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border border-black/[0.08] dark:border-white/[0.08] bg-[#f2f4f7] dark:bg-[#15181c] ${className}`}
    >
      <div
        ref={containerRef}
        className={`w-full h-full touch-none cursor-grab active:cursor-grabbing ${
          showFallback ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
        aria-label={`Interactive 3D view of ${pose.name}`}
      />

      {/* Loading overlay */}
      {!showFallback && (loadingBody || loadingPose) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f2f4f7]/75 dark:bg-[#15181c]/75 backdrop-blur-[2px] pointer-events-none">
          <div className="zeqon-boot-bar" />
          <p className="text-[11px] font-medium text-zeqon-muted">
            {loadingBody ? 'Loading 3D figure...' : 'Posing...'}
          </p>
        </div>
      )}

      {/* Fallback when offline / WebGL unavailable / missing pose */}
      {showFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center gap-2">
          <GlossIcon name="activity" size={28} className="text-zeqon-subtle" />
          <p className="text-xs font-semibold text-zeqon-ink">{pose.name}</p>
          {pose.sanskrit && (
            <p className="text-[11px] italic text-zeqon-muted">{pose.sanskrit}</p>
          )}
          <p className="text-[10.5px] text-zeqon-subtle max-w-[260px]">
            {error ?? '3D pose preview requires an online connection.'}
          </p>
          {pose.has3D !== false && (
            <button
              type="button"
              onClick={() => setRetryToken((n) => n + 1)}
              className="mt-1 min-h-[30px] px-3 rounded-lg neu-btn text-[11px] font-semibold text-zeqon-ink"
            >
              Retry 3D
            </button>
          )}
        </div>
      )}

      {/* Top character switcher pill */}
      {!showFallback && (
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-0.5 bg-black/55 backdrop-blur-sm rounded-lg p-0.5 pointer-events-auto">
            {OPEN_YOGA_CHARACTERS.slice(0, 4).map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setCharacterId(ch.id)}
                className={`min-h-[26px] px-2 rounded-md text-[10px] font-semibold transition-colors ${
                  characterId === ch.id
                    ? 'bg-white text-[#111316]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline-flex items-center px-2 py-1 rounded-md bg-black/45 backdrop-blur-sm text-[9.5px] font-medium text-white/85">
            Drag to orbit · Scroll to zoom
          </span>
        </div>
      )}

      {/* Bottom controls */}
      {!showFallback && (
        <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-2 pointer-events-none">
          <button
            type="button"
            onClick={() => setBreathing((v) => !v)}
            className="pointer-events-auto min-h-[28px] px-2.5 rounded-lg bg-black/55 backdrop-blur-sm text-white text-[10.5px] font-semibold hover:bg-black/70 transition-colors"
          >
            {breathing ? 'Breath: On' : 'Breath: Off'}
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="pointer-events-auto min-h-[28px] px-2.5 rounded-lg bg-black/55 backdrop-blur-sm text-white text-[10.5px] font-semibold hover:bg-black/70 transition-colors"
          >
            Reset View
          </button>
        </div>
      )}
    </div>
  );
};

export default YogaPose3DViewer;
