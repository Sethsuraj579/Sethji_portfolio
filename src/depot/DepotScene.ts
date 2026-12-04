import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CONTAINER_SPECS, type ContainerCardContent } from '../profileData';

export interface CardBox {
  left: number;
  top: number;
  width: number;
  height: number;
  tight: boolean;
  scaleC: number;
}

export interface DepotCallbacks {
  onCardState: (openId: string | null, box: CardBox | null) => void;
  onPillOverlap: (hidden: boolean) => void;
  onContainerOpened?: (id: string) => void;
}

interface ContainerRig {
  spec: ContainerCardContent;
  group: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  labelMesh: THREE.Mesh;
  labelMat: THREE.MeshBasicMaterial;
  L: number;
  H: number;
  D: number;
  F: number;
  T: number;
  homePos: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  homeEuler: THREE.Euler;
  currentPos: THREE.Vector3;
  currentQuat: THREE.Quaternion;
  currentScale: number;
  restDropOffsetY: number;
  restDropEulerDelta: THREE.Euler;
  doorProgress: number;
}

const SIZE_MAP: Record<'std' | 'hero' | 'cube', { L: number; H: number; D: number }> = {
  std: { L: 252, H: 104, D: 104 },
  hero: { L: 430, H: 158, D: 140 },
  cube: { L: 142, H: 96, D: 112 },
};

const INSIDE_COLOR = '#1A1D2B';
const STEEL_COLOR = '#E4E1DC';
const BOLT_COLOR = '#9b968f';
const LOCK_ROD_COLOR = '#d8d3cb';
const CABLE_COLOR = '#d9d6d0';

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function easeInQuad(t: number): number {
  return t * t;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createCorrugationCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(64, 4);
  for (let u = 0; u < 64; u++) {
    const nx = Math.cos((2 * Math.PI * u) / 64) * 0.62;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
    const r = Math.round((nx * 0.5 + 0.5) * 255);
    const g = 128;
    const b = Math.round((nz * 0.5 + 0.5) * 255);
    for (let y = 0; y < 4; y++) {
      const idx = (y * 64 + u) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function createLabelTexture(
  label: string,
  ink: string,
  widthPx: number,
  heightPx: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = Math.max(128, Math.round((1024 * heightPx) / widthPx));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const lines = label.split('\n');
  const maxWidth = w * 0.82;
  let fontSize = Math.round(h * (lines.length >= 2 ? 0.27 : 0.3));

  const applyFont = (size: number) => {
    ctx.font = `900 ${size}px "Archivo X", "Archivo", "Arial Black", sans-serif`;
    if ('fontStretch' in ctx) {
      ctx.fontStretch = 'expanded';
    }
  };

  applyFont(fontSize);
  let widest = 0;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width);
  }
  if (widest > maxWidth && widest > 0) {
    fontSize = Math.floor(fontSize * (maxWidth / widest));
    applyFont(fontSize);
  }

  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const lineHeight = fontSize * 0.9;
  const totalHeight = lineHeight * lines.length;
  const startY = h / 2 - totalHeight / 2 + lineHeight / 2;
  const x = w * 0.075;

  lines.forEach((line, i) => {
    ctx.fillText(line, x, startY + i * lineHeight);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export class DepotController {
  private canvas: HTMLCanvasElement;
  private wordEl: HTMLElement;
  private pillEl: HTMLElement | null;
  private callbacks: DepotCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private shadowCatcher!: THREE.Mesh;

  private railMesh!: THREE.Mesh;
  private boltsMesh!: THREE.InstancedMesh;
  private trolleyGroup!: THREE.Group;
  private cableMesh!: THREE.Mesh;
  private spreaderGroup!: THREE.Group;

  private rigs: Map<string, ContainerRig> = new Map();
  private pickables: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private isSoftwareGl = false;
  private reducedMotion = false;
  private disposed = false;

  // Layout parameters
  private vw = window.innerWidth;
  private vh = window.innerHeight;
  private isPortrait = false;
  private k = 1;
  private n = 1;
  private tx = 0;
  private ty = 0;
  private railY = -73;
  private centerWorld = new THREE.Vector3(720, -450, 0);

  // State machine
  private openId: string | null = null;
  private animating = false;
  private queuedId: string | null = null;
  private activeToken = 0;
  private rafId = 0;
  private timeoutId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private isLoopActive = false;

  // Crane state
  private trolleyX = 720;
  private cableLen = 118;
  private spreaderZ = 6;
  private measureCtx: CanvasRenderingContext2D;
  private normalCanvas: HTMLCanvasElement;
  private materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private normalTexCache = new Map<string, THREE.CanvasTexture>();

  // Scratch vectors
  private _v0 = new THREE.Vector3();
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _q0 = new THREE.Quaternion();
  private _q1 = new THREE.Quaternion();
  private _e0 = new THREE.Euler();
  private _dummy = new THREE.Object3D();

  constructor(
    canvas: HTMLCanvasElement,
    wordEl: HTMLElement,
    pillEl: HTMLElement | null,
    callbacks: DepotCallbacks
  ) {
    this.canvas = canvas;
    this.wordEl = wordEl;
    this.pillEl = pillEl;
    this.callbacks = callbacks;

    const mc = document.createElement('canvas');
    mc.width = 16;
    mc.height = 16;
    this.measureCtx = mc.getContext('2d')!;
    this.normalCanvas = createCorrugationCanvas();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  async init(): Promise<void> {
    if (this.disposed) return;

    // Wait briefly for webfonts so canvas labels render with Archivo X
    try {
      await Promise.race([
        Promise.allSettled([
          document.fonts.load('900 40px "Archivo X"'),
          document.fonts.load('800 16px "Manrope"'),
          document.fonts.load('italic 400 24px "Instrument Serif"'),
        ]),
        new Promise((resolve) => setTimeout(resolve, 1400)),
      ]);
    } catch {
      // Ignore font load errors in offline environments
    }
    if (this.disposed) return;

    this.setupRendererAndScene();
    this.buildCrane();
    this.buildContainers();
    this.computeLayout();
    this.bindEvents();
    this.requestRender();
  }

  private setupRendererAndScene(): void {
    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(20, window.innerWidth / window.innerHeight, 100, 10000);

    const ambient = new THREE.AmbientLight(0xffffff, 2.2);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xd27a5e, 0.22);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfffaf4, 0.78);
    this.keyLight.castShadow = true;
    const shadowRes = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.radius = 6;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.6;
    this.keyLight.shadow.camera.near = 100;
    this.keyLight.shadow.camera.far = 4500;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.fillLight = new THREE.DirectionalLight(0xffe6d8, 0.35);
    this.scene.add(this.fillLight);
    this.scene.add(this.fillLight.target);

    const catcherGeo = new THREE.PlaneGeometry(6000, 3000);
    catcherGeo.rotateX(-Math.PI / 2);
    const catcherMat = new THREE.ShadowMaterial({ opacity: 0.22 });
    this.shadowCatcher = new THREE.Mesh(catcherGeo, catcherMat);
    this.shadowCatcher.position.set(720, -742, 0);
    this.shadowCatcher.receiveShadow = true;
    this.scene.add(this.shadowCatcher);
  }

  private getNormalMap(repeatX: number, rotated: boolean): THREE.CanvasTexture {
    const key = `${repeatX}:${rotated ? 'r' : 'n'}`;
    const existing = this.normalTexCache.get(key);
    if (existing) return existing;

    const tex = new THREE.CanvasTexture(this.normalCanvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(1, repeatX), 1);
    if (rotated) {
      tex.center.set(0.5, 0.5);
      tex.rotation = Math.PI / 2;
    }
    tex.needsUpdate = true;
    this.normalTexCache.set(key, tex);
    return tex;
  }

  private getCorrugatedMaterial(
    color: string,
    length: number,
    rotated = false
  ): THREE.MeshStandardMaterial {
    const repeat = Math.max(1, Math.round(length / 10));
    const key = `${color}:${repeat}:${rotated ? 'r' : 'n'}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.6,
      metalness: 0,
      normalMap: this.getNormalMap(repeat, rotated),
      normalScale: new THREE.Vector2(0.55, 0.55),
    });
    this.materialCache.set(key, mat);
    return mat;
  }

  private buildContainers(): void {
    const rodMat = new THREE.MeshStandardMaterial({
      color: LOCK_ROD_COLOR,
      roughness: 0.38,
      metalness: 0.2,
    });

    for (const spec of CONTAINER_SPECS) {
      const { L, H, D } = SIZE_MAP[spec.size];
      const T = 4;
      const F = 7;

      const group = new THREE.Group();
      const homePos = new THREE.Vector3(spec.pos[0], -spec.pos[1], spec.pos[2]);
      const homeEuler = new THREE.Euler(spec.rot[0], spec.rot[1], spec.rot[2], 'XYZ');
      const homeQuat = new THREE.Quaternion().setFromEuler(homeEuler);

      group.position.copy(homePos);
      group.quaternion.copy(homeQuat);
      group.userData.containerId = spec.id;

      const outerSide = this.getCorrugatedMaterial(spec.color, L, false);
      const outerShort = this.getCorrugatedMaterial(spec.color, D, false);
      const outerRoof = this.getCorrugatedMaterial(spec.color, L, true);

      const insideBack = this.getCorrugatedMaterial(INSIDE_COLOR, L, false);
      const insideShort = this.getCorrugatedMaterial(INSIDE_COLOR, D, false);
      const insideRoof = this.getCorrugatedMaterial(INSIDE_COLOR, L, true);

      // Back wall (inner face is +z)
      const backMesh = new THREE.Mesh(new THREE.BoxGeometry(L, H, T), [
        outerSide,
        outerSide,
        outerSide,
        outerSide,
        insideBack,
        outerSide,
      ]);
      backMesh.position.set(0, 0, -D / 2 + T / 2);
      group.add(backMesh);

      // Roof (inner face is -y)
      const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(L, T, D), [
        outerRoof,
        outerRoof,
        outerRoof,
        insideRoof,
        outerRoof,
        outerRoof,
      ]);
      roofMesh.position.set(0, H / 2 - T / 2, 0);
      group.add(roofMesh);

      // Floor (inner face is +y)
      const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(L, T, D), [
        outerRoof,
        outerRoof,
        insideRoof,
        outerRoof,
        outerRoof,
        outerRoof,
      ]);
      floorMesh.position.set(0, -H / 2 + T / 2, 0);
      group.add(floorMesh);

      // Right wall (+x, inner face is -x)
      const rightMesh = new THREE.Mesh(new THREE.BoxGeometry(T, H, D), [
        outerShort,
        insideShort,
        outerShort,
        outerShort,
        outerShort,
        outerShort,
      ]);
      rightMesh.position.set(L / 2 - T / 2, 0, 0);
      group.add(rightMesh);

      // Left wall (-x, inner face is +x)
      const leftMesh = new THREE.Mesh(new THREE.BoxGeometry(T, H, D), [
        insideShort,
        outerShort,
        outerShort,
        outerShort,
        outerShort,
        outerShort,
      ]);
      leftMesh.position.set(-L / 2 + T / 2, 0, 0);
      group.add(leftMesh);

      // Frame bars (colour × 0.9, roughness .45, 0.5 px proud)
      const frameColor = new THREE.Color(spec.color).multiplyScalar(0.9);
      const frameMat = new THREE.MeshStandardMaterial({
        color: frameColor,
        roughness: 0.45,
        metalness: 0,
      });

      const postGeo = new THREE.BoxGeometry(F, H + 1, F);
      const px = L / 2 - F / 2 + 0.5;
      const py = H / 2 - F / 2 + 0.5;
      const pz = D / 2 - F / 2 + 0.5;

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(postGeo, frameMat);
          post.position.set(sx * px, 0, sz * pz);
          group.add(post);
        }
      }

      const longGeo = new THREE.BoxGeometry(L + 1, F, F);
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const rail = new THREE.Mesh(longGeo, frameMat);
          rail.position.set(0, sy * py, sz * pz);
          group.add(rail);
        }
      }

      const shortGeo = new THREE.BoxGeometry(F, F, D + 1);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const rail = new THREE.Mesh(shortGeo, frameMat);
          rail.position.set(sx * px, sy * py, 0);
          group.add(rail);
        }
      }

      // Doors
      const dW = L / 2 - F;
      const dH = H - 2 * F;
      const doorOuterMat = this.getCorrugatedMaterial(spec.color, dW, false);
      const doorInsideMat = this.getCorrugatedMaterial(INSIDE_COLOR, dW, false);
      const doorGeo = new THREE.BoxGeometry(dW, dH, T);
      const rodGeo = new THREE.CylinderGeometry(1.4, 1.4, dH * 0.92, 10);

      // Left door pivot at (-L/2 + F, 0, D/2 - F/2)
      const leftDoorPivot = new THREE.Group();
      leftDoorPivot.position.set(-L / 2 + F, 0, D / 2 - F / 2);
      const leftDoorMesh = new THREE.Mesh(doorGeo, [
        doorOuterMat,
        doorOuterMat,
        doorOuterMat,
        doorOuterMat,
        doorOuterMat,
        doorInsideMat,
      ]);
      leftDoorMesh.position.set(dW / 2, 0, 0);
      leftDoorPivot.add(leftDoorMesh);

      for (const frac of [0.32, 0.72]) {
        const rod = new THREE.Mesh(rodGeo, rodMat);
        rod.position.set(dW * frac, 0, -T / 2 - 1.4);
        leftDoorPivot.add(rod);
      }
      group.add(leftDoorPivot);

      // Right door pivot at (+L/2 - F, 0, D/2 - F/2)
      const rightDoorPivot = new THREE.Group();
      rightDoorPivot.position.set(L / 2 - F, 0, D / 2 - F / 2);
      const rightDoorMesh = new THREE.Mesh(doorGeo, [
        doorOuterMat,
        doorOuterMat,
        doorOuterMat,
        doorOuterMat,
        doorOuterMat,
        doorInsideMat,
      ]);
      rightDoorMesh.position.set(-dW / 2, 0, 0);
      rightDoorPivot.add(rightDoorMesh);

      for (const frac of [0.32, 0.72]) {
        const rod = new THREE.Mesh(rodGeo, rodMat);
        rod.position.set(-dW * frac, 0, -T / 2 - 1.4);
        rightDoorPivot.add(rod);
      }
      group.add(rightDoorPivot);

      // Label plane in front of closed doors
      const labelW = L - 2 * F;
      const labelH = H - 2 * F;
      const labelTex = createLabelTexture(spec.label, spec.ink, labelW, labelH);
      const labelMat = new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(labelW, labelH), labelMat);
      labelMesh.position.set(0, 0, D / 2 - F / 2 + T / 2 + 2.2);
      group.add(labelMesh);

      // Shadows & raycast tags
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.userData.containerId = spec.id;
          if (obj !== labelMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        }
      });

      this.scene.add(group);
      this.pickables.push(group);

      this.rigs.set(spec.id, {
        spec,
        group,
        leftDoorPivot,
        rightDoorPivot,
        labelMesh,
        labelMat,
        L,
        H,
        D,
        F,
        T,
        homePos: homePos.clone(),
        homeQuat: homeQuat.clone(),
        homeEuler: homeEuler.clone(),
        currentPos: homePos.clone(),
        currentQuat: homeQuat.clone(),
        currentScale: 1,
        restDropOffsetY: 0,
        restDropEulerDelta: new THREE.Euler(0, 0, 0, 'XYZ'),
        doorProgress: 0,
      });
    }
  }

  private buildCrane(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: STEEL_COLOR,
      roughness: 0.38,
      metalness: 0.1,
    });
    const boltMat = new THREE.MeshStandardMaterial({
      color: BOLT_COLOR,
      roughness: 0.45,
      metalness: 0.15,
    });
    const cableMat = new THREE.MeshStandardMaterial({
      color: CABLE_COLOR,
      roughness: 0.45,
      metalness: 0.15,
    });

    // Rail: cylinder r 6.5, 9000 long, horizontal, at y = railY, z = -10
    const railGeo = new THREE.CylinderGeometry(6.5, 6.5, 9000, 16);
    railGeo.rotateZ(Math.PI / 2);
    this.railMesh = new THREE.Mesh(railGeo, steelMat);
    this.railMesh.position.set(this.centerWorld.x, this.railY, -10);
    this.railMesh.castShadow = false;
    this.railMesh.receiveShadow = true;
    this.scene.add(this.railMesh);

    // 140 instanced bolts every 72 px along rail at z = -3.5
    const boltGeo = new THREE.SphereGeometry(2.2, 10, 8);
    this.boltsMesh = new THREE.InstancedMesh(boltGeo, boltMat, 140);
    this.boltsMesh.frustumCulled = false;
    this.scene.add(this.boltsMesh);

    // Trolley at (trolleyX, railY - 6, 6)
    this.trolleyGroup = new THREE.Group();
    const trolleyBody = new THREE.Mesh(new RoundedBoxGeometry(62, 30, 30, 4, 7), steelMat);
    trolleyBody.castShadow = true;
    trolleyBody.receiveShadow = true;
    this.trolleyGroup.add(trolleyBody);

    const wheelGeo = new THREE.CylinderGeometry(6, 6, 10, 16);
    wheelGeo.rotateX(Math.PI / 2);
    for (const wx of [-17, 17]) {
      const wheel = new THREE.Mesh(wheelGeo, steelMat);
      wheel.position.set(wx, 6, -12);
      wheel.castShadow = true;
      this.trolleyGroup.add(wheel);
    }

    const hub = new THREE.Mesh(new RoundedBoxGeometry(22, 16, 20, 3, 4), steelMat);
    hub.position.set(0, -22, 0);
    hub.castShadow = true;
    this.trolleyGroup.add(hub);
    this.scene.add(this.trolleyGroup);

    // Cable
    const cableGeo = new THREE.CylinderGeometry(2.4, 2.4, 1, 10);
    this.cableMesh = new THREE.Mesh(cableGeo, cableMat);
    this.cableMesh.castShadow = true;
    this.scene.add(this.cableMesh);

    // Spreader (height 24)
    this.spreaderGroup = new THREE.Group();
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 10, 16), steelMat);
    knob.position.set(0, 9, 0);
    knob.castShadow = true;
    this.spreaderGroup.add(knob);

    const plate = new THREE.Mesh(new RoundedBoxGeometry(58, 22, 30, 3, 5), steelMat);
    plate.castShadow = true;
    plate.receiveShadow = true;
    this.spreaderGroup.add(plate);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(90, 6, 10), steelMat);
    bar.position.set(0, -9, 0);
    bar.castShadow = true;
    bar.receiveShadow = true;
    this.spreaderGroup.add(bar);

    this.scene.add(this.spreaderGroup);
    this.updateCraneMeshes();
  }

  private updateCraneMeshes(): void {
    const anchorY = this.railY - 31;
    this.trolleyGroup.position.set(this.trolleyX, this.railY - 6, 6);
    this.cableMesh.scale.set(1, Math.max(1, this.cableLen), 1);
    this.cableMesh.position.set(this.trolleyX, anchorY - this.cableLen / 2, this.spreaderZ * 0.5 + 3);
    this.spreaderGroup.position.set(this.trolleyX, anchorY - this.cableLen - 12, this.spreaderZ);
  }

  private toWorld(sx: number, sy: number): THREE.Vector3 {
    return new THREE.Vector3((sx - this.tx) / this.k, -(sy - this.ty) / this.k, 0);
  }

  private toScreen(worldPos: THREE.Vector3): { x: number; y: number } {
    const p = this._v0.copy(worldPos).project(this.camera);
    return {
      x: ((p.x + 1) / 2) * this.vw,
      y: ((-p.y + 1) / 2) * this.vh,
    };
  }

  public computeLayout(): void {
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.isPortrait = this.vw / Math.max(1, this.vh) < 1.05;

    // 1. Measure & size giant word
    const wordText = this.wordEl.textContent || 'PROJECTS';
    this.wordEl.style.fontSize = '200px';
    const measuredW = this.wordEl.getBoundingClientRect().width || 1320;
    const fs = (this.vw * 1.005) * (200 / measuredW);
    this.wordEl.style.fontSize = '';

    this.measureCtx.font = `900 ${fs}px "Archivo X", "Archivo", "Arial Black", sans-serif`;
    if ('fontStretch' in this.measureCtx) {
      this.measureCtx.fontStretch = 'expanded';
    }
    const m = this.measureCtx.measureText(wordText);
    const fA = m.fontBoundingBoxAscent ?? fs * 0.78;
    const fD = m.fontBoundingBoxDescent ?? fs * 0.22;
    const aA = m.actualBoundingBoxAscent ?? fs * 0.72;

    if (!this.isPortrait) {
      this.k = Math.min(this.vw / 1440, this.vh / 900);
      this.tx = (this.vw - 1440 * this.k) / 2;
      this.ty = this.vh - 900 * this.k;
      this.n = Math.max(0.62, this.k);
    } else {
      this.n = Math.min(1, Math.max(0.62, this.vw / 560));
      this.k = this.vw / 1130;
      this.tx = this.vw / 2 - 768 * this.k;
    }

    const baseGap = this.isPortrait ? 34 * this.n : 35 * this.k;
    const wordB = baseGap - ((fs - (fA + fD)) / 2 + fD);
    const wordTop = this.vh - baseGap - aA;

    if (this.isPortrait) {
      this.ty = wordTop - 716 * this.k;
    }

    const wordX = -this.vw * 0.004;
    const railScreenY = Math.max(73 * this.k, 73 * this.n);
    this.railY = -(railScreenY - this.ty) / this.k;

    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--k', `${this.k}`);
    rootStyle.setProperty('--n', `${this.n}`);
    rootStyle.setProperty('--rail', `${railScreenY}px`);
    rootStyle.setProperty('--wordFS', `${fs}px`);
    rootStyle.setProperty('--wordX', `${wordX}px`);
    rootStyle.setProperty('--wordB', `${wordB}px`);
    rootStyle.setProperty('--wordH', `${aA}px`);

    // 2. Update camera & lights
    this.centerWorld.copy(this.toWorld(this.vw / 2, this.vh / 2));
    const D = (this.vh / this.k / 2) / Math.tan(THREE.MathUtils.degToRad(10));
    const pitch = THREE.MathUtils.degToRad(8);

    this.renderer.setSize(this.vw, this.vh, false);
    this.camera.aspect = this.vw / Math.max(1, this.vh);
    this.camera.near = 0.3 * D;
    this.camera.far = 3 * D;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(
      this.centerWorld.x,
      this.centerWorld.y + Math.sin(pitch) * D,
      Math.cos(pitch) * D
    );
    this.camera.lookAt(this.centerWorld.x, this.centerWorld.y, 0);
    this.camera.updateMatrixWorld(true);

    this.keyLight.position.set(
      this.centerWorld.x - 500,
      this.centerWorld.y + 1500,
      1100
    );
    this.keyLight.target.position.copy(this.centerWorld);
    this.keyLight.target.updateMatrixWorld();

    const sExtent = (Math.max(this.vw, this.vh) / this.k) * 0.75;
    this.keyLight.shadow.camera.left = -sExtent;
    this.keyLight.shadow.camera.right = sExtent;
    this.keyLight.shadow.camera.top = sExtent;
    this.keyLight.shadow.camera.bottom = -sExtent;
    this.keyLight.shadow.camera.updateProjectionMatrix();

    this.fillLight.position.set(
      this.centerWorld.x + 900,
      this.centerWorld.y + 200,
      900
    );
    this.fillLight.target.position.copy(this.centerWorld);
    this.fillLight.target.updateMatrixWorld();

    this.shadowCatcher.position.set(this.centerWorld.x, -742, 0);

    // 3. Update rail & bolts
    this.railMesh.position.set(this.centerWorld.x, this.railY, -10);
    for (let i = 0; i < 140; i++) {
      this._dummy.position.set(this.centerWorld.x + (i - 69.5) * 72, this.railY, -3.5);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      this.boltsMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.boltsMesh.instanceMatrix.needsUpdate = true;
    this.boltsMesh.computeBoundingSphere();

    // 4. Re-place open container & card if open
    if (this.openId && !this.animating) {
      const rig = this.rigs.get(this.openId);
      if (rig) {
        const hang = this.computeHangTarget(rig);
        rig.currentPos.copy(hang.pos);
        rig.currentQuat.identity();
        rig.currentScale = hang.scale;
        this.applyRigTransform(rig);

        const attach = this.getAttachWorld(rig);
        this.trolleyX = attach.x;
        this.spreaderZ = attach.z;
        this.cableLen = Math.max(8, this.railY - 31 - (attach.y + 24));
        this.updateCraneMeshes();
        this.emitCardBox(rig, hang.pos, hang.scale);
        this.checkPillOverlap(rig, hang.pos, hang.scale);
      }
    } else if (!this.animating) {
      this.updateCraneMeshes();
    }

    this.requestRender();
  }

  private getPileTopWorldY(): number {
    let maxTop = -Infinity;
    for (const rig of this.rigs.values()) {
      maxTop = Math.max(maxTop, rig.homePos.y + rig.H * 0.52);
    }
    return maxTop;
  }

  private computeHangTarget(rig: ContainerRig): { pos: THREE.Vector3; scale: number } {
    if (!this.isPortrait) {
      const bodyH = Math.max(218 * this.k, Math.min(170, this.vh * 0.42)) / this.k;
      const fitH = bodyH;
      const fitW = 2.5 * bodyH;
      const targetX = this.centerWorld.x;
      const targetY = this.railY - 48 * Math.min(1, bodyH / 218) - bodyH / 2;
      const scale = Math.min(fitW / rig.L, fitH / rig.H);
      return { pos: new THREE.Vector3(targetX, targetY, 70), scale };
    } else {
      const topLimit = this.railY - 40;
      const bottomLimit = this.getPileTopWorldY() + 30;
      const gap = Math.max(120, topLimit - bottomLimit);
      const fitW = (this.vw * (this.vw < 360 ? 0.93 : 0.86)) / this.k;
      const fitH = Math.min(0.62 * fitW, gap * 0.8);
      const targetX = this.centerWorld.x;
      const targetY = (topLimit + bottomLimit) / 2 + 10;
      const scale = Math.min(fitW / rig.L, fitH / rig.H);
      return { pos: new THREE.Vector3(targetX, targetY, 70), scale };
    }
  }

  private getAttachWorld(rig: ContainerRig): THREE.Vector3 {
    const localTop = this._v1.set(0, rig.H / 2, 0);
    return localTop
      .multiplyScalar(rig.currentScale)
      .applyQuaternion(rig.currentQuat)
      .add(rig.currentPos);
  }

  private applyRigTransform(rig: ContainerRig): void {
    rig.group.position.copy(rig.currentPos);
    rig.group.quaternion.copy(rig.currentQuat);
    rig.group.scale.setScalar(rig.currentScale);
    rig.group.updateMatrixWorld(true);

    const maxTheta = THREE.MathUtils.degToRad(this.isPortrait ? 98 : 122);
    const angle = maxTheta * rig.doorProgress;
    // Left door opens outward (-angle around Y), right door opens outward (+angle around Y)
    rig.leftDoorPivot.rotation.y = -angle;
    rig.rightDoorPivot.rotation.y = angle;

    const labelOpacity = Math.max(0, Math.min(1, 1 - 8 * rig.doorProgress));
    rig.labelMat.opacity = labelOpacity;
    rig.labelMesh.visible = labelOpacity > 0.01;
  }

  private setShadowCasting(rig: ContainerRig, enabled: boolean): void {
    rig.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj !== rig.labelMesh) {
        obj.castShadow = enabled;
      }
    });
  }

  private emitCardBox(rig: ContainerRig, hangPos: THREE.Vector3, scale: number): void {
    const hw = (rig.L / 2 - rig.F) * scale;
    const hh = (rig.H / 2 - rig.F) * scale;
    const backZ = (-rig.D / 2 + rig.T) * scale;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const pt = this.toScreen(
          this._v2.set(hangPos.x + sx * hw, hangPos.y + sy * hh, hangPos.z + backZ)
        );
        minX = Math.min(minX, pt.x);
        maxX = Math.max(maxX, pt.x);
        minY = Math.min(minY, pt.y);
        maxY = Math.max(maxY, pt.y);
      }
    }

    const width = Math.max(40, maxX - minX);
    const height = Math.max(40, maxY - minY);
    const scaleC = Math.min(height / 200, width / 480);

    this.callbacks.onCardState(rig.spec.id, {
      left: minX,
      top: minY,
      width,
      height,
      tight: height < 112,
      scaleC,
    });
  }

  private checkPillOverlap(rig: ContainerRig, hangPos: THREE.Vector3, scale: number): void {
    if (!this.pillEl) {
      this.callbacks.onPillOverlap(false);
      return;
    }
    const pillRect = this.pillEl.getBoundingClientRect();
    if (pillRect.width === 0) {
      this.callbacks.onPillOverlap(false);
      return;
    }
    const canvasRect = this.canvas.getBoundingClientRect();
    const pLeft = pillRect.left - canvasRect.left;
    const pRight = pillRect.right - canvasRect.left;
    const pTop = pillRect.top - canvasRect.top;
    const pBottom = pillRect.bottom - canvasRect.top;

    const theta = THREE.MathUtils.degToRad(this.isPortrait ? 98 : 122);
    const dW = (rig.L / 2 - rig.F) * scale;
    const hw = (rig.L / 2) * scale + Math.max(0, -dW * Math.cos(theta));
    const hh = (rig.H / 2) * scale;
    const frontZ = (rig.D / 2) * scale + dW * Math.sin(theta);
    const backZ = (-rig.D / 2) * scale;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [backZ, frontZ]) {
          const pt = this.toScreen(
            this._v2.set(hangPos.x + sx * hw, hangPos.y + sy * hh, hangPos.z + sz)
          );
          minX = Math.min(minX, pt.x);
          maxX = Math.max(maxX, pt.x);
          minY = Math.min(minY, pt.y);
          maxY = Math.max(maxY, pt.y);
        }
      }
    }

    const pad = 8;
    const overlaps =
      maxX + pad >= pLeft &&
      minX - pad <= pRight &&
      maxY + pad >= pTop &&
      minY - pad <= pBottom;

    this.callbacks.onPillOverlap(overlaps);
  }

  private getDependents(id: string): Array<{
    rig: ContainerRig;
    dropY: number;
    rotDelta: THREE.Euler;
  }> {
    if (id === 'about') {
      const kit = this.rigs.get('kit');
      return kit
        ? [{ rig: kit, dropY: -90, rotDelta: new THREE.Euler(0, 0, 0, 'XYZ') }]
        : [];
    }
    if (id === 'work') {
      const list: Array<{ rig: ContainerRig; dropY: number; rotDelta: THREE.Euler }> = [];
      const about = this.rigs.get('about');
      const kit = this.rigs.get('kit');
      const hello = this.rigs.get('hello');
      if (about) list.push({ rig: about, dropY: -194, rotDelta: new THREE.Euler(0, 0, 0, 'XYZ') });
      if (kit) list.push({ rig: kit, dropY: -194, rotDelta: new THREE.Euler(0, 0, 0, 'XYZ') });
      if (hello) {
        list.push({
          rig: hello,
          dropY: -126,
          rotDelta: new THREE.Euler(-0.05, 0, 0.3, 'XYZ'),
        });
      }
      return list;
    }
    return [];
  }

  private tween(
    durationSec: number,
    onUpdate: (t: number) => void,
    token: number
  ): Promise<boolean> {
    if (this.reducedMotion || durationSec <= 0) {
      onUpdate(1);
      this.requestRender();
      return Promise.resolve(token === this.activeToken && !this.disposed);
    }

    return new Promise((resolve) => {
      const start = performance.now();
      const durationMs = durationSec * 1000;

      const step = () => {
        if (this.disposed || token !== this.activeToken) {
          this.isLoopActive = false;
          resolve(false);
          return;
        }
        const elapsed = performance.now() - start;
        const raw = Math.min(1, elapsed / durationMs);
        onUpdate(raw);
        this.renderer.render(this.scene, this.camera);

        if (raw >= 1) {
          this.isLoopActive = false;
          resolve(true);
          return;
        }

        this.isLoopActive = true;
        if (this.isSoftwareGl) {
          this.afterDraw(() => {
            if (!this.disposed && token === this.activeToken) {
              this.rafId = requestAnimationFrame(step);
            } else {
              resolve(false);
            }
          });
        } else {
          this.rafId = requestAnimationFrame(step);
        }
      };

      this.rafId = requestAnimationFrame(step);
    });
  }

  private wait(sec: number, token: number): Promise<boolean> {
    if (this.reducedMotion || sec <= 0) {
      return Promise.resolve(token === this.activeToken && !this.disposed);
    }
    return new Promise((resolve) => {
      this.timeoutId = window.setTimeout(() => {
        resolve(!this.disposed && token === this.activeToken);
      }, sec * 1000);
    });
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.timeoutId = window.setTimeout(cb, 80);
          }
        };
        this.timeoutId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback if fenceSync unavailable
    }
    this.timeoutId = window.setTimeout(cb, 80);
  }

  private requestRender(): void {
    if (this.disposed || this.isLoopActive) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.rafId = requestAnimationFrame(() => {
      this.renderDirty = false;
      if (this.disposed) return;
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed && !this.isLoopActive) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public async pick(id: string): Promise<void> {
    if (this.disposed) return;
    if (this.animating) {
      this.queuedId = id;
      return;
    }

    if (this.openId === id) {
      await this.closeCurrent();
      return;
    }

    if (this.openId && this.openId !== id) {
      await this.closeCurrent();
      if (this.disposed) return;
    }

    await this.pickUp(id);
  }

  public async closeIfOpen(): Promise<void> {
    if (this.openId && !this.animating) {
      await this.closeCurrent();
    }
  }

  private async pickUp(id: string): Promise<void> {
    const rig = this.rigs.get(id);
    if (!rig) return;

    this.animating = true;
    const token = ++this.activeToken;

    const attachHome = this.getAttachWorld(rig);
    const startTrolleyX = this.trolleyX;
    const dist = Math.abs(attachHome.x - startTrolleyX);
    const travelDur = 0.22 + dist / 2600;

    // 1. Trolley travels along rail to attach point
    const ok1 = await this.tween(
      travelDur,
      (raw) => {
        const a = easeInOutCubic(raw);
        this.trolleyX = THREE.MathUtils.lerp(startTrolleyX, attachHome.x, a);
        this.updateCraneMeshes();
      },
      token
    );
    if (!ok1) return this.finishAnim();

    // 2. Cable lowers onto container: 0.36 s, ease-out quad
    const startCableLen = this.cableLen;
    const targetCableLen = Math.max(8, this.railY - 31 - (attachHome.y + 24));
    const startSpreaderZ = this.spreaderZ;

    const ok2 = await this.tween(
      0.36,
      (raw) => {
        const a = easeOutQuad(raw);
        this.cableLen = THREE.MathUtils.lerp(startCableLen, targetCableLen, a);
        this.spreaderZ = THREE.MathUtils.lerp(startSpreaderZ, attachHome.z, a);
        this.updateCraneMeshes();
      },
      token
    );
    if (!ok2) return this.finishAnim();

    // Pause 0.08 s (grab)
    if (!(await this.wait(0.08, token))) return this.finishAnim();

    // 3. Hoist 0.55 s, ease-out quad
    this.setShadowCasting(rig, false);
    const hang = this.computeHangTarget(rig);
    const startPos = rig.currentPos.clone();
    const startQuat = rig.currentQuat.clone();
    const identityQuat = new THREE.Quaternion();
    const startScale = rig.currentScale;

    // Schedule dependents drop 0.12 s into hoist
    const dependents = this.getDependents(id);
    const runDependentsDrop = async () => {
      if (dependents.length === 0) return;
      if (!(await this.wait(0.12, token))) return;
      await this.tween(
        0.38,
        (raw) => {
          const a = easeInQuad(raw);
          for (const dep of dependents) {
            dep.rig.currentPos.set(
              dep.rig.homePos.x,
              dep.rig.homePos.y + dep.dropY * a,
              dep.rig.homePos.z
            );
            this._e0.set(
              dep.rig.homeEuler.x + dep.rotDelta.x * a,
              dep.rig.homeEuler.y + dep.rotDelta.y * a,
              dep.rig.homeEuler.z + dep.rotDelta.z * a,
              'XYZ'
            );
            dep.rig.currentQuat.setFromEuler(this._e0);
            this.applyRigTransform(dep.rig);
          }
        },
        token
      );
      if (this.disposed || token !== this.activeToken) return;
      // 0.18 s, 4 px bounce
      await this.tween(
        0.18,
        (raw) => {
          const b = Math.sin(Math.PI * raw) * (1 - raw) * 4;
          for (const dep of dependents) {
            dep.rig.currentPos.y = dep.rig.homePos.y + dep.dropY + b;
            this.applyRigTransform(dep.rig);
          }
        },
        token
      );
    };

    const depPromise = runDependentsDrop();

    const ok3 = await this.tween(
      0.55,
      (raw) => {
        const a = easeOutQuad(raw);
        rig.currentPos.lerpVectors(startPos, hang.pos, a);
        rig.currentQuat.slerpQuaternions(startQuat, identityQuat, a);
        rig.currentScale = THREE.MathUtils.lerp(startScale, hang.scale, a);
        this.applyRigTransform(rig);

        const attach = this.getAttachWorld(rig);
        this.trolleyX = attach.x;
        this.spreaderZ = attach.z;
        this.cableLen = Math.max(8, this.railY - 31 - (attach.y + 24));
        this.updateCraneMeshes();
      },
      token
    );
    if (!ok3) return this.finishAnim();

    this.openId = id;
    this.callbacks.onContainerOpened?.(id);
    this.checkPillOverlap(rig, hang.pos, hang.scale);

    // 4. Settling swing (0.7 s) + 5. Card reveal (after 0.05 s) + 6. Doors open (0.42 s, ease-out cubic)
    const swingPromise = this.tween(
      0.7,
      (raw) => {
        const rz = 0.03 * Math.sin(3 * Math.PI * raw) * (1 - raw);
        this._e0.set(0, 0, rz, 'XYZ');
        rig.currentQuat.setFromEuler(this._e0);
        this.applyRigTransform(rig);
      },
      token
    );

    const cardPromise = (async () => {
      if (!(await this.wait(0.05, token))) return;
      this.emitCardBox(rig, hang.pos, hang.scale);
    })();

    const doorsPromise = this.tween(
      0.42,
      (raw) => {
        rig.doorProgress = easeOutCubic(raw);
        this.applyRigTransform(rig);
      },
      token
    );

    await Promise.all([depPromise, swingPromise, cardPromise, doorsPromise]);
    this.finishAnim();
  }

  private async closeCurrent(): Promise<void> {
    if (!this.openId) return;
    const id = this.openId;
    const rig = this.rigs.get(id);
    if (!rig) {
      this.openId = null;
      return;
    }

    this.animating = true;
    const token = ++this.activeToken;

    // 1. Card fades out; doors close 0.17 s, ease-in quad; label fades back in
    this.callbacks.onCardState(null, null);
    this.callbacks.onPillOverlap(false);

    const startDoor = rig.doorProgress;
    const ok1 = await this.tween(
      0.17,
      (raw) => {
        const a = easeInQuad(raw);
        rig.doorProgress = THREE.MathUtils.lerp(startDoor, 0, a);
        this.applyRigTransform(rig);
      },
      token
    );
    if (!ok1) return this.finishAnim();

    // 2. Pause 0.06 s
    if (!(await this.wait(0.06, token))) return this.finishAnim();

    // Lower back to exact home pose: 0.42 s, ease in-out quad
    const startPos = rig.currentPos.clone();
    const startQuat = rig.currentQuat.clone();
    const startScale = rig.currentScale;

    const dependents = this.getDependents(id);
    const runDependentsRise = async () => {
      if (dependents.length === 0) return;
      if (!(await this.wait(0.24, token))) return;
      await this.tween(
        0.3,
        (raw) => {
          const a = easeOutQuad(raw);
          for (const dep of dependents) {
            dep.rig.currentPos.set(
              dep.rig.homePos.x,
              dep.rig.homePos.y + dep.dropY * (1 - a),
              dep.rig.homePos.z
            );
            this._e0.set(
              dep.rig.homeEuler.x + dep.rotDelta.x * (1 - a),
              dep.rig.homeEuler.y + dep.rotDelta.y * (1 - a),
              dep.rig.homeEuler.z + dep.rotDelta.z * (1 - a),
              'XYZ'
            );
            dep.rig.currentQuat.setFromEuler(this._e0);
            this.applyRigTransform(dep.rig);
          }
        },
        token
      );
    };

    const risePromise = runDependentsRise();

    const ok2 = await this.tween(
      0.42,
      (raw) => {
        const a = easeInOutQuad(raw);
        rig.currentPos.lerpVectors(startPos, rig.homePos, a);
        rig.currentQuat.slerpQuaternions(startQuat, rig.homeQuat, a);
        rig.currentScale = THREE.MathUtils.lerp(startScale, 1, a);
        this.applyRigTransform(rig);

        const attach = this.getAttachWorld(rig);
        this.trolleyX = attach.x;
        this.spreaderZ = attach.z;
        this.cableLen = Math.max(8, this.railY - 31 - (attach.y + 24));
        this.updateCraneMeshes();
      },
      token
    );
    if (!ok2) return this.finishAnim();

    this.setShadowCasting(rig, true);
    this.openId = null;

    // 3. Landing bounce: y += sin(πt) * (1-t) * 5 over 0.2 s
    const bouncePromise = this.tween(
      0.2,
      (raw) => {
        const b = Math.sin(Math.PI * raw) * (1 - raw) * 5;
        rig.currentPos.y = rig.homePos.y + b;
        this.applyRigTransform(rig);
      },
      token
    );

    // 4. Empty cable retracts to 118 rest length: 0.3 s, ease-out quad
    const startCable = this.cableLen;
    const startZ = this.spreaderZ;
    const retractPromise = this.tween(
      0.3,
      (raw) => {
        const a = easeOutQuad(raw);
        this.cableLen = THREE.MathUtils.lerp(startCable, 118, a);
        this.spreaderZ = THREE.MathUtils.lerp(startZ, 6, a);
        this.updateCraneMeshes();
      },
      token
    );

    await Promise.all([risePromise, bouncePromise, retractPromise]);
    this.finishAnim();
  }

  private finishAnim(): void {
    this.animating = false;
    this.requestRender();
    const next = this.queuedId;
    this.queuedId = null;
    if (next && !this.disposed) {
      void this.pick(next);
    }
  }

  private getHitContainerId(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, true);
    for (const hit of hits) {
      const id = hit.object.userData.containerId;
      if (typeof id === 'string') return id;
    }
    return null;
  }

  private onPointerMove = (e: PointerEvent) => {
    const hitId = this.getHitContainerId(e.clientX, e.clientY);
    this.canvas.style.cursor = hitId ? 'pointer' : 'default';
  };

  private onPointerClick = (e: MouseEvent) => {
    const hitId = this.getHitContainerId(e.clientX, e.clientY);
    if (hitId) {
      void this.pick(hitId);
    }
  };

  private onResize = () => {
    this.computeLayout();
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('click', this.onPointerClick);
    window.addEventListener('resize', this.onResize);
  }

  public dispose(): void {
    this.disposed = true;
    this.activeToken++;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timeoutId);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('click', this.onPointerClick);
    window.removeEventListener('resize', this.onResize);

    this.scene?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.normalTexCache.forEach((t) => t.dispose());
    this.normalTexCache.clear();
    this.materialCache.clear();
    this.renderer?.dispose();
  }
}
