"use client";

/**
 * CityFooter — a real-time 3D city for the bottom of the footer.
 * Night theme: dark avenue, lit windows, lamp glow and stars.
 * Light theme: a clear morning avenue with warm sun, soft sky and daylight towers.
 * Four lanes of moving traffic (supercars, sedans, buses, trucks) in both.
 *
 * Engineering notes
 *  - All towers are baked into 3 merged meshes (one per window pattern) + 1 merged
 *    line mesh for the fine edges, so the city costs ~5 draw calls instead of hundreds.
 *  - Window repeat/offset is baked into vertex UVs, so only 3 textures exist in total.
 *  - Every lane has ONE constant speed, so vehicles can never overtake / clip each other.
 *  - Rendering pauses when the footer is off-screen; static frame for reduced motion.
 *
 * Requires:  npm i three   (and  npm i -D @types/three  for TypeScript)
 * Usage:     <CityFooter />   as the last child of your <footer>.
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Props = { className?: string; height?: string };
type Kind = "super" | "sedan" | "bus" | "truck";
type Theme = "dark" | "light";

/* ------------------------------------------------------------------ */
/*  TUNABLES — change these to re-balance the scene                    */
/* ------------------------------------------------------------------ */
const CFG = {
  seed: 20261127,
  // city extent along the avenue (z). Camera sits at z=38 looking down -z.
  zStart: 34,
  zEnd: -255,
  // spacing between neighbouring towers in one row (bigger = airier)
  towerGapMin: 5,
  towerGapMax: 10,
  // occasional bigger "plaza" gaps
  plazaMin: 16,
  plazaMax: 34,
  // building rows going outward from the road: near → far
  layers: [
    { x0: 13, wMin: 11, wMax: 17, dMin: 14, dMax: 20, hMin: 7, hMax: 20, plaza: 0.3 },
    { x0: 36, wMin: 16, wMax: 24, dMin: 16, dMax: 24, hMin: 22, hMax: 52, plaza: 0.3 },
    { x0: 66, wMin: 20, wMax: 32, dMin: 20, dMax: 32, hMin: 46, hMax: 105, plaza: 0.2 },
  ],
  // traffic (speed in world units / second, one constant speed per lane)
  lanes: [
    { x: -5.4, dir: 1, speed: 11, kinds: ["sedan", "bus", "truck", "sedan", "sedan", "truck"] },
    { x: -1.8, dir: 1, speed: 24, kinds: ["super", "super", "sedan", "super", "super", "super"] },
    { x: 1.8, dir: -1, speed: 27, kinds: ["super", "sedan", "super", "super", "super", "sedan"] },
    { x: 5.4, dir: -1, speed: 12, kinds: ["sedan", "truck", "sedan", "bus", "sedan", "truck"] },
  ] as { x: number; dir: 1 | -1; speed: number; kinds: Kind[] }[],
  carPalette: [0xe9ecf1, 0xb7bcc6, 0x2a2d33, 0xf5f5f5, 0x6c727d],
  superPalette: [0xf2f4f8, 0x15171b, 0xe11d2e, 0x8e98a8],
  fogDensity: 0.0068,
  cameraDrift: 0.15,
};

type Palette = {
  clear: number;
  fog: number;
  fogDensity: number;
  exposure: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  key: number;
  keyIntensity: number;
  rim: number;
  rimIntensity: number;
  ground: number;
  road: number;
  roadRough: number;
  roadMetal: number;
  walk: number;
  line: number;
  baseColors: number[];
  edge: number;
  edgeOpacity: number;
  antenna: number;
  lampPole: number;
  haze: number;
  hazeOpacity: number;
  glass: number;
  glassMetal: number;
  glassRough: number;
  busGlass: number;
  busGlassEmissive: number;
  busGlassIntensity: number;
  head: number;
  tail: number;
  tire: number;
  carPalette: number[];
  superPalette: number[];
};

const PALETTES: Record<Theme, Palette> = {
  dark: {
    clear: 0x000000,
    fog: 0x000000,
    fogDensity: CFG.fogDensity,
    exposure: 1.05,
    hemiSky: 0x8fa0b8,
    hemiGround: 0x000000,
    hemi: 0.55,
    key: 0xffffff,
    keyIntensity: 1.0,
    rim: 0x9db6ff,
    rimIntensity: 0.55,
    ground: 0x040405,
    road: 0x0a0a0c,
    roadRough: 0.38,
    roadMetal: 0.6,
    walk: 0x15161a,
    line: 0x8a8f99,
    baseColors: [0x14161a, 0x181a1f, 0x101216],
    edge: 0xffffff,
    edgeOpacity: 0.2,
    antenna: 0x555a63,
    lampPole: 0x1a1c20,
    haze: 0x9fb0c8,
    hazeOpacity: 0.22,
    glass: 0x030405,
    glassMetal: 1,
    glassRough: 0.08,
    busGlass: 0x0a0d12,
    busGlassEmissive: 0xaec4ff,
    busGlassIntensity: 0.35,
    head: 0xf4f8ff,
    tail: 0xff2e2e,
    tire: 0x050505,
    carPalette: CFG.carPalette,
    superPalette: CFG.superPalette,
  },
  light: {
    clear: 0xe4edf3,
    fog: 0xe9e3d6,
    fogDensity: 0.0042,
    exposure: 1.1,
    hemiSky: 0xcfe3f5,
    hemiGround: 0xd8cbb4,
    hemi: 1.35,
    key: 0xffdfb0,
    keyIntensity: 2.1,
    rim: 0xa8c8ee,
    rimIntensity: 0.45,
    ground: 0xbdb9ad,
    road: 0x555b60,
    roadRough: 0.75,
    roadMetal: 0.08,
    walk: 0xc2bdb0,
    line: 0xf3f2ea,
    baseColors: [0xc3ccd4, 0xd2d8dd, 0xb4bec7],
    edge: 0x4a5a68,
    edgeOpacity: 0.22,
    antenna: 0x6b7480,
    lampPole: 0x9aa2a8,
    haze: 0xffe3bb,
    hazeOpacity: 0.4,
    glass: 0x5b7182,
    glassMetal: 0.55,
    glassRough: 0.24,
    busGlass: 0x98b3c6,
    busGlassEmissive: 0x000000,
    busGlassIntensity: 0,
    head: 0xf2f2ea,
    tail: 0xc93b3b,
    tire: 0x2b2e30,
    carPalette: [0xf3f3f1, 0xc3ccd4, 0x39424c, 0xd8dde0, 0x87939d],
    superPalette: [0xf6f7f8, 0x232830, 0xd83a45, 0x9aa7b4],
  },
};

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.25, "rgba(255,255,255,0.5)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeWindowTexture(rand: () => number, density: number, night: boolean) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = night ? "#000" : "#ffffff";
  g.fillRect(0, 0, 128, 256);
  const cols = 4;
  const rows = 8;
  const cw = 128 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (rand() < density) {
        const b = 0.35 + rand() * 0.65;
        const warm = rand() < 0.22;
        let rr: number;
        let gg: number;
        let bb: number;
        if (night) {
          rr = Math.round((warm ? 255 : 205) * b);
          gg = Math.round((warm ? 214 : 222) * b);
          bb = Math.round((warm ? 160 : 240) * b);
        } else {
          const shade = 0.72 + rand() * 0.28;
          rr = Math.round((warm ? 150 : 86) * shade);
          gg = Math.round((warm ? 142 : 108) * shade);
          bb = Math.round((warm ? 128 : 132) * shade);
        }
        g.fillStyle = `rgb(${rr},${gg},${bb})`;
        g.fillRect(k * cw + 7, r * rh + 6, cw - 14, rh - 12);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeSkyTexture() {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 512;
  const g = c.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, "#8fb8de");
  gr.addColorStop(0.42, "#cfe2f0");
  gr.addColorStop(0.76, "#f3e2c8");
  gr.addColorStop(1, "#f7ead8");
  g.fillStyle = gr;
  g.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function CityFooter({
  className,
  height = "clamp(300px, 27vw, 480px)",
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const sync = () => {
      setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    };
    const frame = requestAnimationFrame(sync);
    window.addEventListener("themechange", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("themechange", sync);
    };
  }, []);

  useEffect(() => {
    const host = wrap.current;
    if (!host) return;

    const night = theme === "dark";
    const p = PALETTES[theme];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.innerWidth < 768;
    const rand = mulberry32(CFG.seed);
    const R = (a: number, b: number) => a + (b - a) * rand();

    // ---------- renderer / scene ----------
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
    } catch {
      return; // no WebGL → the black container simply stays black
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.25 : 1.75));
    renderer.setClearColor(p.clear, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = p.exposure;
    renderer.domElement.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0";
    host.appendChild(renderer.domElement);

    const glowTex = makeGlowTexture();
    const textures: THREE.Texture[] = [glowTex];

    const scene = new THREE.Scene();
    const skyTex = night ? null : makeSkyTexture();
    if (skyTex) textures.push(skyTex);
    scene.background = skyTex ?? new THREE.Color(p.clear);
    scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);

    // near=2 / far=420 keeps depth precision high so road markings never z-fight
    const camera = new THREE.PerspectiveCamera(38, 1, 2, 420);
    const lookTarget = new THREE.Vector3(0, 9, -90);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // lights: key from upper-left, cool rim from right, soft sky fill
    scene.add(new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemi));
    const key = new THREE.DirectionalLight(p.key, p.keyIntensity);
    key.position.set(-40, 60, 30);
    scene.add(key);
    const rim = new THREE.DirectionalLight(p.rim, p.rimIntensity);
    rim.position.set(40, 25, -30);
    scene.add(rim);

    // ---------- ground / road ----------
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(700, 700),
      new THREE.MeshStandardMaterial({ color: p.ground, roughness: night ? 0.9 : 0.95, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, -120);
    scene.add(ground);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 340),
      new THREE.MeshStandardMaterial({
        color: p.road,
        roughness: p.roadRough,
        metalness: p.roadMetal,
        envMap: envTex,
        envMapIntensity: night ? 0.45 : 0.35,
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -110);
    scene.add(road);

    const walkMat = new THREE.MeshStandardMaterial({ color: p.walk, roughness: night ? 0.8 : 0.9, metalness: night ? 0.1 : 0.02 });
    for (const s of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 340), walkMat);
      walk.position.set(s * 9.3, 0.15, -110);
      scene.add(walk);
    }

    const lineMat = new THREE.MeshBasicMaterial({ color: p.line });
    for (const x of [-7.6, -0.14, 0.14, 7.6]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 340), lineMat);
      l.position.set(x, 0.03, -110);
      scene.add(l);
    }
    // dashed lane dividers (instanced)
    {
      const dashGeo = new THREE.BoxGeometry(0.14, 0.02, 3.2);
      const positions: [number, number][] = [];
      for (const x of [-3.6, 3.6]) for (let z = 34; z > -280; z -= 9) positions.push([x, z]);
      const dashes = new THREE.InstancedMesh(dashGeo, lineMat, positions.length);
      const m = new THREE.Object3D();
      positions.forEach(([x, z], i) => {
        m.position.set(x, 0.03, z);
        m.updateMatrix();
        dashes.setMatrixAt(i, m.matrix);
      });
      scene.add(dashes);
    }

    // ---------- buildings (merged) ----------
    const winBases = [
      makeWindowTexture(rand, 0.34, night),
      makeWindowTexture(rand, 0.46, night),
      makeWindowTexture(rand, 0.24, night),
    ];
    textures.push(...winBases);
    const buckets: THREE.BufferGeometry[][] = [[], [], []];
    const edgePos: number[] = [];
    const antennas: [number, number, number][] = [];
    const beacons: number[] = [];

    const addBlock = (w: number, h: number, d: number, x: number, y0: number, z: number) => {
      const variant = Math.floor(rand() * 3);
      const geo = new THREE.BoxGeometry(w, h, d);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      const col = new Float32Array(uv.count * 3);
      const ox = rand();
      const oy = rand();
      // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 vertices each)
      for (let f = 0; f < 6; f++) {
        const isTop = f === 2 || f === 3;
        const span = f < 2 ? d : w;
        const shade = isTop ? 0.55 : 1;
        for (let v = 0; v < 4; v++) {
          const i = f * 4 + v;
          if (isTop) uv.setXY(i, 0.001, 0.001); // black texel → no windows on roofs
          else uv.setXY(i, (uv.getX(i) * span) / 5.6 + ox, (uv.getY(i) * h) / 20.8 + oy);
          col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade;
        }
      }
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      geo.translate(x, y0 + h / 2, z);
      buckets[variant].push(geo);

      const eg = new THREE.EdgesGeometry(geo);
      const arr = eg.attributes.position.array as Float32Array;
      for (let i = 0; i < arr.length; i++) edgePos.push(arr[i]);
      eg.dispose();
    };

    const layers = mobile ? CFG.layers.slice(0, 2) : CFG.layers;
    for (const side of [-1, 1]) {
      for (const L of layers) {
        let z = CFG.zStart + R(0, 10);
        while (z > CFG.zEnd) {
          if (rand() < L.plaza) {
            z -= R(CFG.plazaMin, CFG.plazaMax); // breathing room
            continue;
          }
          const w = R(L.wMin, L.wMax);
          const d = R(L.dMin, L.dMax);
          const h = R(L.hMin, L.hMax);
          const cx = side * (L.x0 + w / 2);
          const cz = z - d / 2;
          addBlock(w, h, d, cx, 0, cz);
          if (h > 40) {
            const h2 = h * 0.28;
            addBlock(w * 0.62, h2, d * 0.62, cx, h, cz);
            if (h > 70) {
              antennas.push([cx, h + h2 + 6, cz]);
              beacons.push(cx, h + h2 + 12, cz);
            }
          }
          z -= d + R(CFG.towerGapMin, CFG.towerGapMax);
        }
      }
    }

    buckets.forEach((list, v) => {
      if (!list.length) return;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) return;
      const mat = new THREE.MeshStandardMaterial({
        color: p.baseColors[v],
        vertexColors: true,
        roughness: night ? 0.6 : 0.72,
        metalness: night ? 0.1 : 0.16,
        ...(night
          ? { emissive: 0xffffff, emissiveMap: winBases[v], emissiveIntensity: 0.85 }
          : { map: winBases[v] }),
      });
      scene.add(new THREE.Mesh(merged, mat));
    });

    {
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3));
      scene.add(
        new THREE.LineSegments(
          eGeo,
          new THREE.LineBasicMaterial({ color: p.edge, transparent: true, opacity: p.edgeOpacity })
        )
      );
    }

    if (antennas.length) {
      const ants = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.12, 0.12, 12, 6),
        new THREE.MeshBasicMaterial({ color: p.antenna }),
        antennas.length
      );
      const m = new THREE.Object3D();
      antennas.forEach(([x, y, z], i) => {
        m.position.set(x, y, z);
        m.updateMatrix();
        ants.setMatrixAt(i, m.matrix);
      });
      scene.add(ants);
    }

    // beacons (blinking red tips)
    const beaconGeo = new THREE.BufferGeometry();
    beaconGeo.setAttribute("position", new THREE.Float32BufferAttribute(beacons, 3));
    const beaconMat = new THREE.PointsMaterial({
      size: 4,
      map: glowTex,
      color: 0xff3030,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    if (night) scene.add(new THREE.Points(beaconGeo, beaconMat));

    // ---------- street lamps ----------
    {
      const lampPos: number[] = [];
      const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 7.5, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: p.lampPole, roughness: 0.6 });
      const spots: [number, number][] = [];
      for (const s of [-1, 1]) for (let z = 30; z > -270; z -= 18) spots.push([s, z]);
      const poles = new THREE.InstancedMesh(poleGeo, poleMat, spots.length);
      const m = new THREE.Object3D();
      spots.forEach(([s, z], i) => {
        m.position.set(s * 10.2, 3.75, z);
        m.updateMatrix();
        poles.setMatrixAt(i, m.matrix);
        lampPos.push(s * 9.2, 7.6, z);
      });
      scene.add(poles);
      if (night) {
        const lampGeo = new THREE.BufferGeometry();
        lampGeo.setAttribute("position", new THREE.Float32BufferAttribute(lampPos, 3));
        scene.add(
          new THREE.Points(
            lampGeo,
            new THREE.PointsMaterial({
              size: 5,
              map: glowTex,
              color: 0xfff0d8,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            })
          )
        );
      }
    }

    // ---------- sky: horizon haze + stars / morning sun ----------
    {
      const haze = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: p.haze,
          transparent: true,
          opacity: p.hazeOpacity,
          depthWrite: false,
          blending: night ? THREE.AdditiveBlending : THREE.NormalBlending,
          fog: false,
        })
      );
      haze.position.set(0, 16, -285);
      haze.scale.set(night ? 320 : 380, night ? 110 : 130, 1);
      scene.add(haze);

      if (night) {
        const sp: number[] = [];
        for (let i = 0; i < 200; i++) sp.push(R(-320, 320), R(25, 130), -330);
        const sg = new THREE.BufferGeometry();
        sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
        scene.add(
          new THREE.Points(
            sg,
            new THREE.PointsMaterial({
              size: 1.4,
              sizeAttenuation: false,
              color: 0xffffff,
              transparent: true,
              opacity: 0.55,
              fog: false,
            })
          )
        );
      } else {
        const sun = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xfff4d8,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
            fog: false,
          })
        );
        sun.position.set(-86, 74, -300);
        sun.scale.set(70, 70, 1);
        scene.add(sun);

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xffd49b,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
            fog: false,
          })
        );
        halo.position.copy(sun.position);
        halo.scale.set(230, 230, 1);
        scene.add(halo);

        for (let i = 0; i < 6; i++) {
          const cloud = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: 0xffffff,
              transparent: true,
              opacity: 0.34,
              depthWrite: false,
              fog: false,
            })
          );
          cloud.position.set(R(-300, 300), R(68, 118), -325);
          cloud.scale.set(R(130, 210), R(22, 40), 1);
          scene.add(cloud);
        }
      }
    }

    // ---------- vehicles ----------
    const paintCache = new Map<number, THREE.MeshStandardMaterial>();
    const paint = (color: number) => {
      let m = paintCache.get(color);
      if (!m) {
        m = new THREE.MeshStandardMaterial({
          color,
          metalness: 0.85,
          roughness: 0.28,
          envMap: envTex,
          envMapIntensity: 1.3,
        });
        paintCache.set(color, m);
      }
      return m;
    };
    const glass = new THREE.MeshStandardMaterial({
      color: p.glass,
      metalness: p.glassMetal,
      roughness: p.glassRough,
      envMap: envTex,
      envMapIntensity: night ? 1 : 0.8,
    });
    const busGlass = new THREE.MeshStandardMaterial({
      color: p.busGlass,
      emissive: p.busGlassEmissive,
      emissiveIntensity: p.busGlassIntensity,
      roughness: night ? 0.3 : 0.2,
    });
    const tire = new THREE.MeshStandardMaterial({ color: p.tire, roughness: 0.9 });
    const headMat = new THREE.MeshBasicMaterial({ color: p.head });
    const tailMat = new THREE.MeshBasicMaterial({ color: p.tail });
    const headGlow = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xdfe9ff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tailGlow = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff2020,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xcfdcff,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tailPoolMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff2020,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // shared geometry caches
    const boxCache = new Map<string, THREE.BoxGeometry>();
    const boxGeo = (w: number, h: number, d: number) => {
      const k = `${w}|${h}|${d}`;
      let g = boxCache.get(k);
      if (!g) {
        g = new THREE.BoxGeometry(w, h, d);
        boxCache.set(k, g);
      }
      return g;
    };
    const wheelCache = new Map<string, THREE.CylinderGeometry>();
    const bx = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(boxGeo(w, h, d), mat);
      m.position.set(x, y, z);
      return m;
    };
    const wheel = (g: THREE.Group, x: number, y: number, z: number, r = 0.38, wd = 0.32) => {
      const k = `${r}|${wd}`;
      let geo = wheelCache.get(k);
      if (!geo) {
        geo = new THREE.CylinderGeometry(r, r, wd, 14);
        geo.rotateZ(Math.PI / 2);
        wheelCache.set(k, geo);
      }
      const m = new THREE.Mesh(geo, tire);
      m.position.set(x, y, z);
      g.add(m);
    };
    const beamGeo = new THREE.PlaneGeometry(3.2, 14);
    const poolGeo = new THREE.PlaneGeometry(3, 5);

    function makeCar(kind: Kind, color: number) {
      const g = new THREE.Group();
      const body = paint(color);
      let front = -2.2;
      let back = 2.2;
      let ly = 0.6;
      let half = 0.65;

      if (kind === "super") {
        g.add(bx(1.95, 0.38, 4.4, body, 0, 0.48, 0));
        g.add(bx(1.7, 0.16, 1.2, body, 0, 0.34, -2.3));
        g.add(bx(1.35, 0.36, 1.7, glass, 0, 0.84, 0.15));
        g.add(bx(1.2, 0.05, 1.2, body, 0, 1.03, 0.2));
        g.add(bx(1.9, 0.05, 0.55, body, 0, 1.0, 2.0));
        g.add(bx(0.06, 0.3, 0.1, body, -0.6, 0.85, 2.0));
        g.add(bx(0.06, 0.3, 0.1, body, 0.6, 0.85, 2.0));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(g, sx * 0.97, 0.38, sz * 1.45);
        front = -2.45;
        back = 2.2;
        ly = 0.5;
        half = 0.65;
      } else if (kind === "sedan") {
        g.add(bx(1.85, 0.55, 4.5, body, 0, 0.62, 0));
        g.add(bx(1.5, 0.45, 2.3, glass, 0, 1.12, 0.25));
        g.add(bx(1.4, 0.04, 1.9, body, 0, 1.36, 0.25));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(g, sx * 0.92, 0.36, sz * 1.45);
        front = -2.25;
        back = 2.25;
        ly = 0.7;
      } else if (kind === "bus") {
        g.add(bx(2.5, 2.7, 10.5, body, 0, 1.75, 0));
        g.add(bx(2.54, 0.75, 9.6, busGlass, 0, 2.2, 0));
        for (const sx of [-1, 1]) for (const z of [-3.4, 3.2]) wheel(g, sx * 1.2, 0.5, z, 0.5, 0.35);
        front = -5.25;
        back = 5.25;
        ly = 0.95;
        half = 0.95;
      } else {
        g.add(bx(2.5, 2.9, 6.8, body, 0, 2.0, 1.6));
        g.add(bx(2.3, 2.1, 2.0, body, 0, 1.5, -3.2));
        g.add(bx(2.31, 0.7, 0.05, glass, 0, 1.85, -4.21));
        for (const sx of [-1, 1]) for (const z of [-3.2, 1.4, 3.4]) wheel(g, sx * 1.15, 0.5, z, 0.5, 0.35);
        front = -4.2;
        back = 5.0;
        ly = 0.9;
        half = 0.85;
      }

      for (const sx of [-1, 1]) {
        g.add(bx(0.45, 0.1, 0.05, headMat, sx * half, ly, front));
        g.add(bx(0.5, 0.08, 0.05, tailMat, sx * half, ly + 0.02, back));
        if (night) {
          const hs = new THREE.Sprite(headGlow);
          hs.position.set(sx * half, ly, front - 0.2);
          hs.scale.set(2.6, 2.6, 1);
          g.add(hs);
          const ts = new THREE.Sprite(tailGlow);
          ts.position.set(sx * half, ly + 0.02, back + 0.2);
          ts.scale.set(2.2, 2.2, 1);
          g.add(ts);
        }
      }
      if (night) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.rotation.x = -Math.PI / 2;
        beam.position.set(0, 0.06, front - 7.5);
        g.add(beam);
        const pool = new THREE.Mesh(poolGeo, tailPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(0, 0.06, back + 2.6);
        g.add(pool);
      }
      return g;
    }

    const Z_MIN = -235;
    const Z_MAX = 32;
    const LOOP = Z_MAX - Z_MIN;
    const cars: { g: THREE.Group; dir: 1 | -1; speed: number }[] = [];
    for (const lane of CFG.lanes) {
      const n = lane.kinds.length;
      lane.kinds.forEach((kind, i) => {
        const pal = kind === "super" ? p.superPalette : p.carPalette;
        const g = makeCar(kind, pal[Math.floor(rand() * pal.length)]);
        g.position.set(lane.x, 0, Z_MAX - (i + R(-0.12, 0.12)) * (LOOP / n));
        if (lane.dir === 1) g.rotation.y = Math.PI; // face +z (toward camera)
        scene.add(g);
        // constant speed per lane → vehicles keep their spacing and never clip
        cars.push({ g, dir: lane.dir, speed: lane.speed });
      });
    }

    // ---------- interaction / sizing ----------
    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    host.addEventListener("pointermove", onMove);

    const renderOnce = (t: number) => {
      pointer.sx += (pointer.x - pointer.sx) * 0.04;
      pointer.sy += (pointer.y - pointer.sy) * 0.04;
      camera.position.set(
        Math.sin(t * CFG.cameraDrift) * 1.4 + pointer.sx * 2.4,
        6.2 - pointer.sy * 0.6,
        38
      );
      camera.lookAt(lookTarget);
      if (night) beaconMat.opacity = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6));
      renderer.render(scene, camera);
    };

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      const a = w / h;
      camera.aspect = a;
      camera.fov = a < 1.4 ? 58 : a < 2.4 ? 46 : 38;
      camera.updateProjectionMatrix();
      if (reduced) renderOnce(0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // ---------- loop ----------
    let raf = 0;
    let visible = true;
    let last = performance.now();
    let elapsed = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;
      for (const c of cars) {
        c.g.position.z += c.dir * c.speed * dt;
        if (c.dir === -1 && c.g.position.z < Z_MIN) c.g.position.z += LOOP;
        if (c.dir === 1 && c.g.position.z > Z_MAX) c.g.position.z -= LOOP;
      }
      renderOnce(elapsed);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) last = performance.now(); // swallow the time spent off-screen
      },
      { threshold: 0 }
    );
    io.observe(host);
    if (!reduced) tick();
    else renderOnce(0);

    // ---------- cleanup ----------
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      host.removeEventListener("pointermove", onMove);
      const mats = new Set<THREE.Material>();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x) => mats.add(x));
        else if (mm) mats.add(mm);
      });
      boxCache.forEach((g) => g.dispose());
      wheelCache.forEach((g) => g.dispose());
      beamGeo.dispose();
      poolGeo.dispose();
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [theme]);

  const night = theme === "dark";

  return (
    <div
      ref={wrap}
      aria-hidden="true"
      className={className}
      data-mode={theme}
      style={{ position: "relative", width: "100%", height, overflow: "hidden", background: night ? "#000" : "#e4edf3" }}
    >
      {/* top fade into footer content + soft side vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 1,
          pointerEvents: "none",
          background: night
            ? "linear-gradient(to bottom, #000 0%, rgba(0,0,0,0) 32%), radial-gradient(120% 95% at 50% 62%, rgba(0,0,0,0) 55%, #000 100%)"
            : "linear-gradient(to bottom, #f4f5f3 0%, rgba(244,245,243,0) 30%), radial-gradient(120% 95% at 50% 62%, rgba(0,0,0,0) 58%, rgba(170,188,202,0.55) 100%)",
        }}
      />
    </div>
  );
}
