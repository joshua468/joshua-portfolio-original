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
import { personal } from "@/lib/data";

type Props = { className?: string; height?: string };
type Kind = "super" | "sedan" | "bus" | "truck" | "danfo" | "brt" | "keke" | "okada" | "taxi";
type Theme = "dark" | "light";
type Phase = "idle" | "playing" | "over";
type ControlKey = "left" | "right" | "nitro";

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

const TILE_LEN = 320;
const GAME = {
  lives: 5,
  cruiseSpeed: 18,
  maxSpeed: 28,
  nitroSpeed: 40,
  minSpeed: 8,
  steerSpeed: 16,
  steerInputRate: 12,
  steerResponse: 12,
  laneBound: 5.8,
  turnDuration: 0.9,
  trafficScale: 0.35,
  activePerLane: 2,
  spawnGap: 55,
  hitCooldown: 2.4,
};

type GateDef = { name: string; address: string; district: string; accent: string; color: number };
type SideRoad = { z: number; left: string | null; right: string | null; signal?: boolean };
type Architecture = "glass" | "corporate" | "market" | "commercial" | "leafy";
type Landmark = "lekkibridge" | "eko" | "stadium" | "thirdmainland" | "arch";
type DistrictDef = {
  id: string;
  name: string;
  district: string;
  accent: string;
  color: number;
  seed: number;
  architecture: Architecture;
  landmark: Landmark;
  windowStyle: "glass" | "warm" | "cool" | "market";
  baseColors: number[];
  gateDefs: GateDef[];
  sideRoads: SideRoad[];
  trafficKinds: Kind[][];
  billboards: [string, string, string, string][];
  busStops: string[];
};
const GATE_STEP = TILE_LEN / 3;

const DISTRICTS: DistrictDef[] = [
  {
    id: "lekki",
    name: "ADMIRALTY WAY",
    district: "LEKKI PHASE 1",
    accent: "#ffd36a",
    color: 0xffd36a,
    seed: 20261127,
    architecture: "glass",
    landmark: "lekkibridge",
    windowStyle: "cool",
    baseColors: [0x16212e, 0x1d2d3f, 0x101a26],
    gateDefs: [
      { name: "ADMIRALTY WAY", address: personal.street, district: "LEKKI PHASE 1", accent: "#ffd36a", color: 0xffd36a },
      { name: "ADEOLA ODEKU STREET", address: "Victoria Island, Lagos", district: "VI DISTRICT", accent: "#78d8ff", color: 0x78d8ff },
      { name: "BOURDILLON ROAD", address: "Ikoyi, Lagos", district: "IKOYI", accent: "#7ce6d0", color: 0x7ce6d0 },
    ],
    sideRoads: [
      { z: 20, left: "TO IKOYI / TBS", right: "TO VICTORIA ISLAND / MARINA" },
      { z: -40, left: null, right: "TO LEKKI / AJAH" },
      { z: 20 - GATE_STEP, left: "TO IKOYI / LINK BRIDGE", right: "TO LEKKI PHASE 2 / AJAH", signal: true },
      { z: 20 - GATE_STEP * 2, left: "TO BOURDILLON / IKOYI", right: "TO CHEVRON / AJAH" },
    ],
    trafficKinds: [
      ["danfo", "brt", "bus", "danfo", "truck", "taxi"],
      ["super", "sedan", "taxi", "super", "sedan", "super"],
      ["super", "taxi", "sedan", "super", "super", "sedan"],
      ["danfo", "taxi", "brt", "sedan", "danfo", "bus"],
    ],
    billboards: [
      ["EKO ATLANTIC", "LAGOS WATERFRONT · COMING ALIVE", "#102b46", "#78d8ff"],
      ["LEKKI LINK", "IKOYI ↔ LEKKI PHASE 1", "#142c22", "#9ef0a0"],
      ["ADMIRALTY", "THE NEW LAGOS ADDRESS", "#2c2110", "#ffd36a"],
    ],
    busStops: ["LEKKI PHASE 1", "ADMIRALTY", "IKOYI LINK"],
  },
  {
    id: "vi",
    name: "ADEOLA ODEKU STREET",
    district: "VICTORIA ISLAND",
    accent: "#78d8ff",
    color: 0x78d8ff,
    seed: 8831021,
    architecture: "corporate",
    landmark: "eko",
    windowStyle: "cool",
    baseColors: [0x141b26, 0x1c2532, 0x0f151e],
    gateDefs: [
      { name: "ADEOLA ODEKU STREET", address: "Victoria Island, Lagos", district: "VICTORIA ISLAND", accent: "#78d8ff", color: 0x78d8ff },
      { name: "AHMADU BELLO WAY", address: "Marina, Lagos", district: "MARINA", accent: "#ffd36a", color: 0xffd36a },
      { name: "OLIPHANT ROAD", address: "Victoria Island, Lagos", district: "VI DISTRICT", accent: "#78d8ff", color: 0x78d8ff },
    ],
    sideRoads: [
      { z: 20, left: "TO IKOYI / BOURDILLON", right: "TO EKO ATLANTIC / MARINA" },
      { z: -40, left: null, right: "TO CMS / MARINA" },
      { z: 20 - GATE_STEP, left: "TO IKOYI / LINK BRIDGE", right: "TO EKO ATLANTIC / LAGOON FRONT", signal: true },
      { z: 20 - GATE_STEP * 2, left: "TO TBS / MAINLAND", right: "TO BAR BEACH / MARINA" },
    ],
    trafficKinds: [
      ["brt", "danfo", "bus", "brt", "truck", "danfo"],
      ["super", "sedan", "super", "taxi", "super", "sedan"],
      ["sedan", "super", "taxi", "super", "sedan", "super"],
      ["brt", "danfo", "taxi", "bus", "danfo", "sedan"],
    ],
    billboards: [
      ["VICTORIA ISLAND", "LAGOS COMMERCIAL CAPITAL", "#0d243b", "#78d8ff"],
      ["EKO ATLANTIC", "CITY BY THE SEA", "#13233a", "#ffd36a"],
      ["MARINA", "TO CMS / LAGOS ISLAND", "#1b1b2b", "#ffaa5c"],
    ],
    busStops: ["VI / ADEOLA ODEKU", "MARINA", "EKO ATLANTIC"],
  },
  {
    id: "surulere",
    name: "BODE THOMAS STREET",
    district: "SURULERE",
    accent: "#9ef0a0",
    color: 0x9ef0a0,
    seed: 4412093,
    architecture: "market",
    landmark: "stadium",
    windowStyle: "warm",
    baseColors: [0x3a2b22, 0x4a3628, 0x2e241d],
    gateDefs: [
      { name: "BODE THOMAS STREET", address: "Surulere, Lagos", district: "SURULERE", accent: "#9ef0a0", color: 0x9ef0a0 },
      { name: "NATIONAL STADIUM ROAD", address: "Surulere, Lagos", district: "SURULERE", accent: "#ffd36a", color: 0xffd36a },
      { name: "AGUDA / YABA", address: "Mainland, Lagos", district: "MAINLAND", accent: "#ffaa5c", color: 0xffaa5c },
    ],
    sideRoads: [
      { z: 20, left: "TO YABA / MAINLAND", right: "TO IKORODU / IKEJA" },
      { z: -40, left: "TO NATIONAL STADIUM", right: null },
      { z: 20 - GATE_STEP, left: "TO AGUDA / YABA", right: "TO IKEJA / OJOTA", signal: true },
      { z: 20 - GATE_STEP * 2, left: "TO COSTAIN / ORILE", right: "TO OJOTA / MARYLAND" },
    ],
    trafficKinds: [
      ["danfo", "danfo", "bus", "truck", "danfo", "brt"],
      ["taxi", "sedan", "okada", "taxi", "sedan", "danfo"],
      ["sedan", "okada", "taxi", "sedan", "super", "taxi"],
      ["keke", "danfo", "okada", "keke", "taxi", "danfo"],
    ],
    billboards: [
      ["NATIONAL STADIUM", "SURULERE · HOME OF LAGOS FOOTBALL", "#12361f", "#9ef0a0"],
      ["SURULERE", "BODE THOMAS · SHANTI · AGUDA", "#3b1d16", "#ffaa5c"],
      ["LAGOS STATE", "THIRD MAINLAND BRIDGE AHEAD", "#11283c", "#78d8ff"],
    ],
    busStops: ["SURULERE / BODE THOMAS", "NATIONAL STADIUM", "AGUDA"],
  },
  {
    id: "mainland",
    name: "HERBERT MACAULAY WAY",
    district: "YABA / BALOGUN",
    accent: "#ffaa5c",
    color: 0xffaa5c,
    seed: 9127457,
    architecture: "commercial",
    landmark: "thirdmainland",
    windowStyle: "market",
    baseColors: [0x35282b, 0x433033, 0x272124],
    gateDefs: [
      { name: "HERBERT MACAULAY WAY", address: "Yaba, Lagos", district: "MAINLAND", accent: "#ffaa5c", color: 0xffaa5c },
      { name: "BALOGUN MARKET ROAD", address: "Lagos Island", district: "LAGOS ISLAND", accent: "#ffd36a", color: 0xffd36a },
      { name: "TAFAWA BALEWA SQUARE", address: "CMS, Lagos", district: "CMS", accent: "#9ef0a0", color: 0x9ef0a0 },
    ],
    sideRoads: [
      { z: 20, left: "TO IKEJA / OJOTA", right: "TO CMS / LAGOS ISLAND" },
      { z: -40, left: "TO YABA TECH / SABO", right: null },
      { z: 20 - GATE_STEP, left: "TO IKEJA / MARYLAND", right: "TO THIRD MAINLAND BRIDGE", signal: true },
      { z: 20 - GATE_STEP * 2, left: "TO MUSHIN / IKEJA", right: "TO MARINA / VI" },
    ],
    trafficKinds: [
      ["danfo", "truck", "danfo", "bus", "danfo", "brt"],
      ["taxi", "danfo", "sedan", "taxi", "okada", "sedan"],
      ["sedan", "taxi", "super", "okada", "sedan", "taxi"],
      ["keke", "okada", "danfo", "keke", "danfo", "okada"],
    ],
    billboards: [
      ["BALOGUN MARKET", "THE HEART OF LAGOS TRADE", "#3c1f14", "#ffd36a"],
      ["YABA", "HERBERT MACAULAY WAY · TECH HUB", "#14302c", "#7ce6d0"],
      ["THIRD MAINLAND", "MAINLAND ↔ ISLAND", "#10273d", "#78d8ff"],
    ],
    busStops: ["YABA / SABO", "BALOGUN MARKET", "CMS / TBS"],
  },
  {
    id: "ikoyi",
    name: "BOURDILLON ROAD",
    district: "IKOYI",
    accent: "#7ce6d0",
    color: 0x7ce6d0,
    seed: 6653189,
    architecture: "leafy",
    landmark: "arch",
    windowStyle: "warm",
    baseColors: [0x28332d, 0x333c34, 0x202823],
    gateDefs: [
      { name: "BOURDILLON ROAD", address: "Ikoyi, Lagos", district: "IKOYI", accent: "#7ce6d0", color: 0x7ce6d0 },
      { name: "GLOVER ROAD", address: "Old Ikoyi, Lagos", district: "OLD IKOYI", accent: "#ffd36a", color: 0xffd36a },
      { name: "IKOYI LINK ROAD", address: "Lekki, Lagos", district: "LEKKI PHASE 1", accent: "#78d8ff", color: 0x78d8ff },
    ],
    sideRoads: [
      { z: 20, left: "TO TBS / MAINLAND", right: "TO LEKKI / LINK BRIDGE" },
      { z: -40, left: "TO OLD IKOYI / MARINA", right: null },
      { z: 20 - GATE_STEP, left: "TO TBS / MARINA", right: "TO LEKKI PHASE 1", signal: true },
      { z: 20 - GATE_STEP * 2, left: "TO OBALENDE / IKOYI", right: "TO LEKKI / AJAH" },
    ],
    trafficKinds: [
      ["sedan", "taxi", "sedan", "brt", "sedan", "danfo"],
      ["super", "sedan", "taxi", "super", "sedan", "super"],
      ["sedan", "super", "taxi", "sedan", "super", "taxi"],
      ["taxi", "sedan", "danfo", "taxi", "brt", "sedan"],
    ],
    billboards: [
      ["IKOYI", "DIPLOMATIC ENCLAVE · LAGOS", "#13312b", "#7ce6d0"],
      ["TAFAWA BALEWA SQUARE", "CENTRAL LAGOS LANDMARK", "#2e2412", "#ffd36a"],
      ["LEKKI LINK BRIDGE", "SCENIC LAGOS LAGOON ROUTE", "#122a40", "#78d8ff"],
    ],
    busStops: ["IKOYI / BOURDILLON", "OLD IKOYI", "LEKKI LINK"],
  },
];

const LAGOON_Z = -140;
const LAGOON_HALF = 18;

function getSignalPhase(t: number) {
  const c = t % 16;
  return c < 11.5 ? 2 : c < 13 ? 1 : 0;
}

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

function makeWindowTexture(rand: () => number, density: number, night: boolean, style: "glass" | "warm" | "cool" | "market" = "glass") {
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
        const warm = rand() < (style === "warm" || style === "market" ? 0.62 : 0.22);
        let rr: number;
        let gg: number;
        let bb: number;
        if (night) {
          const baseR = warm ? 255 : style === "cool" ? 160 : 205;
          const baseG = warm ? 214 : style === "cool" ? 214 : 222;
          const baseB = warm ? 150 : style === "market" ? 170 : 240;
          rr = Math.round(baseR * b);
          gg = Math.round(baseG * b);
          bb = Math.round(baseB * b);
        } else {
          const shade = 0.72 + rand() * 0.28;
          rr = Math.round((warm ? 168 : style === "market" ? 120 : 86) * shade);
          gg = Math.round((warm ? 136 : 108) * shade);
          bb = Math.round((warm ? 96 : 132) * shade);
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

function makeBillboardTexture(title: string, sub: string, bg: string, accent: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = accent;
  g.fillRect(0, 0, 512, 14);
  g.fillRect(0, 242, 512, 14);
  g.strokeStyle = "rgba(255,255,255,0.28)";
  g.lineWidth = 3;
  g.strokeRect(16, 26, 480, 204);
  g.fillStyle = "#ffffff";
  g.font = "800 54px system-ui, -apple-system, sans-serif";
  g.textBaseline = "middle";
  g.fillText(title, 32, 106, 450);
  g.fillStyle = accent;
  g.font = "600 28px system-ui, -apple-system, sans-serif";
  g.fillText(sub, 34, 176, 450);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeSignTexture(name: string, address: string, accent: string, night: boolean) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 200;
  const g = c.getContext("2d")!;
  g.fillStyle = night ? "#0d1218" : "#f4f6f4";
  g.fillRect(0, 0, 1024, 200);
  g.fillStyle = accent;
  g.fillRect(0, 0, 14, 200);
  g.fillRect(0, 186, 1024, 14);
  g.strokeStyle = night ? "rgba(255,255,255,0.16)" : "rgba(20,30,40,0.18)";
  g.lineWidth = 3;
  g.strokeRect(22, 18, 980, 160);
  g.fillStyle = night ? "#f8f5ec" : "#18222c";
  g.font = "700 62px system-ui, -apple-system, sans-serif";
  g.textBaseline = "middle";
  g.fillText(name, 44, 74, 920);
  g.fillStyle = night ? "rgba(235,240,245,0.72)" : "rgba(28,40,52,0.7)";
  g.font = "500 30px system-ui, -apple-system, sans-serif";
  g.fillText(address, 46, 143, 920);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeDirectionTexture(label: string, arrow: string, night: boolean) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = night ? "#103a2d" : "#1d6b52";
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = "rgba(255,255,255,0.85)";
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = "#ffffff";
  g.font = "700 46px system-ui, -apple-system, sans-serif";
  g.textBaseline = "middle";
  g.fillText(arrow, 22, 66);
  g.font = "600 30px system-ui, -apple-system, sans-serif";
  g.fillText(label, 96, 66, 400);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeRouteTexture(label: string, bg: string, accent: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = accent;
  g.fillRect(0, 0, 256, 6);
  g.fillStyle = "#ffffff";
  g.font = "800 32px system-ui, -apple-system, sans-serif";
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillText(label, 128, 36, 240);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRoadArrowTexture(dir: "left" | "right" | "straight" | "turnLeft" | "turnRight", night: boolean) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = night ? "rgba(240,245,250,0.78)" : "rgba(255,255,255,0.9)";
  g.strokeStyle = g.fillStyle;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = 14;
  if (dir === "straight") {
    g.beginPath();
    g.moveTo(64, 112);
    g.lineTo(64, 34);
    g.stroke();
    g.beginPath();
    g.moveTo(38, 52);
    g.lineTo(64, 22);
    g.lineTo(90, 52);
    g.closePath();
    g.fill();
  } else {
    const toLeft = dir === "left" || dir === "turnLeft";
    const bend = dir === "turnLeft" || dir === "turnRight";
    g.beginPath();
    g.moveTo(64, 112);
    g.lineTo(64, bend ? 72 : 64);
    if (bend) g.quadraticCurveTo(64, 42, toLeft ? 42 : 86, 42);
    g.lineTo(toLeft ? 28 : 100, 42);
    g.stroke();
    const tx = toLeft ? 22 : 106;
    g.beginPath();
    g.moveTo(tx, 42);
    g.lineTo(tx + (toLeft ? 26 : -26), 24);
    g.lineTo(tx + (toLeft ? 26 : -26), 60);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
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
  const [phase, setPhase] = useState<Phase>("idle");
  const [hud, setHud] = useState({ score: 0, coins: 0, dist: 0, speed: 0, lives: GAME.lives, nitro: 100, combo: 1 });
  const [best, setBest] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [collision, setCollision] = useState(false);
  const [streetBanner, setStreetBanner] = useState<string | null>(null);
  const [streetPrompt, setStreetPrompt] = useState<-1 | 0 | 1 | 2>(0);
  const phaseRef = useRef<Phase>("idle");
  const pausedRef = useRef(false);
  const mutedRef = useRef(false);
  const actions = useRef<{ start: () => void; exit: () => void; togglePause: () => void; toggleMute: () => void } | null>(null);
  const hitRef = useRef<HTMLDivElement>(null);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try { const v = localStorage.getItem("cityfooter:best"); if (v) setBest(+v || 0); } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, []);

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
    const driveRoot = new THREE.Group();
    scene.add(driveRoot);

    const envBoxes = new Map<string, THREE.BoxGeometry>();
    const envBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const key = `${w}|${h}|${d}`;
      let geo = envBoxes.get(key);
      if (!geo) { geo = new THREE.BoxGeometry(w, h, d); envBoxes.set(key, geo); }
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      return m;
    };
    const envDummy = new THREE.Object3D();
    const glowSprite = (color: number, x: number, y: number, z: number, size: number) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.position.set(x, y, z);
      sp.scale.set(size, size, 1);
      return sp;
    };
    const signalLights = {
      red: new THREE.MeshBasicMaterial({ color: 0x3a1414 }),
      amber: new THREE.MeshBasicMaterial({ color: 0x3a2a10 }),
      green: new THREE.MeshBasicMaterial({ color: 0x12331c }),
    };
    const signalGlows: { red: THREE.Sprite[]; amber: THREE.Sprite[]; green: THREE.Sprite[] } = { red: [], amber: [], green: [] };
    const beaconMat = new THREE.PointsMaterial({
      size: 4,
      map: glowTex,
      color: 0xff3030,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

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
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshStandardMaterial({ color: p.ground, roughness: night ? 0.9 : 0.95, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, -120);
    driveRoot.add(ground);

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
    driveRoot.add(road);

    const walkMat = new THREE.MeshStandardMaterial({ color: p.walk, roughness: night ? 0.8 : 0.9, metalness: night ? 0.1 : 0.02 });
    for (const s of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 340), walkMat);
      walk.position.set(s * 9.3, 0.15, -110);
      driveRoot.add(walk);
    }

    const lineMat = new THREE.MeshBasicMaterial({ color: p.line });
    for (const x of [-7.6, -0.14, 0.14, 7.6]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 340), lineMat);
      l.position.set(x, 0.03, -110);
      driveRoot.add(l);
    }
    // dashed lane dividers (instanced) - scrollable for game mode
    const dashGeo = new THREE.BoxGeometry(0.14, 0.02, 3.2);
    const dashPositions: [number, number][] = [];
    for (const x of [-3.6, 3.6]) for (let z = 34; z > -280; z -= 9) dashPositions.push([x, z]);
    const dashes = new THREE.InstancedMesh(dashGeo, lineMat, dashPositions.length);
    const dashDummy = new THREE.Object3D();
    dashPositions.forEach(([x, z], i) => {
      dashDummy.position.set(x, 0.03, z);
      dashDummy.updateMatrix();
      dashes.setMatrixAt(i, dashDummy.matrix);
    });
    dashes.instanceMatrix.needsUpdate = true;
    driveRoot.add(dashes);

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
      driveRoot.add(haze);

      if (night) {
        const sp: number[] = [];
        for (let i = 0; i < 200; i++) sp.push(R(-320, 320), R(25, 130), -330);
        const sg = new THREE.BufferGeometry();
        sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
        driveRoot.add(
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
        driveRoot.add(sun);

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
        driveRoot.add(halo);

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
          driveRoot.add(cloud);
        }
      }
    }

    // ---------- reusable avenue tile builder ----------
    const concreteMat = new THREE.MeshStandardMaterial({ color: night ? 0x2b333d : 0xe6e8e3, roughness: 0.72, metalness: 0.08 });
    const parapetMat = new THREE.MeshStandardMaterial({ color: night ? 0x363f4a : 0xd0d6d2, roughness: 0.75 });
    const grassMat = new THREE.MeshStandardMaterial({ color: night ? 0x1a4528 : 0x569e48, roughness: 0.95 });
    const bushMat = new THREE.MeshStandardMaterial({ color: night ? 0x143a20 : 0x3d8035, roughness: 0.92 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: night ? 0x2c241c : 0x6b523a, roughness: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: night ? 0x11151a : 0x242b32, roughness: 0.6 });
    const zebraMat = new THREE.MeshBasicMaterial({ color: night ? 0xb9c3ce : 0xffffff });
    const yellowMat = new THREE.MeshBasicMaterial({ color: night ? 0xb89030 : 0xf2c12e });
    const sideRoadMat = new THREE.MeshStandardMaterial({ color: p.road, roughness: p.roadRough, metalness: p.roadMetal, envMap: envTex, envMapIntensity: 0.3 });

    const buildAvenue = (d: DistrictDef) => {
      const arand = mulberry32(d.seed);
      const AR = (a: number, b: number) => a + (b - a) * arand();
      const avenue = new THREE.Group();
      const winBases = [
        makeWindowTexture(arand, d.architecture === "market" ? 0.42 : 0.34, night, d.windowStyle),
        makeWindowTexture(arand, d.architecture === "glass" ? 0.56 : 0.46, night, d.windowStyle),
        makeWindowTexture(arand, d.architecture === "leafy" ? 0.18 : 0.24, night, d.windowStyle),
      ];
      textures.push(...winBases);
      const buckets: THREE.BufferGeometry[][] = [[], [], []];
      const edgePos: number[] = [];
      const antennas: [number, number, number][] = [];
      const beacons: number[] = [];
      const buildingMats: THREE.MeshStandardMaterial[] = [];

      const addBlock = (w: number, h: number, d: number, x: number, y0: number, z: number) => {
        const v = Math.floor(arand() * 3);
        const geo = new THREE.BoxGeometry(w, h, d);
        const uv = geo.attributes.uv as THREE.BufferAttribute;
        const col = new Float32Array(uv.count * 3);
        const ox = arand();
        const oy = arand();
        for (let f = 0; f < 6; f++) {
          const isTop = f === 2 || f === 3;
          const span = f < 2 ? d : w;
          const shade = isTop ? 0.55 : 1;
          for (let k = 0; k < 4; k++) {
            const i = f * 4 + k;
            if (isTop) uv.setXY(i, 0.001, 0.001);
            else uv.setXY(i, (uv.getX(i) * span) / 5.6 + ox, (uv.getY(i) * h) / 20.8 + oy);
            col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade;
          }
        }
        geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
        geo.translate(x, y0 + h / 2, z);
        buckets[v].push(geo);
        const eg = new THREE.EdgesGeometry(geo);
        const arr = eg.attributes.position.array as Float32Array;
        for (let i = 0; i < arr.length; i++) edgePos.push(arr[i]);
        eg.dispose();
      };

      const gateZs = d.gateDefs.map((_, i) => -10 - i * GATE_STEP);
      const blockedIntervals: [number, number][] = [
        ...d.sideRoads.filter((sr) => sr.left || sr.right).map((sr) => [sr.z - 8.5, sr.z + 8.5] as [number, number]),
        [LAGOON_Z - LAGOON_HALF, LAGOON_Z + LAGOON_HALF] as [number, number],
      ].sort((a, b) => b[1] - a[1]);
      const inGap = (z: number) => blockedIntervals.some(([lo, hi]) => z > lo && z < hi);
      const buildingBlocked = (hi: number, lo: number, side: number) =>
        d.sideRoads.some((sr) => (side < 0 ? sr.left : sr.right) && sr.z + 9 > lo && sr.z - 9 < hi) ||
        (LAGOON_Z + LAGOON_HALF + 2 > lo && LAGOON_Z - LAGOON_HALF - 2 < hi) ||
        gateZs.some((gz) => gz + 5 > lo && gz - 5 < hi);

      const layers = mobile ? CFG.layers.slice(0, 2) : CFG.layers;
      for (const side of [-1, 1]) {
        for (const L of layers) {
          let z = CFG.zStart + AR(0, 10);
          while (z > CFG.zEnd) {
            if (arand() < L.plaza) { z -= AR(CFG.plazaMin, CFG.plazaMax); continue; }
            const w = AR(L.wMin, L.wMax);
            const dep = AR(L.dMin, L.dMax);
            if (buildingBlocked(z, z - dep, side)) { z -= 8; continue; }
            const hScale = d.architecture === "leafy" ? 0.42 : d.architecture === "market" ? 0.58 : d.architecture === "commercial" ? 0.78 : d.architecture === "corporate" ? 1.18 : 1;
            const h = AR(L.hMin, L.hMax) * hScale;
            const cx = side * (L.x0 + w / 2);
            const cz = z - dep / 2;
            addBlock(w, h, dep, cx, 0, cz);
            if (h > 40) {
              const h2 = h * 0.28;
              addBlock(w * 0.62, h2, dep * 0.62, cx, h, cz);
              if (h > 70) {
                antennas.push([cx, h + h2 + 6, cz]);
                beacons.push(cx, h + h2 + 12, cz);
              }
            }
            z -= dep + AR(CFG.towerGapMin, CFG.towerGapMax);
          }
        }
      }
      buckets.forEach((list, v) => {
        if (!list.length) return;
        const merged = mergeGeometries(list, false);
        list.forEach((g) => g.dispose());
        if (!merged) return;
        const baseColor = night ? d.baseColors[v] : new THREE.Color(d.baseColors[v]).lerp(new THREE.Color(0xf2eee6), 0.72).getHex();
        const mat = new THREE.MeshStandardMaterial({
          color: baseColor,
          vertexColors: true,
          roughness: night ? 0.6 : 0.72,
          metalness: night ? 0.1 : 0.16,
          ...(night
            ? { emissive: 0xffffff, emissiveMap: winBases[v], emissiveIntensity: 0.85 }
            : { map: winBases[v] }),
        });
        buildingMats.push(mat);
        avenue.add(new THREE.Mesh(merged, mat));
      });
      {
        const eGeo = new THREE.BufferGeometry();
        eGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3));
        avenue.add(new THREE.LineSegments(eGeo, new THREE.LineBasicMaterial({ color: p.edge, transparent: true, opacity: p.edgeOpacity })));
      }
      if (antennas.length) {
        const ants = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.12, 0.12, 12, 6),
          new THREE.MeshBasicMaterial({ color: p.antenna }),
          antennas.length
        );
        const m = new THREE.Object3D();
        antennas.forEach(([x, y, z], i) => { m.position.set(x, y, z); m.updateMatrix(); ants.setMatrixAt(i, m.matrix); });
        avenue.add(ants);
      }
      if (night && beacons.length) avenue.add(new THREE.Points(beaconGeoOf(beacons), beaconMat));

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
        avenue.add(poles);
        if (night) {
          const lampGeo = new THREE.BufferGeometry();
          lampGeo.setAttribute("position", new THREE.Float32BufferAttribute(lampPos, 3));
          avenue.add(new THREE.Points(lampGeo, new THREE.PointsMaterial({
            size: 5, map: glowTex, color: 0xfff0d8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          })));
        }
      }

      const addGrassSpan = (hiZ: number, loZ: number) => {
        const len = hiZ - loZ;
        const cz = (hiZ + loZ) / 2;
        for (const s of [-1, 1]) {
          avenue.add(envBox(1.6, 0.08, len, grassMat, s * 11.5, 0.04, cz));
          avenue.add(envBox(0.16, 0.18, len, concreteMat, s * 10.66, 0.09, cz));
          avenue.add(envBox(0.16, 0.18, len, concreteMat, s * 12.34, 0.09, cz));
        }
      };
      let grassHi = 40;
      for (const [lo, hi] of blockedIntervals) {
        if (hi < grassHi && lo > -280) {
          if (grassHi - hi > 2) addGrassSpan(grassHi, hi);
          grassHi = lo;
        }
      }
      if (grassHi > -280) addGrassSpan(grassHi, -280);
      let yellowHi = 40;
      for (const [lo, hi] of blockedIntervals) {
        if (hi < yellowHi && lo > -280) {
          if (yellowHi - hi > 2) for (const s of [-1, 1]) avenue.add(envBox(0.2, 0.04, yellowHi - hi, yellowMat, s * 7.9, 0.05, (yellowHi + hi) / 2));
          yellowHi = lo;
        }
      }
      if (yellowHi > -280) for (const s of [-1, 1]) avenue.add(envBox(0.2, 0.04, yellowHi + 280, yellowMat, s * 7.9, 0.05, (yellowHi - 280) / 2));

      const sideDashPos: [number, number][] = [];
      const roadArrow = (x: number, z: number, dir: "left" | "right" | "straight" | "turnLeft" | "turnRight") => {
        const tex = makeRoadArrowTexture(dir, night);
        textures.push(tex);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, 0.055, z);
        avenue.add(m);
      };
      for (const sr of d.sideRoads) {
        for (const sx of [-1, 1]) {
          const label = sx < 0 ? sr.left : sr.right;
          if (!label) continue;
          avenue.add(envBox(57, 0.06, 16, sideRoadMat, sx * 36.5, 0.02, sr.z));
          for (const sz of [-1, 1]) {
            avenue.add(envBox(57, 0.3, 2.6, walkMat, sx * 36.5, 0.15, sr.z + sz * 9.3));
            avenue.add(envBox(56, 0.18, 0.25, concreteMat, sx * 36.5, 0.09, sr.z + sz * 7.7));
            for (let x = 14; x <= 56; x += 22) {
              avenue.add(envBox(0.16, 4.5, 0.16, darkMat, sx * x, 2.25, sr.z + sz * 10.6));
              if (night) avenue.add(glowSprite(0xffe0a0, sx * x, 4.7, sr.z + sz * 10.6, 2.6));
            }
          }
          for (let x = 14; x <= 58; x += 10) {
            sideDashPos.push([sx * x, sr.z - 3.6]);
            sideDashPos.push([sx * x, sr.z + 3.6]);
          }
          for (const dz of [-0.14, 0.14]) avenue.add(envBox(50, 0.02, 0.12, lineMat, sx * 33, 0.055, sr.z + dz));
          const tex = makeDirectionTexture(label, sx < 0 ? "<" : ">", night);
          textures.push(tex);
          avenue.add(envBox(0.14, 4.2, 0.14, darkMat, sx * 11.4, 2.1, sr.z + 11));
          const board = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: tex }));
          board.position.set(sx * 11.4, 4.4, sr.z + 11.1);
          avenue.add(board);
        }
        if (sr.left) roadArrow(-4.4, sr.z + 18, "turnLeft");
        if (sr.right) roadArrow(4.4, sr.z + 18, "turnRight");
        roadArrow(sr.signal ? -4.4 : 4.4, sr.z + 27, "straight");
        if (sr.signal) {
          for (let x = -7; x <= 7; x += 2) avenue.add(envBox(1.05, 0.03, 2.6, zebraMat, x, 0.04, sr.z + 11));
          avenue.add(envBox(15.2, 0.03, 0.3, zebraMat, 0, 0.04, sr.z + 4));
          const px = 10.8;
          avenue.add(envBox(0.24, 6.8, 0.24, darkMat, px, 3.4, sr.z + 8));
          avenue.add(envBox(6.8, 0.16, 0.16, darkMat, px - 3.4, 6.7, sr.z + 8));
          avenue.add(envBox(0.85, 2.2, 0.5, darkMat, 4.2, 5.9, sr.z + 8));
          const lamps: [keyof typeof signalLights, number, number][] = [
            ["red", 6.5, 0xff3b30],
            ["amber", 5.9, 0xffb326],
            ["green", 5.3, 0x38e06a],
          ];
          for (const [key, y, col] of lamps) {
            for (const face of [1, -1]) {
              avenue.add(envBox(0.46, 0.46, 0.06, signalLights[key], 4.2, y, sr.z + 8 + face * 0.28));
              if (night) {
                const gl = glowSprite(col, 4.2, y, sr.z + 8 + face * 0.34, 2.2);
                signalGlows[key].push(gl);
                avenue.add(gl);
              }
            }
          }
        } else {
          for (const sx of [-1, 1]) {
            if (sx < 0 ? sr.left : sr.right) avenue.add(envBox(2.6, 0.03, 0.3, zebraMat, sx * 3.5, 0.04, sr.z + 4));
          }
        }
      }
      const sideDashes = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.02, 0.14), zebraMat, sideDashPos.length);
      sideDashPos.forEach(([x, z], i) => {
        envDummy.position.set(x, 0.06, z);
        envDummy.scale.set(1, 1, 1);
        envDummy.updateMatrix();
        sideDashes.setMatrixAt(i, envDummy.matrix);
      });
      sideDashes.instanceMatrix.needsUpdate = true;
      avenue.add(sideDashes);

      const bushPositions: [number, number][] = [];
      const treePositions: [number, number][] = [];
      for (const s of [-1, 1]) {
        for (let z = 24; z > -270; z -= 22) { if (!inGap(z)) bushPositions.push([s * 11.5, z]); }
        for (let z = 14; z > -270; z -= 44) { if (!inGap(z)) treePositions.push([s * 12.2, z]); }
      }
      const bushes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.75, 8, 6), bushMat, bushPositions.length);
      bushPositions.forEach(([x, z], i) => { envDummy.position.set(x, 0.5, z); envDummy.scale.set(1, 0.65, 1.35); envDummy.updateMatrix(); bushes.setMatrixAt(i, envDummy.matrix); });
      bushes.instanceMatrix.needsUpdate = true;
      avenue.add(bushes);
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 2.6, 6), trunkMat, treePositions.length);
      const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 3.4, 7), bushMat, treePositions.length);
      treePositions.forEach(([x, z], i) => {
        envDummy.position.set(x, 1.3, z); envDummy.scale.set(1, 1, 1); envDummy.updateMatrix(); trunks.setMatrixAt(i, envDummy.matrix);
        envDummy.position.set(x, 3.8, z); envDummy.updateMatrix(); crowns.setMatrixAt(i, envDummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      avenue.add(trunks, crowns);

      d.gateDefs.forEach((st, i) => {
        const gate = new THREE.Group();
        const gz = gateZs[i];
        gate.position.z = gz;
        const nearSide = d.sideRoads.find((sr) => Math.abs(sr.z - gz) < 10);
        const accentMat = new THREE.MeshBasicMaterial({ color: st.color });
        for (const s of [-1, 1]) {
          const hasRoad = nearSide && (s < 0 ? nearSide.left : nearSide.right);
          if (hasRoad) {
            gate.add(envBox(0.9, 9.4, 0.9, concreteMat, s * 9.4, 4.7, -9.5));
            gate.add(envBox(1.3, 0.24, 1.3, concreteMat, s * 9.4, 0.12, -9.5));
            gate.add(envBox(0.12, 8.2, 0.12, accentMat, s * 9.4, 4.7, -9.02));
          } else {
            gate.add(envBox(1.1, 9.4, 1.1, concreteMat, s * 9.2, 4.7, 0));
            gate.add(envBox(1.5, 0.24, 1.5, concreteMat, s * 9.2, 0.12, 0));
            gate.add(envBox(0.12, 8.2, 0.12, accentMat, s * 9.2, 4.7, 0.58));
          }
        }
        const beamW = 19.5;
        gate.add(envBox(beamW, 1.75, 1.1, concreteMat, 0, 9.35, 0));
        gate.add(envBox(beamW - 0.6, 0.12, 1.16, accentMat, 0, 8.42, 0));
        const signTex = makeSignTexture(st.name, st.address, st.accent, night);
        textures.push(signTex);
        const signMat = new THREE.MeshBasicMaterial({ map: signTex });
        for (const face of [1, -1]) {
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(17.4, beamW - 2), 1.55), signMat);
          sign.position.set(0, 9.35, face * 0.57);
          if (face < 0) sign.rotation.y = Math.PI;
          gate.add(sign);
        }
        avenue.add(gate);
      });

      {
        const waterMat = new THREE.MeshStandardMaterial({
          color: night ? 0x0a2538 : 0x2b86bd,
          roughness: 0.22,
          metalness: 0.35,
          emissive: night ? 0x04121c : 0x000000,
        });
        for (const s of [-1, 1]) avenue.add(envBox(140, 0.04, LAGOON_HALF * 2, waterMat, s * 82, -0.01, LAGOON_Z));
        const bridge = new THREE.Group();
        bridge.position.z = LAGOON_Z;
        bridge.add(envBox(120, 1.3, 14, concreteMat, 0, 10.2, 0));
        for (const sz of [-1, 1]) {
          bridge.add(envBox(120, 1.0, 0.35, parapetMat, 0, 11.35, sz * 6.8));
          bridge.add(envBox(120, 0.14, 0.48, new THREE.MeshBasicMaterial({ color: 0xffd36a }), 0, 11.93, sz * 6.8));
        }
        for (const px of [-50, -32, -11.5, 11.5, 32, 50]) for (const sz of [-1, 1]) {
          bridge.add(envBox(1.6, 9.6, 1.8, concreteMat, px, 4.8, sz * 4.3));
        }
        for (const lx of [-44, -22, 22, 44]) {
          bridge.add(envBox(0.16, 3.6, 0.16, darkMat, lx, 13.2, 0));
          if (night) bridge.add(glowSprite(0xffe0a0, lx, 15.1, 0, 2.5));
        }
        const bridgeMeta: Record<Landmark, [string, string, string]> = {
          lekkibridge: ["LEKKI-IKOYI LINK BRIDGE", "LAGOS LAGOON | LEKKI PHASE 1 <-> IKOYI", d.accent],
          eko: ["EKO ATLANTIC / MARINA", "VICTORIA ISLAND | LAGOS LAGOON", d.accent],
          stadium: ["LAGOS LAGOON CROSSING", "SURULERE <-> VICTORIA ISLAND", d.accent],
          thirdmainland: ["THIRD MAINLAND BRIDGE", "LAGOS LAGOON | MAINLAND <-> ISLAND", d.accent],
          arch: ["LAGOS LAGOON CROSSING", "IKOYI <-> VICTORIA ISLAND", d.accent],
        };
        const [bridgeTitle, bridgeSub, bridgeAccent] = bridgeMeta[d.landmark];
        const bridgeTex = makeSignTexture(bridgeTitle, bridgeSub, bridgeAccent, night);
        textures.push(bridgeTex);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.35), new THREE.MeshBasicMaterial({ map: bridgeTex }));
        plate.position.set(0, 11.35, 7.0);
        bridge.add(plate);
        if (night) bridge.add(envBox(20, 0.12, 0.3, new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), 0, 9.5, 7.0));
        if (d.landmark === "lekkibridge") {
          for (const px of [-32, 32]) {
            bridge.add(envBox(1.6, 22, 1.8, concreteMat, px, 21, 0));
            bridge.add(envBox(2.2, 0.5, 2.4, darkMat, px, 32.2, 0));
            if (night) bridge.add(glowSprite(0xffe0a0, px, 33, 0, 3.2));
            const cablePts: number[] = [];
            for (let k = -4; k <= 4; k++) {
              if (k === 0) continue;
              const cx = px + k * 5.2;
              if (Math.abs(cx) > 56) continue;
              cablePts.push(px, 30, 0, cx, 11.9, 0);
            }
            const cg = new THREE.BufferGeometry();
            cg.setAttribute("position", new THREE.Float32BufferAttribute(cablePts, 3));
            bridge.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: night ? 0xffd36a : 0x7d8b99, transparent: true, opacity: 0.75 })));
          }
        }
        if (d.landmark === "thirdmainland") {
          for (let px = -54; px <= 54; px += 12) {
            bridge.add(envBox(0.16, 4.2, 0.16, darkMat, px, 14.1, 0));
            if (night) bridge.add(glowSprite(0xffe0a0, px, 16.3, 0, 2.4));
          }
        }
        const boatMat = new THREE.MeshStandardMaterial({ color: night ? 0x9fb0c0 : 0xffffff, roughness: 0.5 });
        for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
          const bx = s * (48 + k * 34);
          const bz = LAGOON_Z + (k ? -7 : 6);
          avenue.add(envBox(4.2, 0.5, 1.4, boatMat, bx, 0.2, bz));
          avenue.add(envBox(1.4, 0.9, 0.9, darkMat, bx - 0.6, 0.75, bz));
          if (night) avenue.add(glowSprite(0xfff0c8, bx, 0.9, bz, 2.0));
        }
        avenue.add(bridge);
      }

      const freeZ = (z0: number) => {
        let z = z0;
        for (let k = 0; k < 14 && (inGap(z) || z < -265); k++) z -= 8;
        return z > -265 ? z : null;
      };
      const accentPropMat = new THREE.MeshBasicMaterial({ color: d.color });

      d.billboards.forEach(([title, sub, bg, accent], i) => {
        const z = freeZ(-46 - i * 105);
        if (z === null) return;
        const s = i % 2 === 0 ? -1 : 1;
        const tex = makeBillboardTexture(title, sub, bg, accent);
        textures.push(tex);
        for (const dz of [-4, 4]) avenue.add(envBox(0.22, 8, 0.22, darkMat, s * 11.2, 4, z + dz));
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 4.2), new THREE.MeshBasicMaterial({ map: tex }));
        panel.position.set(s * 11.0, 6.4, z);
        panel.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
        avenue.add(panel);
        if (night) avenue.add(glowSprite(d.color, s * 10.5, 6.4, z, 4));
      });

      d.busStops.forEach((label, i) => {
        const z = freeZ(-24 - i * 106);
        if (z === null) return;
        const s = i % 2 === 0 ? 1 : -1;
        avenue.add(envBox(2.4, 0.2, 7.5, yellowMat, s * 10.2, 3.3, z));
        for (const dz of [-3.4, 3.4]) avenue.add(envBox(0.18, 3.3, 0.18, darkMat, s * 11.2, 1.65, z + dz));
        avenue.add(envBox(1.0, 0.2, 5.6, darkMat, s * 10.7, 0.75, z));
        const tex = makeRouteTexture(label, "#141414", "#f5c11d");
        textures.push(tex);
        const board = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.1), new THREE.MeshBasicMaterial({ map: tex }));
        board.position.set(s * 9.9, 3.3, z + 3.8);
        board.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
        avenue.add(board);
      });

      if (d.architecture === "glass" || d.architecture === "corporate" || d.architecture === "leafy") {
        const palmPos: [number, number][] = [];
        for (const s of [-1, 1]) for (let z = 18; z > -265; z -= 34) if (!inGap(z)) palmPos.push([s * 12.6, z]);
        const pTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.26, 9.5, 6), trunkMat, palmPos.length);
        const pFronds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.1, 3.2), bushMat, palmPos.length * 6);
        palmPos.forEach(([x, z], i) => {
          envDummy.rotation.set(0, 0, 0);
          envDummy.position.set(x, 4.75, z); envDummy.scale.set(1, 1, 1); envDummy.updateMatrix(); pTrunk.setMatrixAt(i, envDummy.matrix);
          for (let f = 0; f < 6; f++) {
            const a = (f / 6) * Math.PI * 2;
            envDummy.position.set(x + Math.sin(a) * 1.4, 9.6, z + Math.cos(a) * 1.4);
            envDummy.rotation.set(0.28, a, 0);
            envDummy.scale.set(1, 1, 1);
            envDummy.updateMatrix();
            pFronds.setMatrixAt(i * 6 + f, envDummy.matrix);
          }
        });
        envDummy.rotation.set(0, 0, 0);
        pTrunk.instanceMatrix.needsUpdate = true; pFronds.instanceMatrix.needsUpdate = true;
        avenue.add(pTrunk, pFronds);
      }
      if (d.architecture === "market" || d.architecture === "commercial") {
        const stallColors = [0xe23b2e, 0x2268c9, 0xf0b92a, 0x1d9a5b, 0xd95a9a];
        let si = 0;
        for (const s of [-1, 1]) for (let z = 22; z > -265; z -= 16) {
          if (inGap(z)) continue;
          const col = stallColors[si++ % stallColors.length];
          const tarp = new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 });
          avenue.add(envBox(2.6, 0.16, 4.2, tarp, s * 11.4, 2.5, z));
          for (const dz of [-1.9, 1.9]) avenue.add(envBox(0.12, 2.5, 0.12, darkMat, s * 12.5, 1.25, z + dz));
          avenue.add(envBox(1.8, 0.9, 3.4, darkMat, s * 11.5, 0.5, z));
          if (night) avenue.add(glowSprite(col, s * 11.2, 2.4, z, 2.0));
        }
      }

      if (d.landmark === "stadium") {
        const domeMat = new THREE.MeshStandardMaterial({ color: night ? 0x485766 : 0xe4e6e1, roughness: 0.55, metalness: 0.2 });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(16, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
        dome.position.set(-52, 9, -120);
        avenue.add(dome);
        avenue.add(envBox(36, 9, 36, grassMat, -52, 4.5, -120));
        for (const fx of [-68, -36]) for (const fz of [-136, -104]) {
          avenue.add(envBox(0.4, 22, 0.4, darkMat, fx, 11, fz));
          if (night) avenue.add(glowSprite(0xfff2d0, fx, 22.5, fz, 6));
        }
      } else if (d.landmark === "eko") {
        for (let k = 0; k < 4; k++) {
          const x = 52 + k * 14;
          const z = -110 - k * 18;
          const h = 72 + k * 18;
          avenue.add(envBox(12, h, 12, concreteMat, x, h / 2, z));
          avenue.add(envBox(12.3, 0.6, 12.3, accentPropMat, x, h * 0.72, z));
          if (night) avenue.add(glowSprite(0x78d8ff, x, h + 2, z, 4));
        }
      } else if (d.landmark === "arch") {
        const z = freeZ(-72);
        if (z !== null) {
          avenue.add(envBox(1.4, 11.5, 1.4, concreteMat, -9.8, 5.75, z));
          avenue.add(envBox(1.4, 11.5, 1.4, concreteMat, 9.8, 5.75, z));
          avenue.add(envBox(21, 2.2, 1.8, concreteMat, 0, 11.5, z));
          avenue.add(envBox(20, 0.24, 2.0, accentPropMat, 0, 10.3, z));
          const tex = makeSignTexture("TAFAWA BALEWA SQUARE", "CENTRAL LAGOS | IKOYI / MARINA", "#ffd36a", night);
          textures.push(tex);
          const plate = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.5), new THREE.MeshBasicMaterial({ map: tex }));
          plate.position.set(0, 11.5, z + 1.0);
          avenue.add(plate);
        }
      }

      const fuelZ = freeZ(-196);
      if (fuelZ !== null) {
        avenue.add(envBox(9, 0.45, 7, concreteMat, 15, 4.6, fuelZ));
        avenue.add(envBox(9.3, 0.3, 0.3, accentPropMat, 15, 4.85, fuelZ + 3.5));
        for (const dz of [-3, 3]) avenue.add(envBox(0.22, 4.6, 0.22, darkMat, 11, 2.3, fuelZ + dz));
        for (const dz of [-1.4, 1.4]) avenue.add(envBox(0.85, 1.9, 0.65, yellowMat, 15, 0.95, fuelZ + dz));
      }
      return avenue;
    };
    const beaconGeoOf = (arr: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
      return g;
    };

    // ---------- tile the avenues for game scrolling (share geom/materials) ----------
    const cloneShare = (src: THREE.Object3D): THREE.Object3D => {
      let dst: THREE.Object3D;
      if ((src as THREE.InstancedMesh).isInstancedMesh) {
        const im = src as THREE.InstancedMesh;
        const c = new THREE.InstancedMesh(im.geometry, im.material, im.count);
        c.instanceMatrix.copy(im.instanceMatrix);
        if (im.instanceColor && c.instanceColor) c.instanceColor.copy(im.instanceColor);
        c.instanceMatrix.needsUpdate = true;
        dst = c;
      } else if ((src as THREE.Mesh).isMesh) {
        const m = src as THREE.Mesh;
        dst = new THREE.Mesh(m.geometry, m.material);
      } else if ((src as THREE.LineSegments).isLineSegments) {
        const l = src as THREE.LineSegments;
        dst = new THREE.LineSegments(l.geometry, l.material);
      } else if ((src as THREE.Points).isPoints) {
        const pt = src as THREE.Points;
        dst = new THREE.Points(pt.geometry, pt.material);
      } else if ((src as THREE.Sprite).isSprite) {
        const sp = src as THREE.Sprite;
        dst = new THREE.Sprite(sp.material);
      } else if ((src as THREE.Group).isGroup) {
        dst = new THREE.Group();
      } else {
        dst = src.clone(false);
      }
      dst.position.copy(src.position);
      dst.quaternion.copy(src.quaternion);
      dst.scale.copy(src.scale);
      dst.renderOrder = src.renderOrder;
      dst.visible = src.visible;
      for (const ch of src.children) dst.add(cloneShare(ch));
      return dst;
    };
    const makeTiles = (src: THREE.Group) => {
      const a = src;
      const b = cloneShare(src) as THREE.Group;
      const c = cloneShare(src) as THREE.Group;
      a.position.z = 0; b.position.z = -TILE_LEN; c.position.z = TILE_LEN;
      b.visible = false; c.visible = false;
      driveRoot.add(a, b, c);
      return [a, b, c];
    };
    const tileSets = DISTRICTS.map((d) => makeTiles(buildAvenue(d)));
    const showTiles = (index: number, all: boolean) => {
      for (const set of tileSets) for (const t of set) t.visible = false;
      tileSets[index].forEach((t, i) => { t.visible = all || i === 0; });
    };
    const placeTiles = (wrapZ: number) => {
      tileSets[0].forEach((_, i) => {
        for (const set of tileSets) set[i].position.z = wrapZ + (i - 1) * TILE_LEN;
      });
    };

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

    const routeCache = new Map<string, THREE.CanvasTexture>();
    const routeTex = (label: string, bg: string, accent: string) => {
      const k = `${label}|${bg}|${accent}`;
      let t = routeCache.get(k);
      if (!t) { t = makeRouteTexture(label, bg, accent); textures.push(t); routeCache.set(k, t); }
      return t;
    };
    const danfoRoutes = ["YABA", "CMS", "LEKKI", "IKEJA", "OJOTA", "SURULERE"];
    const brtRoutes = ["BRT · YABA", "BRT · CMS", "BRT · LEKKI", "BRT · IKEJA"];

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
      } else if (kind === "truck") {
        g.add(bx(2.5, 2.9, 6.8, body, 0, 2.0, 1.6));
        g.add(bx(2.3, 2.1, 2.0, body, 0, 1.5, -3.2));
        g.add(bx(2.31, 0.7, 0.05, glass, 0, 1.85, -4.21));
        for (const sx of [-1, 1]) for (const z of [-3.2, 1.4, 3.4]) wheel(g, sx * 1.15, 0.5, z, 0.5, 0.35);
        front = -4.2;
        back = 5.0;
        ly = 0.9;
        half = 0.85;
      } else if (kind === "danfo") {
        const yellow = paint(0xf5c11d);
        const black = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.65 });
        const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ea, roughness: 0.7 });
        g.add(bx(2.35, 2.35, 8.2, yellow, 0, 1.55, 0));
        g.add(bx(2.4, 0.24, 8.3, black, 0, 1.35, 0));
        g.add(bx(2.4, 0.16, 8.3, black, 0, 0.65, 0));
        g.add(bx(2.38, 0.72, 7.7, busGlass, 0, 2.3, 0));
        g.add(bx(2.42, 0.18, 8.25, white, 0, 2.78, 0));
        g.add(bx(1.4, 0.18, 0.5, black, 0, 3.0, 0.8));
        for (const sx of [-1, 1]) for (const z of [-2.7, 2.7]) wheel(g, sx * 1.12, 0.48, z, 0.48, 0.34);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshBasicMaterial({ map: routeTex(danfoRoutes[Math.floor(rand() * danfoRoutes.length)], "#141414", "#f5c11d") }));
        plate.position.set(0, 2.48, -4.13);
        plate.rotation.y = Math.PI;
        g.add(plate);
        front = -4.2;
        back = 4.2;
        ly = 0.85;
        half = 1.0;
      } else if (kind === "brt") {
        const blue = paint(0x1b6fd6);
        const white = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.55 });
        const red = new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.55 });
        g.add(bx(2.5, 2.75, 10.6, blue, 0, 1.8, 0));
        g.add(bx(2.54, 0.55, 10.65, white, 0, 2.35, 0));
        g.add(bx(2.55, 0.22, 10.7, red, 0, 0.75, 0));
        g.add(bx(2.55, 0.8, 9.8, busGlass, 0, 2.55, 0));
        g.add(bx(2.4, 0.12, 10.4, white, 0, 3.2, 0));
        for (const sx of [-1, 1]) for (const z of [-3.5, 3.3]) wheel(g, sx * 1.2, 0.5, z, 0.5, 0.35);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.5), new THREE.MeshBasicMaterial({ map: routeTex(brtRoutes[Math.floor(rand() * brtRoutes.length)], "#103a7a", "#f4f7fa") }));
        plate.position.set(0, 2.95, -5.33);
        plate.rotation.y = Math.PI;
        g.add(plate);
        front = -5.35;
        back = 5.35;
        ly = 0.95;
        half = 1.05;
      } else if (kind === "keke") {
        const blue = paint(0x1560c9);
        const yellow = paint(0xf2c12e);
        const canopy = new THREE.MeshStandardMaterial({ color: 0x0e3f8c, roughness: 0.6 });
        g.add(bx(1.55, 0.7, 2.3, yellow, 0, 0.7, 0.25));
        g.add(bx(1.62, 0.16, 2.4, blue, 0, 1.08, 0.25));
        g.add(bx(1.5, 0.9, 1.6, canopy, 0, 1.65, 0.45));
        g.add(bx(1.4, 0.65, 0.1, busGlass, 0, 1.65, -0.38));
        g.add(bx(0.95, 0.08, 0.1, tire, 0, 1.1, -0.95));
        wheel(g, 0, 0.38, -1.05, 0.38, 0.22);
        wheel(g, -0.72, 0.38, 0.95, 0.38, 0.22);
        wheel(g, 0.72, 0.38, 0.95, 0.38, 0.22);
        front = -1.35;
        back = 1.5;
        ly = 0.75;
        half = 0.62;
      } else if (kind === "okada") {
        const black = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.6 });
        const vest = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.75, emissive: 0x331200, emissiveIntensity: 0.4 });
        const helmet = new THREE.MeshStandardMaterial({ color: 0xf0c020, roughness: 0.5 });
        g.add(bx(0.34, 0.34, 1.5, black, 0, 0.75, 0.05));
        g.add(bx(0.42, 0.14, 0.6, black, 0, 0.92, 0.55));
        g.add(bx(0.7, 0.07, 0.07, black, 0, 1.15, -0.78));
        g.add(bx(0.28, 0.55, 0.25, vest, 0, 1.32, 0.2));
        g.add(bx(0.24, 0.24, 0.24, helmet, 0, 1.72, 0.02));
        wheel(g, 0, 0.36, -0.95, 0.36, 0.16);
        wheel(g, 0, 0.36, 0.9, 0.36, 0.16);
        front = -1.3;
        back = 1.2;
        ly = 0.85;
        half = 0.32;
      } else if (kind === "taxi") {
        const yellow = paint(0xf5c518);
        const black = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 });
        g.add(bx(1.85, 0.55, 4.5, yellow, 0, 0.62, 0));
        g.add(bx(1.5, 0.45, 2.3, glass, 0, 1.12, 0.25));
        g.add(bx(1.52, 0.14, 4.52, black, 0, 0.42, 0));
        g.add(bx(1.4, 0.04, 1.9, yellow, 0, 1.36, 0.25));
        g.add(bx(0.62, 0.24, 0.3, black, 0, 1.55, 0.2));
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.2), new THREE.MeshBasicMaterial({ map: routeTex("TAXI", "#141414", "#f5c518") }));
        sign.position.set(0, 1.55, -0.01);
        sign.rotation.y = Math.PI;
        g.add(sign);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(g, sx * 0.92, 0.36, sz * 1.45);
        front = -2.25;
        back = 2.25;
        ly = 0.7;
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

    const bikeWheels: THREE.Group[] = [];
    const limb = (parent: THREE.Group, a: [number, number, number], b: [number, number, number], r: number, mat: THREE.Material) => {
      const va = new THREE.Vector3(...a);
      const vb = new THREE.Vector3(...b);
      const dir = vb.clone().sub(va);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, dir.length(), 10), mat);
      m.position.copy(va).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      parent.add(m);
      return m;
    };

    function makePowerBike() {
      const g = new THREE.Group();
      const red = paint(0xd61f2c);
      const carbon = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.42, metalness: 0.45 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xf0be4a, roughness: 0.22, metalness: 0.88, envMap: envTex, envMapIntensity: 1.3 });
      const chrome = new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.16, metalness: 0.95, envMap: envTex, envMapIntensity: 1.4 });
      const suit = new THREE.MeshStandardMaterial({ color: 0x1a1e25, roughness: 0.45, metalness: 0.15 });
      const suitRed = new THREE.MeshStandardMaterial({ color: 0xe1323c, roughness: 0.35, metalness: 0.2 });
      const suitWhite = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.32, metalness: 0.1 });
      const skin = new THREE.MeshStandardMaterial({ color: 0xc98d63, roughness: 0.75 });
      const dark = new THREE.MeshBasicMaterial({ color: 0x14100e });
      const visor = new THREE.MeshStandardMaterial({ color: 0xb8dcff, transparent: true, opacity: 0.26, roughness: 0.06, metalness: 0.15, side: THREE.DoubleSide, depthWrite: false });

      const makeWheel = (z: number) => {
        const wg = new THREE.Group();
        wg.position.set(0, 0.46, z);
        const tg = new THREE.CylinderGeometry(0.46, 0.46, 0.24, 20);
        tg.rotateZ(Math.PI / 2);
        wg.add(new THREE.Mesh(tg, tire));
        const rg = new THREE.CylinderGeometry(0.31, 0.31, 0.26, 16);
        rg.rotateZ(Math.PI / 2);
        wg.add(new THREE.Mesh(rg, chrome));
        const dg = new THREE.CylinderGeometry(0.23, 0.23, 0.28, 16);
        dg.rotateZ(Math.PI / 2);
        wg.add(new THREE.Mesh(dg, gold));
        for (let i = 0; i < 5; i++) {
          const sp = bx(0.27, 0.52, 0.035, chrome, 0.145, 0, 0);
          sp.rotation.x = (i / 5) * Math.PI;
          wg.add(sp);
        }
        bikeWheels.push(wg);
        g.add(wg);
      };
      makeWheel(-1.35);
      makeWheel(1.25);

      for (const s of [-1, 1]) {
        limb(g, [s * 0.22, 0.46, -1.35], [s * 0.2, 1.12, -1.0], 0.045, chrome);
        limb(g, [s * 0.16, 0.48, 1.25], [s * 0.14, 0.62, 0.25], 0.055, carbon);
        limb(g, [s * 0.18, 0.72, 0.35], [s * 0.16, 1.02, -0.8], 0.04, carbon);
        g.add(bx(0.09, 0.4, 0.95, red, s * 0.32, 0.72, -0.55));
        g.add(bx(0.095, 0.05, 0.85, gold, s * 0.325, 0.82, -0.55));
        limb(g, [s * 0.28, 0.55, 0.85], [s * 0.36, 0.65, 1.62], 0.085, chrome);
        g.add(bx(0.08, 0.07, 0.08, carbon, s * 0.35, 0.44, 0.35));
        const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12), gold);
        cover.rotation.z = Math.PI / 2;
        cover.position.set(s * 0.27, 0.58, 0.15);
        g.add(cover);
      }
      g.add(bx(0.5, 0.08, 0.16, chrome, 0, 1.1, -1.0));
      g.add(bx(0.86, 0.05, 0.05, chrome, 0, 1.14, -0.98));
      for (const s of [-1, 1]) {
        g.add(bx(0.14, 0.07, 0.07, carbon, s * 0.38, 1.14, -0.98));
        limb(g, [s * 0.3, 1.14, -0.98], [s * 0.34, 1.28, -0.94], 0.015, carbon);
        g.add(bx(0.14, 0.07, 0.03, chrome, s * 0.34, 1.3, -0.94));
      }
      g.add(bx(0.52, 0.42, 0.65, carbon, 0, 0.6, 0.1));
      for (let i = 0; i < 3; i++) g.add(bx(0.56, 0.02, 0.04, chrome, 0, 0.72 - i * 0.08, -0.15));
      g.add(bx(0.42, 0.16, 0.8, carbon, 0, 0.36, -0.35));
      const tank = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), red);
      tank.scale.set(0.72, 0.5, 1.18);
      tank.position.set(0, 0.98, -0.28);
      g.add(tank);
      g.add(bx(0.62, 0.46, 0.75, red, 0, 0.98, -1.0));
      g.add(bx(0.48, 0.32, 0.35, red, 0, 0.86, -1.42));
      const screen = bx(0.42, 0.3, 0.04, visor, 0, 1.24, -1.16);
      screen.rotation.x = -0.38;
      g.add(screen);
      for (const s of [-1, 1]) {
        g.add(bx(0.16, 0.09, 0.05, headMat, s * 0.17, 0.9, -1.61));
        if (night) {
          const hs = new THREE.Sprite(headGlow);
          hs.position.set(s * 0.17, 0.9, -1.66);
          hs.scale.set(1.8, 1.8, 1);
          g.add(hs);
        }
      }
      g.add(bx(0.36, 0.1, 0.6, carbon, 0, 0.9, 0.55));
      g.add(bx(0.42, 0.24, 0.65, red, 0, 1.04, 1.05));
      g.add(bx(0.3, 0.16, 0.25, red, 0, 1.0, 1.42));
      g.add(bx(0.24, 0.08, 0.05, tailMat, 0, 1.0, 1.56));
      if (night) {
        const ts = new THREE.Sprite(tailGlow);
        ts.position.set(0, 1.0, 1.62);
        ts.scale.set(1.8, 1.8, 1);
        g.add(ts);
      }

      const hips = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), suit);
      hips.scale.set(1.05, 0.75, 1.0);
      hips.position.set(0, 1.04, 0.55);
      g.add(hips);
      limb(g, [0, 1.08, 0.5], [0, 1.46, -0.32], 0.21, suit);
      const chest = bx(0.38, 0.1, 0.44, suitRed, 0, 1.34, -0.1);
      chest.rotation.x = -0.92;
      g.add(chest);
      const hump = bx(0.26, 0.18, 0.36, suitWhite, 0, 1.46, 0.14);
      hump.rotation.x = -0.92;
      g.add(hump);
      limb(g, [0, 1.46, -0.32], [0, 1.54, -0.5], 0.09, suit);

      const helmet = new THREE.Group();
      helmet.position.set(0, 1.66, -0.68);
      helmet.rotation.x = -0.18;
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14, Math.PI * 1.75, Math.PI * 1.5), suitWhite);
      helmet.add(shell);
      helmet.add(bx(0.09, 0.04, 0.36, suitRed, 0, 0.25, 0.03));
      helmet.add(bx(0.32, 0.11, 0.18, suitWhite, 0, -0.17, -0.16));
      helmet.add(bx(0.14, 0.04, 0.02, carbon, 0, -0.17, -0.25));
      const visorGlass = new THREE.Mesh(new THREE.SphereGeometry(0.275, 14, 10, Math.PI * 1.72, Math.PI * 0.56, Math.PI * 0.2, Math.PI * 0.45), visor);
      helmet.add(visorGlass);
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skin);
      face.scale.set(0.92, 1.04, 0.85);
      face.position.set(0, -0.01, -0.08);
      helmet.add(face);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 6), skin);
      nose.rotation.x = -Math.PI / 2;
      nose.position.set(0, -0.02, -0.23);
      helmet.add(nose);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), dark);
        eye.position.set(s * 0.065, 0.035, -0.21);
        helmet.add(eye);
        helmet.add(bx(0.055, 0.014, 0.015, dark, s * 0.065, 0.075, -0.215));
      }
      helmet.add(bx(0.075, 0.012, 0.015, dark, 0, -0.1, -0.22));
      g.add(helmet);

      for (const s of [-1, 1]) {
        const shoulder: [number, number, number] = [s * 0.24, 1.42, -0.3];
        const elbow: [number, number, number] = [s * 0.34, 1.22, -0.62];
        const glove: [number, number, number] = [s * 0.38, 1.14, -0.98];
        limb(g, shoulder, elbow, 0.085, suit);
        limb(g, elbow, glove, 0.072, suit);
        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), suitRed);
        pad.position.set(...shoulder);
        g.add(pad);
        g.add(bx(0.09, 0.08, 0.12, carbon, ...glove));
        g.add(bx(0.095, 0.025, 0.05, suitRed, glove[0], glove[1] + 0.04, glove[2] - 0.03));
        const hip: [number, number, number] = [s * 0.16, 1.0, 0.55];
        const knee: [number, number, number] = [s * 0.3, 0.78, 0.05];
        const foot: [number, number, number] = [s * 0.35, 0.46, 0.35];
        limb(g, hip, knee, 0.12, suit);
        limb(g, knee, foot, 0.1, suit);
        g.add(bx(0.1, 0.1, 0.06, suitWhite, ...knee));
        g.add(bx(0.14, 0.11, 0.34, carbon, foot[0], foot[1] - 0.02, foot[2] + 0.08));
        g.add(bx(0.145, 0.025, 0.35, suitWhite, foot[0], foot[1] - 0.08, foot[2] + 0.08));
      }
      return g;
    }

    const Z_MIN = -235;
    const Z_MAX = 32;
    const LOOP = Z_MAX - Z_MIN;
    type Car = { g: THREE.Group; dir: 1 | -1; speed: number; baseSpeed: number; laneX: number; kind: Kind; active: boolean; halfZ: number; halfX: number };
    const cars: Car[] = [];
    const laneCars: Car[][] = CFG.lanes.map(() => []);
    const buildTraffic = (d: DistrictDef) => {
      for (const c of cars) driveRoot.remove(c.g);
      cars.length = 0;
      laneCars.forEach((a) => { a.length = 0; });
      CFG.lanes.forEach((lane, li) => {
        const kinds = d.trafficKinds[li];
        const n = kinds.length;
        kinds.forEach((kind, i) => {
          const pal = kind === "bus" ? [0xf2c12e, 0xe8a825, 0x2f8f5b] : kind === "super" ? p.superPalette : p.carPalette;
          const g = makeCar(kind, pal[Math.floor(rand() * pal.length)]);
          g.position.set(lane.x, 0, Z_MAX - (i + R(-0.12, 0.12)) * (LOOP / n));
          if (lane.dir === 1) g.rotation.y = Math.PI;
          driveRoot.add(g);
          const halfZ = kind === "bus" || kind === "brt" ? 5.5 : kind === "truck" ? 5.2 : kind === "danfo" ? 4.4 : kind === "keke" ? 1.6 : kind === "okada" ? 1.3 : 2.6;
          const halfX = kind === "bus" || kind === "brt" || kind === "truck" ? 1.35 : kind === "danfo" ? 1.25 : kind === "okada" ? 0.55 : kind === "keke" ? 0.85 : 1.05;
          const car: Car = { g, dir: lane.dir, speed: lane.speed, baseSpeed: lane.speed, laneX: lane.x, kind, active: true, halfZ, halfX };
          cars.push(car);
          laneCars[li].push(car);
        });
      });
    };
    buildTraffic(DISTRICTS[0]);

    // ---------- game: player car ----------
    const player = makePowerBike();
    player.position.set(0, 0, 8);
    player.visible = false;
    driveRoot.add(player);

    const flameL = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const flameR = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    flameL.scale.set(0.55, 1.5, 1); flameR.scale.set(0.55, 1.5, 1);
    flameL.position.set(-0.36, 0.65, 1.95); flameR.position.set(0.36, 0.65, 1.95);
    player.add(flameL); player.add(flameR);
    const underGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.6), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffd36a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    underGlow.rotation.x = -Math.PI / 2; underGlow.position.set(0, 0.05, 0.1);
    player.add(underGlow);

    // ---------- game: coins ----------
    type Coin = { x: number; z: number; active: boolean; bob: number };
    const coins: Coin[] = [];
    const COIN_COUNT = 90;
    const coinGeo = mergeGeometries([
      (() => { const g = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 18); g.rotateZ(Math.PI / 2); return g; })(),
      (() => { const g = new THREE.TorusGeometry(0.42, 0.06, 8, 20); g.rotateY(Math.PI / 2); return g; })(),
    ], false)!;
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffcc3a, emissive: 0xffb020, emissiveIntensity: night ? 0.55 : 0.25, metalness: 0.95, roughness: 0.22, envMap: envTex, envMapIntensity: 1.1 });
    const coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, COIN_COUNT);
    coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    coinMesh.visible = false;
    driveRoot.add(coinMesh);
    const coinDummy = new THREE.Object3D();
    const coinGlowPos = new Float32Array(COIN_COUNT * 3);
    const coinGlowGeo = new THREE.BufferGeometry();
    coinGlowGeo.setAttribute('position', new THREE.BufferAttribute(coinGlowPos, 3));
    const coinGlowMat = new THREE.PointsMaterial({ size: 6, map: glowTex, color: 0xffd46a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    const coinGlow = new THREE.Points(coinGlowGeo, coinGlowMat);
    coinGlow.visible = false;
    driveRoot.add(coinGlow);

    const spawnCoinWave = (baseZ: number) => {
      const pat = Math.floor(rand() * 4);
      const lane = [-3.6, 0, 3.6][Math.floor(rand() * 3)];
      const n = 6 + Math.floor(rand() * 5);
      for (let i = 0; i < n && coins.length < COIN_COUNT; i++) {
        let x = lane; let z = baseZ - i * 7;
        if (pat === 1) x = lane + Math.sin(i * 0.9) * 2.2;
        if (pat === 2) x = [-3.6, 0, 3.6][i % 3];
        if (pat === 3) { x = lane + (i % 2 ? 1.2 : -1.2); z = baseZ - i * 4.2; }
        coins.push({ x: Math.max(-6.5, Math.min(6.5, x)), z, active: true, bob: rand() * Math.PI * 2 });
      }
    };
    const resetCoins = () => { coins.length = 0; for (let k = 0; k < 8; k++) spawnCoinWave(-40 - k * 45); };
    const syncCoins = (time: number) => {
      let ci = 0;
      for (let i = 0; i < coins.length && ci < COIN_COUNT; i++) {
        const c = coins[i]; if (!c.active) continue;
        coinDummy.position.set(c.x, 1.2 + Math.sin(time * 2.4 + c.bob) * 0.18, c.z);
        coinDummy.rotation.set(0, time * 2.2 + c.bob, 0);
        coinDummy.updateMatrix(); coinMesh.setMatrixAt(ci, coinDummy.matrix);
        coinGlowPos[ci*3] = c.x; coinGlowPos[ci*3+1] = 1.2 + Math.sin(time * 2.4 + c.bob) * 0.18; coinGlowPos[ci*3+2] = c.z;
        ci++;
      }
      coinMesh.count = ci; coinMesh.instanceMatrix.needsUpdate = true;
      coinGlowGeo.attributes.position.needsUpdate = true; coinGlowGeo.setDrawRange(0, ci);
    };

    // ---------- game: sparks ----------
    const SPARK_N = 60;
    const sparkPos = new Float32Array(SPARK_N * 3);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({ size: 2.2, map: glowTex, color: 0xffd06a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.visible = false; driveRoot.add(sparkPoints);
    const sparks: { x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;max:number }[] = [];
    const emitSparks = (x:number,y:number,z:number,n=18) => {
      for (let i=0;i<n;i++) sparks.push({x,y,z,vx:(rand()-0.5)*10,vy:rand()*7+2,vz:(rand()-0.5)*10,life:0.6+rand()*0.4,max:1});
      if (sparks.length>SPARK_N) sparks.splice(0,sparks.length-SPARK_N);
    };
    const updateSparks = (dt:number) => {
      for (let i=sparks.length-1;i>=0;i--){ const sp=sparks[i]; sp.life-=dt; sp.x+=sp.vx*dt; sp.y+=sp.vy*dt; sp.z+=sp.vz*dt; sp.vy-=14*dt; if(sp.life<=0||sp.y<0) sparks.splice(i,1); }
      for(let i=0;i<SPARK_N;i++){ const sp=sparks[i]; if(sp){ sparkPos[i*3]=sp.x; sparkPos[i*3+1]=Math.max(0.1,sp.y); sparkPos[i*3+2]=sp.z; } else { sparkPos[i*3]=9999; sparkPos[i*3+1]=9999; sparkPos[i*3+2]=9999; } }
      sparkGeo.attributes.position.needsUpdate = true;
    };

    // ---------- game: speed streaks ----------
    const streakN = 24; const streakPosArr = new Float32Array(streakN*6);
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPosArr,3));
    const streakMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 });
    const streaks = new THREE.LineSegments(streakGeo, streakMat); streaks.visible=false; driveRoot.add(streaks);
    const streakData = Array.from({length:streakN},()=>({x:R(-18,18),y:R(1,10),z:R(-120,20),len:R(2,6)}));
    const updateStreaks = (speed:number, dt = 1 / 60) => {
      for(let i=0;i<streakN;i++){ const s=streakData[i]; s.z += speed*0.8*dt*3; if(s.z>30){ s.z = -140; s.x=R(-18,18); s.y=R(1,10);} const j=i*6; streakPosArr[j]=s.x; streakPosArr[j+1]=s.y; streakPosArr[j+2]=s.z; streakPosArr[j+3]=s.x; streakPosArr[j+4]=s.y; streakPosArr[j+5]=s.z+s.len*Math.min(3,speed/18); }
      streakGeo.attributes.position.needsUpdate = true;
    };

    // ---------- interaction / sizing ----------
    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    host.addEventListener("pointermove", onMove);

    // ---------- game state ----------
    let mode: Phase = "idle";
    let pausedGame = false;
    let gameSpeed = 0;
    let scrollZ = 0;
    let playerX = 0;
    let playerVX = 0;
    let steerInput = 0;
    let streetMode: "main" | "turningIn" = "main";
    let turnSide: -1 | 1 = 1;
    let turnStartX = 0;
    let turnStartYaw = 0;
    let turnPhaseT = 0;
    let alignDelta = 0;
    let streetBannerT = 0;
    let promptSide: -1 | 0 | 1 | 2 = 0;
    let driveYaw = 0;
    const driveOffset = new THREE.Vector3();
    let districtIndex = 0;
    const smoothstep = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
    const rotateXZ = (x: number, z: number, yaw: number) => ({
      x: x * Math.cos(yaw) + z * Math.sin(yaw),
      z: -x * Math.sin(yaw) + z * Math.cos(yaw),
    });
    const sideOpeningAt = (wrapZNow: number, playerZNow: number) => {
      for (const sr of DISTRICTS[districtIndex].sideRoads) {
        if (!sr.left && !sr.right) continue;
        let dz = sr.z + wrapZNow - playerZNow;
        while (dz < -TILE_LEN / 2) dz += TILE_LEN;
        while (dz >= TILE_LEN / 2) dz -= TILE_LEN;
        if (dz > -26 && dz < 7) return { sr, dz };
      }
      return null;
    };
    const camPos = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    const worldPlayer = new THREE.Vector3();
    const camGoal = new THREE.Vector3();
    const lookGoal = new THREE.Vector3();
    const camFwd = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const cameraGoal = (dist: number, height: number, lateral: number, lookAhead: number) => {
      player.getWorldPosition(worldPlayer);
      camFwd.set(-Math.sin(driveYaw), 0, -Math.cos(driveYaw));
      camRight.set(Math.cos(driveYaw), 0, -Math.sin(driveYaw));
      camGoal.copy(worldPlayer).addScaledVector(camFwd, -dist).addScaledVector(camRight, lateral);
      camGoal.y += height;
      lookGoal.copy(worldPlayer).addScaledVector(camFwd, lookAhead).addScaledVector(camRight, lateral * 0.7);
      lookGoal.y += 1.3;
    };
    let score = 0, coinCount = 0, dist = 0, lives = GAME.lives, nitro = 100, combo = 1, comboT = 0;
    let hitCooldown = 0;
    let nitroLocked = false;
    let shake = 0;
    let hitFlash = 0;
    let collisionT = 0;
    let hudAccum = 0;
    const keysDown = { left: false, right: false, up: false, down: false };
    const touchState = { left: false, right: false, nitro: false };
    const controlState = { left: false, right: false, nitro: false };
    const clearInputs = () => {
      keysDown.left = keysDown.right = keysDown.up = keysDown.down = false;
      touchState.left = touchState.right = touchState.nitro = false;
      controlState.left = controlState.right = controlState.nitro = false;
    };

    // audio
    let audioCtx: AudioContext | null = null;
    let engineOsc: OscillatorNode | null = null;
    let engineGain: GainNode | null = null;
    const ensureAudio = () => {
      if (audioCtx) return;
      const Ctx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
      engineGain = audioCtx.createGain();
      engineGain.gain.value = 0;
      engineGain.connect(audioCtx.destination);
      engineOsc = audioCtx.createOscillator();
      engineOsc.type = "sawtooth";
      engineOsc.frequency.value = 70;
      const filt = audioCtx.createBiquadFilter();
      filt.type = "lowpass"; filt.frequency.value = 420;
      engineOsc.connect(filt); filt.connect(engineGain);
      engineOsc.start();
    };
    const setEngine = (on: boolean, speedVal: number) => {
      if (!audioCtx || !engineGain || !engineOsc) return;
      const mutedNow = mutedRef.current;
      const target = on && !mutedNow ? Math.min(0.08, 0.02 + speedVal * 0.0008) : 0;
      engineGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(60 + speedVal * 1.2, audioCtx.currentTime, 0.08);
    };
    const sfxCoin = () => {
      if (!audioCtx || mutedRef.current) return;
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(880, audioCtx.currentTime);
      o.frequency.exponentialRampToValueAtTime(1600, audioCtx.currentTime + 0.08);
      g.gain.setValueAtTime(0.08, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.18);
    };
    const sfxCrash = () => {
      if (!audioCtx || mutedRef.current) return;
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.type = "square"; o.frequency.setValueAtTime(120, audioCtx.currentTime);
      o.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.2);
      g.gain.setValueAtTime(0.12, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.25);
    };

    const resetDriveFrame = (allTiles: boolean) => {
      driveYaw = 0;
      driveOffset.set(0, 0, 0);
      driveRoot.rotation.y = 0;
      driveRoot.position.set(0, 0, 0);
      showTiles(districtIndex, allTiles);
      placeTiles(0);
      cameraGoal(13.5, 5.2, playerX * 0.45, 26);
      camPos.copy(camGoal);
      camLook.copy(lookGoal);
    };
    const placeTrafficAhead = () => {
      for (let li = 0; li < laneCars.length; li++) {
        let n = 0;
        laneCars[li].forEach((c) => {
          c.active = n < GAME.activePerLane;
          c.g.visible = c.active;
          c.speed = c.baseSpeed;
          if (c.active) { c.g.position.set(CFG.lanes[li].x, 0, -85 - n * 90); n++; }
        });
      }
    };
    const resetGame = () => {
      gameSpeed = 0; scrollZ = 0; playerX = 0; playerVX = 0; steerInput = 0;
      score = 0; coinCount = 0; dist = 0; lives = GAME.lives; nitro = 100; combo = 1; comboT = 0;
      hitCooldown = 0; nitroLocked = false; shake = 0; hitFlash = 0; collisionT = 0; hudAccum = 0;
      streetMode = "main"; turnStartX = 0; turnStartYaw = 0; turnPhaseT = 0; alignDelta = 0; streetBannerT = 0; districtIndex = 0; promptSide = 0;
      buildTraffic(DISTRICTS[0]);
      setCollision(false); setStreetBanner(null); setStreetPrompt(0);
      player.position.set(0, 0, 8); player.rotation.set(0, 0, 0);
      flameL.material.opacity = 0; flameR.material.opacity = 0; (underGlow.material as THREE.MeshBasicMaterial).opacity = 0;
      resetCoins(); syncCoins(0);
      sparks.length = 0; updateSparks(0);
      resetDriveFrame(true);
      placeTrafficAhead();
      if (hitRef.current) hitRef.current.style.opacity = "0";
      setHud({ score: 0, coins: 0, dist: 0, speed: 0, lives: GAME.lives, nitro: 100, combo: 1 });
    };

    const setIdleScene = () => {
      mode = "idle"; pausedGame = false; promptSide = 0; setStreetPrompt(0); setPaused(false);
      player.visible = false; coinMesh.visible = false; coinGlow.visible = false; sparkPoints.visible = false; streaks.visible = false;
      resetDriveFrame(false);
      for (let li=0; li<CFG.lanes.length; li++) {
        const lane = CFG.lanes[li]; const n = lane.kinds.length;
        laneCars[li].forEach((c, i) => { c.active = true; c.g.visible = true; c.speed = c.baseSpeed; c.g.position.z = Z_MAX - (i + 0.0) * (LOOP / n); c.g.position.x = lane.x; });
      }
      resetCoins(); sparks.length = 0; updateSparks(0);
      setEngine(false, 0);
      phaseRef.current = "idle"; setPhase("idle");
    };

    const startGame = () => {
      ensureAudio();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      resetGame();
      mode = "playing"; pausedGame = false; setPaused(false);
      player.visible = true; coinMesh.visible = true; coinGlow.visible = true; sparkPoints.visible = true; streaks.visible = true;
      showTiles(districtIndex, true);
      clearInputs();
      phaseRef.current = "playing"; setPhase("playing");
    };
    const endGame = () => {
      mode = "over"; pausedGame = false; setPaused(false);
      setEngine(false, 0);
      phaseRef.current = "over"; setPhase("over");
      const prevBest = +(localStorage.getItem("cityfooter:best") || 0) || 0;
      const nb = Math.max(prevBest, Math.floor(score));
      try { localStorage.setItem("cityfooter:best", String(nb)); } catch {}
      setBest(nb);
    };
    const exitToIdle = () => { setIdleScene(); };
    const togglePause = () => {
      if (phaseRef.current !== "playing") return;
      pausedGame = !pausedGame; setPaused(pausedGame);
      if (pausedGame) setEngine(false, 0);
    };
    const toggleMute = () => { const m = !mutedRef.current; mutedRef.current = m; setMuted(m); if (m) setEngine(false,0); };

    actions.current = { start: startGame, exit: exitToIdle, togglePause, toggleMute };

    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== "playing") return;
      const k = e.key.toLowerCase();
      if (["arrowleft","arrowright","arrowup","arrowdown"," ","a","d","w","s","p","m","escape"].includes(k) || e.key === "Shift") e.preventDefault();
      if (k === "escape") { exitToIdle(); return; }
      if (k === "p") { togglePause(); return; }
      if (k === "m") { toggleMute(); return; }
      if (pausedGame) return;
      if (k === "arrowleft" || k === "a") keysDown.left = true;
      if (k === "arrowright" || k === "d") keysDown.right = true;
      if (k === "arrowup" || k === "w" || k === " " || k === "shift") keysDown.up = true;
      if (k === "arrowdown" || k === "s") keysDown.down = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") keysDown.left = false;
      if (k === "arrowright" || k === "d") keysDown.right = false;
      if (k === "arrowup" || k === "w" || k === " " || k === "shift") keysDown.up = false;
      if (k === "arrowdown" || k === "s") keysDown.down = false;
    };
    const onBlur = () => { if (phaseRef.current === "playing" && !pausedGame) { pausedGame = true; setPaused(true); setEngine(false,0); } clearInputs(); };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    // touch controls
    const onTouchStart = (e: TouchEvent) => {
      if (phaseRef.current !== "playing" || pausedGame) return;
      for (const t of Array.from(e.changedTouches)) {
        const r = host.getBoundingClientRect();
        const x = (t.clientX - r.left) / r.width;
        if (x < 0.33) touchState.left = true;
        else if (x > 0.66) touchState.right = true;
        else touchState.nitro = true;
      }
    };
    const onTouchEnd = () => { touchState.left = touchState.right = touchState.nitro = false; };
    host.addEventListener("touchstart", onTouchStart, { passive: true });
    host.addEventListener("touchend", onTouchEnd, { passive: true });
    host.addEventListener("touchcancel", onTouchEnd, { passive: true });

    const onControlDown = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-cf-control]") as HTMLElement | null;
      const key = el?.dataset.cfControl as ControlKey | undefined;
      if (key === "left" || key === "right" || key === "nitro") { e.preventDefault(); controlState[key] = true; }
    };
    const onControlUp = () => { controlState.left = controlState.right = controlState.nitro = false; };
    host.addEventListener("pointerdown", onControlDown);
    window.addEventListener("pointerup", onControlUp);
    window.addEventListener("pointercancel", onControlUp);

    const renderOnce = (t: number, dt = 1 / 60) => {
      const frameDt = dt || 1 / 60;
      const pk = 1 - Math.exp(-2.5 * frameDt);
      pointer.sx += (pointer.x - pointer.sx) * pk;
      pointer.sy += (pointer.y - pointer.sy) * pk;
      if (mode === "playing") {
        const kPos = 1 - Math.exp(-5 * frameDt);
        const kLook = 1 - Math.exp(-7 * frameDt);
        const turnArc = streetMode === "turningIn"
          ? Math.sin(smoothstep(turnPhaseT / GAME.turnDuration) * Math.PI)
          : 0;
        cameraGoal(13.5 + turnArc * 4.5, 5.2 + turnArc * 1.8, playerX * 0.45 + turnSide * turnArc * 2.2, 26 + turnArc * 6);
        camPos.lerp(camGoal, kPos);
        camLook.lerp(lookGoal, kLook);
        camera.position.copy(camPos);
        camera.lookAt(camLook);
        const targetFov = ((keysDown.up || touchState.nitro || controlState.nitro) && !nitroLocked && nitro > 0) ? 52 : 46;
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-4 * frameDt));
        camera.updateProjectionMatrix();
        if (shake > 0) {
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake * 0.5;
          shake *= Math.exp(-8 * frameDt);
          if (shake < 0.01) shake = 0;
        }
      } else {
        camera.position.set(
          Math.sin(t * CFG.cameraDrift) * 1.4 + pointer.sx * 2.4,
          6.2 - pointer.sy * 0.6,
          38
        );
        camera.lookAt(lookTarget);
        if (camera.fov !== (camera.aspect < 1.4 ? 58 : camera.aspect < 2.4 ? 46 : 38)) {
          const baseFov = camera.aspect < 1.4 ? 58 : camera.aspect < 2.4 ? 46 : 38;
          camera.fov += (baseFov - camera.fov) * 0.1; camera.updateProjectionMatrix();
        }
      }
      if (night) beaconMat.opacity = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6));
      const sigPhase = getSignalPhase(t);
      signalLights.red.color.setHex(sigPhase === 0 ? 0xff3b30 : 0x3a1414);
      signalLights.amber.color.setHex(sigPhase === 1 ? 0xffb326 : 0x3a2a10);
      signalLights.green.color.setHex(sigPhase === 2 ? 0x38e06a : 0x12331c);
      if (night) {
        (["red", "amber", "green"] as const).forEach((key, idx) => {
          for (const sp of signalGlows[key]) sp.material.opacity = idx === sigPhase ? 0.85 : 0;
        });
      }
      renderer.render(scene, camera);
    };

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      const a = w / h;
      camera.aspect = a;
      const baseFov = a < 1.4 ? 58 : a < 2.4 ? 46 : 38;
      if (mode !== "playing") camera.fov = baseFov;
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

      if (mode === "idle") {
        // EXACT original ambient behavior
        for (const c of cars) {
          c.g.position.z += c.dir * c.speed * dt;
          if (c.dir === -1 && c.g.position.z < Z_MIN) c.g.position.z += LOOP;
          if (c.dir === 1 && c.g.position.z > Z_MAX) c.g.position.z -= LOOP;
        }
        renderOnce(elapsed, dt);
        return;
      }

      if (mode === "playing" && !pausedGame) {
        // input
        const left = keysDown.left || touchState.left || controlState.left;
        const right = keysDown.right || touchState.right || controlState.right;
        const nitroBtn = keysDown.up || touchState.nitro || controlState.nitro;
        const brake = keysDown.down;

        const accel = brake ? -32 : 12;
        gameSpeed = Math.max(GAME.minSpeed, Math.min(GAME.maxSpeed, gameSpeed + accel * dt));
        const nitroActive = nitroBtn && !nitroLocked && nitro > 0;
        if (nitroActive) { gameSpeed = Math.min(GAME.nitroSpeed, gameSpeed + 20 * dt); nitro = Math.max(0, nitro - 22 * dt); if (nitro <= 0) nitroLocked = true; }
        else { nitro = Math.min(100, nitro + 14 * dt); if (nitro > 25) nitroLocked = false; }
        if (brake) gameSpeed = Math.max(GAME.minSpeed, gameSpeed - 22 * dt);

        const frameWrapZ = ((scrollZ % TILE_LEN) + TILE_LEN) % TILE_LEN;
        if (streetMode === "main") {
          const desiredSteer = (right ? 1 : 0) - (left ? 1 : 0);
          steerInput += (desiredSteer - steerInput) * (1 - Math.exp(-GAME.steerInputRate * dt));
          const opening = sideOpeningAt(frameWrapZ, player.position.z);
          const approaching = opening !== null && opening.dz > -28 && opening.dz < 6;
          const assistSide: -1 | 0 | 1 = opening && approaching
            ? (desiredSteer < 0 && opening.sr.left ? -1 : desiredSteer > 0 && opening.sr.right ? 1 : 0)
            : 0;
          const assistBoost = opening && assistSide
            ? assistSide * 2.6 * Math.max(0, 1 - Math.abs(opening.dz) / 28)
            : 0;
          const targetVX = steerInput * GAME.steerSpeed * (assistSide ? 1.28 : 1) + assistBoost;
          playerVX += (targetVX - playerVX) * (1 - Math.exp(-GAME.steerResponse * dt));
          const boundL = opening && approaching && opening.sr.left ? 8.6 : GAME.laneBound;
          const boundR = opening && approaching && opening.sr.right ? 8.6 : GAME.laneBound;
          const rawX = playerX + playerVX * dt;
          const clampedX = Math.max(-boundL, Math.min(boundR, rawX));
          const excess = rawX - clampedX;
          playerX = clampedX + excess * Math.exp(-16 * dt);
          if (Math.abs(excess) > 0.001) playerVX *= 0.4;
          if (desiredSteer === 0) playerX += (0 - playerX) * (1 - Math.exp(-1.8 * dt));
          const side = Math.abs(playerX) > 3.2 ? Math.sign(playerX) : 0;
          const roadLabel = side < 0 ? opening?.sr.left : side > 0 ? opening?.sr.right : null;
          const committed = side !== 0 && assistSide === side && (desiredSteer === side || playerX * playerVX > 0);
          if (committed && roadLabel && opening && opening.dz > -20 && opening.dz < 6) {
            streetMode = "turningIn";
            turnSide = side as -1 | 1;
            turnStartX = playerX;
            turnStartYaw = player.rotation.y;
            turnPhaseT = 0;
            alignDelta = -opening.dz;
            playerVX = 0;
            setStreetBanner(roadLabel);
            promptSide = 0; setStreetPrompt(0);
            streetBannerT = 2.4;
            score += 200;
          }
          player.position.x = playerX;
          const lean = playerVX / GAME.steerSpeed;
          player.rotation.z = -lean * 0.28;
          player.rotation.y = -lean * 0.065;
          const nextPrompt: -1 | 0 | 1 | 2 = opening && approaching
            ? (opening.sr.left && opening.sr.right ? 2 : opening.sr.left ? -1 : opening.sr.right ? 1 : 0)
            : 0;
          if (nextPrompt !== promptSide) { promptSide = nextPrompt; setStreetPrompt(nextPrompt); }
        } else {
          turnPhaseT += dt;
          const p = smoothstep(Math.min(1, turnPhaseT / GAME.turnDuration));
          player.position.x = turnStartX + (turnSide * 12 - turnStartX) * p;
          player.position.z = 8 + Math.sin(p * Math.PI) * 1.4 * turnSide;
          const targetYaw = -turnSide * (Math.PI / 2);
          player.rotation.y = turnStartYaw + (targetYaw - turnStartYaw) * p;
          player.rotation.z = -turnSide * 0.22 * Math.sin(p * Math.PI);
          if (Math.abs(alignDelta) > 0.01) {
            const step = alignDelta * (1 - Math.exp(-22 * dt));
            scrollZ += step;
            alignDelta -= step;
          }
          if (turnPhaseT >= GAME.turnDuration) {
            const dYaw = -turnSide * Math.PI / 2;
            const b = rotateXZ(turnSide * 20, 8, driveYaw);
            driveOffset.x += b.x; driveOffset.z += b.z;
            driveYaw += dYaw;
            driveRoot.rotation.y = driveYaw;
            driveRoot.position.copy(driveOffset);
            districtIndex = (districtIndex + 1) % DISTRICTS.length;
            const nextD = DISTRICTS[districtIndex];
            showTiles(districtIndex, true);
            scrollZ = 0;
            placeTiles(0);
            buildTraffic(nextD);
            playerX = 0; playerVX = 0; steerInput = 0; alignDelta = 0;
            player.position.set(0, 0, 8);
            player.rotation.set(0, 0, 0);
            streetMode = "main";
            hitCooldown = 1.4;
            score += 300;
            resetCoins(); syncCoins(elapsed);
            placeTrafficAhead();
            sparks.length = 0; updateSparks(0);
            setStreetBanner(`${nextD.name} · ${nextD.district}`);
            streetBannerT = 3;
          }
        }
        for (const w of bikeWheels) w.rotation.x -= gameSpeed * dt / 0.46;
        (flameL.material as THREE.SpriteMaterial).opacity = nitroActive ? 0.9 : 0;
        (flameR.material as THREE.SpriteMaterial).opacity = nitroActive ? 0.9 : 0;
        (underGlow.material as THREE.MeshBasicMaterial).opacity = nitroActive ? 0.35 : 0.08;

        // scroll world
        if (streetMode === "main") scrollZ += gameSpeed * dt;
        const wrapZ = ((scrollZ % TILE_LEN) + TILE_LEN) % TILE_LEN;
        placeTiles(wrapZ);

        // traffic: keep safe spacing, obey the signal, recycle cleanly
        const sigPhase = getSignalPhase(elapsed);
        const signalZ0 = DISTRICTS[districtIndex].sideRoads.find((sr) => sr.signal)?.z ?? 20 - GATE_STEP;
        const signalBaseZ = signalZ0 + 8 + wrapZ;
        for (let li=0; li<laneCars.length; li++) {
          const lane = laneCars[li].filter((c) => c.active);
          for (const c of laneCars[li]) c.g.visible = c.active;
          if (!lane.length) continue;
          lane.sort((a, b) => b.g.position.z - a.g.position.z);
          const v = lane[0].dir * lane[0].speed * GAME.trafficScale + gameSpeed;
          for (let idx = 0; idx < lane.length; idx++) {
            const c = lane[idx];
            const front = lane[idx - 1];
            let limit = Infinity;
            if (front) limit = front.g.position.z - (front.halfZ + c.halfZ + 14);
            let sigZ = signalBaseZ;
            while (sigZ < c.g.position.z) sigZ += TILE_LEN;
            while (sigZ - TILE_LEN >= c.g.position.z) sigZ -= TILE_LEN;
            const stopZ = sigZ - c.halfZ - 2.5;
            const distToSig = stopZ - c.g.position.z;
            if (sigPhase === 0 && distToSig > -2 && distToSig < 55) limit = Math.min(limit, stopZ);
            else if (sigPhase === 1 && distToSig > -2 && distToSig < 30) limit = Math.min(limit, c.g.position.z + v * 0.25 * dt);
            c.g.position.z = Math.min(c.g.position.z + v * dt, limit);
          }
          let farthest = -70;
          for (const c of lane) if (c.g.position.z < farthest) farthest = c.g.position.z;
          for (const c of lane) {
            if (c.g.position.z > 40) {
              c.g.position.z = farthest - (GAME.spawnGap + rand() * 40);
              farthest = c.g.position.z;
            }
          }
        }

        // coins
        for (const coin of coins) {
          if (!coin.active) continue;
          coin.z += gameSpeed * dt;
          if (coin.z > 30) { coin.active = false; }
          // pickup
          const dz = coin.z - player.position.z;
          const dx = coin.x - playerX;
          if (streetMode === "main" && Math.abs(dz) < 2.4 && Math.abs(dx) < 2.2) {
            coin.active = false;
            coinCount += 1;
            score += 100 * combo;
            combo = Math.min(5, combo + 1);
            comboT = 1.4;
            nitro = Math.min(100, nitro + 6);
            emitSparks(coin.x, 1.2, coin.z, 14);
            sfxCoin();
          }
        }
        // respawn coins when few remain
        let activeCoins = 0; for (const c of coins) if (c.active) activeCoins++;
        if (activeCoins < 18) spawnCoinWave(-220 - rand() * 60);
        // cleanup old inactive
        if (coins.length > COIN_COUNT) {
          for (let i = coins.length - 1; i >= 0 && coins.length > COIN_COUNT; i--) if (!coins[i].active) coins.splice(i, 1);
        }
        syncCoins(elapsed);

        // combo decay
        comboT -= dt; if (comboT <= 0) { comboT = 0; combo = 1; }

        // collisions
        if (hitCooldown > 0) hitCooldown -= dt;
        if (hitCooldown <= 0 && streetMode === "main") {
          for (const c of cars) {
            if (!c.active) continue;
            const dz = Math.abs(c.g.position.z - player.position.z);
            const dx = Math.abs(c.g.position.x - playerX);
            if (dz < (c.halfZ * 0.75 + 1.3) && dx < (c.halfX * 0.8 + 0.75)) {
              lives -= 1; hitCooldown = GAME.hitCooldown; shake = 0.8; hitFlash = 1; collisionT = 1.4; setCollision(true);
              emitSparks(playerX, 0.8, player.position.z, 24);
              sfxCrash();
              if (lives <= 0) { endGame(); }
              break;
            }
          }
        }

        // scoring / distance
        dist += gameSpeed * dt;
        score += gameSpeed * dt * 0.8;
        setEngine(true, gameSpeed);
        updateSparks(dt);
        updateStreaks(gameSpeed, dt);

        // hud throttle
        hudAccum += dt;
        if (hudAccum > 0.1) {
          hudAccum = 0;
          setHud({ score: Math.floor(score), coins: coinCount, dist: Math.floor(dist), speed: Math.floor(gameSpeed * 3), lives, nitro: Math.floor(nitro), combo: Math.max(1, Math.round(combo)) });
        }
      } else {
        setEngine(false, 0);
      }

      // hit flash fade
      if (hitFlash > 0) { hitFlash = Math.max(0, hitFlash - dt * 2.5); }
      if (hitRef.current) hitRef.current.style.opacity = String(hitFlash * 0.35);
      if (collisionT > 0) {
        collisionT -= dt;
        if (collisionT <= 0) setCollision(false);
      }
      if (streetBannerT > 0) {
        streetBannerT -= dt;
        if (streetBannerT <= 0) setStreetBanner(null);
      }

      renderOnce(elapsed, dt);
    };

    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) { last = performance.now(); }
        else if (phaseRef.current === "playing" && !pausedGame) { pausedGame = true; setPaused(true); setEngine(false,0); }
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
      host.removeEventListener("touchstart", onTouchStart);
      host.removeEventListener("touchend", onTouchEnd);
      host.removeEventListener("touchcancel", onTouchEnd);
      host.removeEventListener("pointerdown", onControlDown);
      window.removeEventListener("pointerup", onControlUp);
      window.removeEventListener("pointercancel", onControlUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      try { if (engineOsc) engineOsc.stop(); } catch {}
      try { if (audioCtx) audioCtx.close(); } catch {}
      actions.current = null;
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
      className={`cf-root ${className || ""}`}
      data-mode={theme}
      style={{ position: "relative", width: "100%", height, overflow: "hidden", background: night ? "#000" : "#e4edf3", userSelect: "none", WebkitUserSelect: "none", touchAction: phase === "playing" ? "none" : "pan-y" }}
    >
      {/* top fade into footer content + soft side vignette */}
      <div
        aria-hidden="true"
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

      {phase === "idle" && (
        <div className="cf-idle" aria-hidden={false}>
          <button className="cf-drive" onClick={() => actions.current?.start()} aria-label="Drive">
            <span className="cf-drive-dot" /> DRIVE
          </button>
          <div className="cf-hint">LEFT / RIGHT or A / D to steer into side streets | SPACE nitro | ESC exit</div>
          <div className="cf-address">{personal.street}</div>
        </div>
      )}

      {phase === "playing" && (
        <div className="cf-hud" aria-live="polite">
          <div className="cf-hud-left">
            <div className="cf-stat"><span className="cf-k">SCORE</span><span className="cf-v">{hud.score}</span></div>
            <div className="cf-stat"><span className="cf-k">COINS</span><span className="cf-v">{hud.coins}</span></div>
            <div className="cf-stat"><span className="cf-k">DIST</span><span className="cf-v">{hud.dist}m</span></div>
          </div>
          <div className="cf-hud-right">
            <div className="cf-stat"><span className="cf-k">SPEED</span><span className="cf-v">{hud.speed}</span></div>
            <div className="cf-stat"><span className="cf-k">LIVES</span><span className="cf-v cf-lives">{Array.from({ length: GAME.lives }, (_, i) => <span key={i} className={i < hud.lives ? "cf-life cf-life-on" : "cf-life"} />)}</span></div>
            <div className="cf-nitro"><span className="cf-k">NITRO</span><div className="cf-nitro-track"><div className="cf-nitro-bar" style={{ width: `${hud.nitro}%` }} /></div></div>
          </div>
          <div className="cf-top-actions">
            <button className="cf-mini" onClick={() => actions.current?.toggleMute()} aria-label="Mute">{muted ? "SND OFF" : "SND"}</button>
            <button className="cf-mini" onClick={() => actions.current?.togglePause()} aria-label="Pause">{paused ? "RESUME" : "PAUSE"}</button>
            <button className="cf-mini" onClick={() => actions.current?.exit()} aria-label="Exit">ESC</button>
          </div>
          <div className="cf-controls">
            <button className="cf-ctrl" data-cf-control="left" aria-label="Steer left">&#9664; LEFT</button>
            <button className="cf-ctrl cf-ctrl-nitro" data-cf-control="nitro" aria-label="Nitro">NITRO</button>
            <button className="cf-ctrl" data-cf-control="right" aria-label="Steer right">RIGHT &#9654;</button>
          </div>
          {streetPrompt !== 0 && !streetBanner && !paused && (
            <div className="cf-street-prompt">
              {streetPrompt === 2 ? "◀ LEFT STREET  /  RIGHT STREET ▶" : streetPrompt === -1 ? "◀ HOLD LEFT FOR STREET" : "HOLD RIGHT FOR STREET ▶"}
            </div>
          )}
          {collision && <div className="cf-collision"><div className="cf-collision-title">COLLISION</div><div className="cf-collision-sub">-1 LIFE</div></div>}
          {streetBanner && <div className="cf-street-banner"><span>TURNED ONTO</span><strong>{streetBanner}</strong></div>}
          {paused && <div className="cf-paused"><div className="cf-paused-card">PAUSED<div className="cf-paused-sub">press P to resume | esc to exit</div></div></div>}
        </div>
      )}

      {phase === "over" && (
        <div className="cf-over">
          <div className="cf-over-card">
            <div className="cf-over-title">RUN OVER</div>
            <div className="cf-over-stats">
              <div><span className="cf-k">SCORE</span><div className="cf-v">{hud.score}</div></div>
              <div><span className="cf-k">COINS</span><div className="cf-v">{hud.coins}</div></div>
              <div><span className="cf-k">DIST</span><div className="cf-v">{hud.dist}m</div></div>
              <div><span className="cf-k">BEST</span><div className="cf-v">{best}</div></div>
            </div>
            <div className="cf-over-actions">
              <button className="cf-drive" onClick={() => actions.current?.start()}>Play again</button>
              <button className="cf-mini cf-mini-solid" onClick={() => actions.current?.exit()}>Exit</button>
            </div>
          </div>
        </div>
      )}

      <div ref={hitRef} className="cf-hit" style={{ opacity: 0 }} />

      <style>{`
        .cf-root { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
        .cf-idle { position:absolute; inset:0; z-index:5; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; padding-bottom: clamp(18px, 4vw, 44px); pointer-events:none; }
        .cf-drive { pointer-events:auto; display:inline-flex; align-items:center; gap:10px; padding:10px 20px; border-radius:999px; border:1px solid rgba(255,210,120,.55); background:rgba(0,0,0,.45); color:#f6e7c8; font-size:12px; letter-spacing:.22em; text-transform:uppercase; cursor:pointer; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); box-shadow:0 0 0 1px rgba(255,200,90,.12), 0 10px 30px rgba(0,0,0,.35); transition:transform .18s ease, background .18s ease, border-color .18s ease; }
        .cf-drive:hover { transform:translateY(-1px); background:rgba(20,16,8,.62); border-color:rgba(255,220,140,.85); }
        .cf-drive:active { transform:translateY(0); }
        .cf-drive-dot { width:7px; height:7px; border-radius:50%; background:#ffd36a; box-shadow:0 0 12px #ffcc55; }
        .cf-hint { margin-top:10px; font-size:10px; letter-spacing:.14em; color:rgba(235,235,235,.62); text-shadow:0 1px 8px rgba(0,0,0,.8); }
        .cf-address { margin-top:6px; font-size:10px; letter-spacing:.14em; color:rgba(255,211,106,.8); text-shadow:0 1px 8px rgba(0,0,0,.85); }
        .cf-collision { position:absolute; left:50%; top:44%; transform:translate(-50%,-50%); z-index:7; padding:14px 28px; border-radius:14px; border:1px solid rgba(255,90,70,.75); background:rgba(60,8,8,.78); box-shadow:0 0 40px rgba(255,60,40,.45); text-align:center; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
        .cf-collision-title { font-size:24px; font-weight:700; letter-spacing:.24em; color:#ffdfd8; text-shadow:0 0 18px rgba(255,80,60,.8); }
        .cf-collision-sub { margin-top:6px; font-size:10px; letter-spacing:.18em; color:#ff9a8a; }
        .cf-street-banner { position:absolute; left:50%; top:15%; transform:translateX(-50%); z-index:9; padding:10px 22px; border-radius:12px; border:1px solid rgba(255,211,106,.7); background:rgba(18,24,32,.84); text-align:center; pointer-events:none; backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); white-space:nowrap; }
        .cf-street-banner span { display:block; font-size:9px; letter-spacing:.24em; color:#ffd36a; }
        .cf-street-banner strong { display:block; margin-top:4px; font-size:13px; letter-spacing:.1em; color:#f6f8fb; }
        .cf-street-prompt { position:absolute; left:50%; bottom:76px; transform:translateX(-50%); z-index:7; padding:7px 16px; border-radius:999px; border:1px solid rgba(255,211,106,.45); background:rgba(10,16,22,.66); color:#ffe3a8; font-size:10px; letter-spacing:.16em; white-space:nowrap; pointer-events:none; backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); animation:cf-prompt-in .2s ease; }
        @keyframes cf-prompt-in { from { opacity:0; transform:translate(-50%,6px); } to { opacity:1; transform:translate(-50%,0); } }
        .cf-hud { position:absolute; inset:0; z-index:6; pointer-events:none; color:#f3efe6; }
        .cf-hud-left { position:absolute; top:14px; left:14px; display:flex; gap:14px; align-items:flex-start; }
        .cf-hud-right { position:absolute; top:14px; right:14px; display:flex; gap:14px; align-items:flex-start; justify-content:flex-end; }
        .cf-stat { background:rgba(0,0,0,.42); border:1px solid rgba(255,255,255,.1); padding:8px 10px; border-radius:10px; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); min-width:64px; }
        .cf-k { display:block; font-size:9px; letter-spacing:.16em; color:rgba(255,255,255,.62); margin-bottom:4px; }
        .cf-v { display:block; font-size:16px; line-height:1; font-variant-numeric: tabular-nums; color:#fff8e8; text-shadow:0 1px 10px rgba(0,0,0,.5); }
        .cf-lives { display:flex; gap:4px; align-items:center; min-height:16px; }
        .cf-life { width:8px; height:8px; border-radius:50%; background:rgba(255,255,255,.18); }
        .cf-life-on { background:#ffcf6a; box-shadow:0 0 8px rgba(255,207,106,.7); }
        .cf-nitro { background:rgba(0,0,0,.42); border:1px solid rgba(255,255,255,.1); padding:8px 10px; border-radius:10px; backdrop-filter: blur(8px); min-width:140px; }
        .cf-nitro-track { width:100%; height:6px; background:rgba(255,255,255,.12); border-radius:999px; overflow:hidden; }
        .cf-nitro-bar { height:100%; background:linear-gradient(90deg,#ffd36a,#ff9a3c); box-shadow:0 0 12px rgba(255,180,70,.7); }
        .cf-top-actions { position:absolute; left:50%; top:12px; transform:translateX(-50%); display:flex; gap:8px; pointer-events:auto; }
        .cf-controls { position:absolute; left:50%; bottom:14px; transform:translateX(-50%); display:flex; gap:10px; pointer-events:auto; }
        .cf-ctrl { pointer-events:auto; min-width:92px; padding:12px 16px; border-radius:12px; border:1px solid rgba(255,255,255,.18); background:rgba(0,0,0,.48); color:#fff8e8; font-size:11px; letter-spacing:.16em; cursor:pointer; touch-action:none; user-select:none; -webkit-user-select:none; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
        .cf-ctrl:active { background:rgba(255,210,120,.28); border-color:rgba(255,210,120,.6); }
        .cf-ctrl-nitro { border-color:rgba(255,180,70,.45); color:#ffdca0; }
        .cf-mini { pointer-events:auto; background:rgba(0,0,0,.42); color:#f1efe8; border:1px solid rgba(255,255,255,.14); border-radius:999px; padding:7px 10px; font-size:9px; letter-spacing:.14em; cursor:pointer; backdrop-filter: blur(8px); }
        .cf-mini:hover { background:rgba(0,0,0,.62); }
        .cf-mini-solid { background:rgba(255,255,255,.08); }
        .cf-paused, .cf-over { position:absolute; inset:0; z-index:8; display:flex; align-items:center; justify-content:center; background:linear-gradient(to bottom, rgba(0,0,0,.12), rgba(0,0,0,.35)); }
        .cf-paused-card, .cf-over-card { background:rgba(0,0,0,.58); border:1px solid rgba(255,255,255,.14); color:#fff7e6; padding:24px 28px; border-radius:16px; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); text-align:center; box-shadow:0 20px 60px rgba(0,0,0,.45); }
        .cf-paused-card { font-size:22px; letter-spacing:.28em; }
        .cf-paused-sub { margin-top:10px; font-size:10px; letter-spacing:.14em; color:rgba(255,255,255,.68); }
        .cf-over-title { font-size:28px; letter-spacing:.24em; margin-bottom:16px; color:#ffe1a0; }
        .cf-over-stats { display:grid; grid-template-columns:repeat(4,minmax(54px,1fr)); gap:14px; margin:10px 0 18px; }
        .cf-over-actions { display:flex; gap:10px; justify-content:center; align-items:center; pointer-events:auto; }
        @media (max-width: 700px) {
          .cf-hud-left, .cf-hud-right { gap:8px; }
          .cf-stat { padding:6px 8px; min-width:54px; }
          .cf-v { font-size:13px; }
          .cf-nitro { min-width:100px; }
          .cf-over-stats { grid-template-columns:repeat(2,minmax(54px,1fr)); }
          .cf-top-actions { top:auto; bottom:88px; }
          .cf-collision-title { font-size:18px; }
          .cf-controls { gap:8px; bottom:12px; }
          .cf-ctrl { min-width:80px; padding:10px 12px; font-size:10px; }
          .cf-hint { font-size:9px; padding:0 12px; text-align:center; }
        }
        .cf-hit { position:absolute; inset:0; z-index:7; background:radial-gradient(ellipse at center, rgba(255,70,50,0.35), rgba(255,0,0,0.12) 45%, rgba(0,0,0,0) 75%); pointer-events:none; transition:opacity .08s linear; }
      `}</style>
    </div>
  );
}
