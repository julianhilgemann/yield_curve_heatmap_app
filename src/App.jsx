import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import * as d3 from "d3";
import Slider from "rc-slider";
import "rc-slider/assets/index.css";
import Plot from "react-plotly.js";
import { alpha, color, font, mixHex, rgba } from "../design-system/tokens.mjs";
import { Credit, CupIcon, Dialog, DownloadIcon, Group, Nav, Segmented, Switch } from "./shell";
import "./shell.css";
import "./heatmap.css";

const SITE_URL = "https://julianhilgemann.com/start/?utm_source=github&utm_medium=referral&utm_campaign=heatmapp&utm_content=app";
const REPO_URL = "https://github.com/julianhilgemann/yield_curve_heatmap_app";

// The canvas and Plotly cannot read CSS variables, so they take the tokens themselves.
const FONT = font.sans.join(", ");
const LINE = rgba(color.contrast, alpha.line.DEFAULT);
const LINE_STRONG = rgba(color.contrast, alpha.line.strong);
// Plotly's 3D axes ignore opacity, so their hairline is mixed into the surface.
const LINE_3D = mixHex(color.surface, color.contrast, alpha.line.strong);
const PHONE = "(max-width: 768px)";

// ── Bundesbank API ────────────────────────────────────────────────────────────

const ALL_MATS = Array.from({ length: 30 }, (_, i) => i + 1);
const BB_BASE = "https://api.statistiken.bundesbank.de/rest/data/BBSIS";

function getBBKey(m) {
  return `M.I.ZST.ZI.EUR.S1311.B.A604.R${String(m).padStart(2, "0")}XX.R.A.A._Z._Z.A`;
}

async function fetchMatCSV(m, s, e) {
  const url = `${BB_BASE}/${getBBKey(m)}?startPeriod=${s}&endPeriod=${e}&format=csv&lang=en`;
  const r = await fetch(url, {
    headers: { Accept: "text/csv" },
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

function parseCSV(txt, m) {
  return txt
    .split("\n")
    .filter((l) => /^\d{4}-\d{2}/.test(l.trim()))
    .flatMap((line) => {
      const delim = line.includes(";") ? ";" : ",";
      const parts = line.split(delim);
      const date = parts[0]?.trim();
      const value = parseFloat((parts[1] || "").trim().replace(",", "."));
      return date && !isNaN(value) ? [{ date, maturity: m, value }] : [];
    });
}

// ── Synthetic Data (Nelson-Siegel + ECB rate model) ───────────────────────────

function makeSynthData(sy, ey) {
  const recs = [];

  function ecb(y, m) {
    const t = y + m / 12;
    if (t < 2003) return 3.5 + Math.sin((t - 2000) * 1.5) * 0.7;
    if (t < 2006) return 2.0 + (t - 2003) * 0.4;
    if (t < 2008.5) return 3.2 + (t - 2006) * 0.45;
    if (t < 2009.5) return Math.max(0.25, 4.4 - (t - 2008.5) * 4.2);
    if (t < 2011) return 0.25;
    if (t < 2012) return 0.25 + (t - 2011) * 1.25;
    if (t < 2013.5) return Math.max(0.25, 1.5 - (t - 2012) * 0.83);
    if (t < 2015.5) return Math.max(0.05, 0.25 - (t - 2013.5) * 0.1);
    if (t < 2022) return -0.5;
    if (t < 2023.5) return -0.5 + (t - 2022) * 3.3;
    return Math.max(3.5, 4.5 - (t - 2023.5) * 0.55);
  }

  for (let y = sy; y <= ey; y++) {
    const mmax = y === ey ? new Date().getMonth() + 1 : 12;
    for (let m = 0; m < mmax; m++) {
      const date = `${y}-${String(m + 1).padStart(2, "0")}`;
      const b = ecb(y, m);
      for (const mat of ALL_MATS) {
        const λ = 2.5, tau = mat / λ;
        const f1 = (1 - Math.exp(-tau)) / tau;
        const f2 = f1 - Math.exp(-tau);
        const β0 = b + 1.8;
        const β1 = -(b > 0.5 ? 1.3 : 2.2);
        const β2 = 0.9;
        const val = Math.max(-1.5, β0 + β1 * f1 + β2 * f2);
        recs.push({ date, maturity: mat, value: parseFloat(val.toFixed(3)) });
      }
    }
  }
  return recs;
}

// ── Color Palettes ────────────────────────────────────────────────────────────

// Custom interpolators using d3.scaleSequential / d3.piecewiseLinear approach
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpColor(c0, c1, t) {
  return `rgb(${Math.round(lerp(c0[0], c1[0], t))},${Math.round(lerp(c0[1], c1[1], t))},${Math.round(lerp(c0[2], c1[2], t))})`;
}
function piecewise(stops) {
  // stops: [[t, [r,g,b]], ...]
  return (t) => {
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i];
      const [t1, c1] = stops[i + 1];
      if (t <= t1) {
        const f = (t - t0) / (t1 - t0 || 1);
        return lerpColor(c0, c1, Math.max(0, Math.min(1, f)));
      }
    }
    return lerpColor(stops[stops.length - 2][1], stops[stops.length - 1][1], 1);
  };
}

const PALETTES = {
  // ── Classic / Scientific ─────────────────────────────────────────────
  "RdYlBu": { label: "RdYlBu", group: "Classic", fn: (t) => d3.interpolateRdYlBu(1 - t) },
  "Spectral": { label: "Spectral", group: "Classic", fn: (t) => d3.interpolateSpectral(1 - t) },
  "RdBu": { label: "Red → Blue", group: "Classic", fn: (t) => d3.interpolateRdBu(1 - t) },
  "PuOr": { label: "Purple → Org", group: "Classic", fn: (t) => d3.interpolatePuOr(t) },
  "BrBG": { label: "Brown → Teal", group: "Classic", fn: (t) => d3.interpolateBrBG(t) },
  "PRGn": { label: "Purple → Grn", group: "Classic", fn: (t) => d3.interpolatePRGn(t) },
  "PiYG": { label: "Pink → Green", group: "Classic", fn: (t) => d3.interpolatePiYG(t) },
  // ── Sequential Perceptual ────────────────────────────────────────────
  "Viridis": { label: "Viridis", group: "Sequential", fn: (t) => d3.interpolateViridis(t) },
  "Plasma": { label: "Plasma", group: "Sequential", fn: (t) => d3.interpolatePlasma(t) },
  "Magma": { label: "Magma", group: "Sequential", fn: (t) => d3.interpolateMagma(t) },
  "Inferno": { label: "Inferno", group: "Sequential", fn: (t) => d3.interpolateInferno(t) },
  "Cividis": { label: "Cividis", group: "Sequential", fn: (t) => d3.interpolateCividis(t) },
  "Turbo": { label: "Turbo", group: "Sequential", fn: (t) => d3.interpolateTurbo(t) },
  "Warm": { label: "Warm", group: "Sequential", fn: (t) => d3.interpolateWarm(t) },
  "Cool": { label: "Cool", group: "Sequential", fn: (t) => d3.interpolateCool(t) },
  "CubeHelix": { label: "CubeHelix", group: "Sequential", fn: (t) => d3.interpolateCubehelixDefault(t) },
  // ── Abstract / Artistic ──────────────────────────────────────────────
  "Ember": {
    label: "Ember", group: "Abstract", fn: piecewise([
      [0, [5, 5, 20]],
      [0.2, [60, 0, 80]],
      [0.45, [180, 20, 10]],
      [0.65, [230, 120, 0]],
      [0.82, [255, 210, 50]],
      [1, [255, 255, 240]],
    ])
  },
  "Arctic": {
    label: "Arctic", group: "Abstract", fn: piecewise([
      [0, [2, 8, 30]],
      [0.25, [0, 60, 120]],
      [0.5, [20, 160, 200]],
      [0.72, [150, 220, 240]],
      [0.88, [210, 240, 255]],
      [1, [255, 255, 255]],
    ])
  },
  "Acid": {
    label: "Acid", group: "Abstract", fn: piecewise([
      [0, [10, 0, 40]],
      [0.2, [80, 0, 200]],
      [0.4, [0, 200, 180]],
      [0.6, [150, 255, 0]],
      [0.8, [255, 220, 0]],
      [1, [255, 80, 200]],
    ])
  },
  "Midnight": {
    label: "Midnight", group: "Abstract", fn: piecewise([
      [0, [0, 0, 10]],
      [0.3, [10, 10, 80]],
      [0.55, [60, 0, 140]],
      [0.75, [160, 40, 120]],
      [0.9, [220, 160, 80]],
      [1, [255, 240, 200]],
    ])
  },
  "Moss": {
    label: "Moss", group: "Abstract", fn: piecewise([
      [0, [5, 15, 5]],
      [0.25, [20, 60, 20]],
      [0.5, [80, 130, 40]],
      [0.72, [160, 200, 60]],
      [0.88, [220, 240, 160]],
      [1, [255, 255, 230]],
    ])
  },
  "Copper": {
    label: "Copper", group: "Abstract", fn: piecewise([
      [0, [10, 4, 0]],
      [0.3, [80, 30, 5]],
      [0.55, [180, 80, 20]],
      [0.75, [210, 140, 60]],
      [0.9, [240, 200, 120]],
      [1, [255, 245, 200]],
    ])
  },
  "Neon": {
    label: "Neon", group: "Abstract", fn: piecewise([
      [0, [0, 0, 0]],
      [0.2, [0, 30, 80]],
      [0.4, [0, 200, 255]],
      [0.6, [100, 255, 100]],
      [0.8, [255, 255, 0]],
      [1, [255, 0, 180]],
    ])
  },
  "Dusk": {
    label: "Dusk", group: "Abstract", fn: piecewise([
      [0, [8, 5, 30]],
      [0.25, [60, 20, 80]],
      [0.5, [180, 60, 80]],
      [0.72, [220, 130, 80]],
      [0.88, [240, 200, 120]],
      [1, [255, 240, 200]],
    ])
  },
  "Mono": {
    label: "Monochrome", group: "Abstract", fn: (t) => {
      const v = Math.round(t * 255);
      return `rgb(${v},${v},${v})`;
    }
  },
  "InvMono": {
    label: "Inv. Mono", group: "Abstract", fn: (t) => {
      const v = Math.round((1 - t) * 255);
      return `rgb(${v},${v},${v})`;
    }
  },
};

const PALETTE_GROUPS = ["Classic", "Sequential", "Abstract"];
const PALETTE_KEYS = Object.keys(PALETTES);

function toRGB(s) {
  const c = d3.color(s);
  if (c) return [c.r | 0, c.g | 0, c.b | 0];
  const m = s.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
}

// ── Canvas Heatmap Renderer ───────────────────────────────────────────────────

function renderCanvas(canvas, { recs, cfn, invertColors = false, minV, maxV, colorMode = "global", maxAbsInv = 0, matMin, matMax, showGrid, showLabels, dpr = 1, isMobile = false }) {
  if (!canvas || !recs?.length || minV == null || maxV == null) return;

  const ctx = canvas.getContext("2d");
  const W = canvas.width / dpr, H = canvas.height / dpr;

  // Padding
  const P = showLabels
    ? { t: 20, r: 24, b: 52, l: 56 }
    : { t: 8, r: 8, b: 8, l: 8 };

  const pw = W - P.l - P.r;
  const ph = H - P.t - P.b;

  // Background
  ctx.fillStyle = color.surface;
  ctx.fillRect(0, 0, W, H);

  const fr = recs.filter((r) => r.maturity >= matMin && r.maturity <= matMax);
  const dates = [...new Set(fr.map((r) => r.date))].sort();
  const mats = [...new Set(fr.map((r) => r.maturity))].sort((a, b) => a - b);
  const nD = dates.length, nM = mats.length;

  if (!nD || !nM || pw <= 0 || ph <= 0) return;

  const lk = new Map();
  if (colorMode === "inversion") {
    const maxMatPerDate = {};
    fr.forEach((r) => {
      if (!maxMatPerDate[r.date] || r.maturity > maxMatPerDate[r.date]) {
        maxMatPerDate[r.date] = r.maturity;
      }
    });
    const yieldLk = new Map(fr.map((r) => [`${r.date}|${r.maturity}`, r.value]));
    fr.forEach((r) => {
      const longYield = yieldLk.get(`${r.date}|${maxMatPerDate[r.date]}`);
      if (longYield !== undefined) lk.set(`${r.date}|${r.maturity}`, r.value - longYield);
    });
  } else {
    fr.forEach((r) => lk.set(`${r.date}|${r.maturity}`, r.value));
  }

  let rng, baseMin;
  if (colorMode === "inversion") {
    rng = (maxAbsInv * 2) || 1;
    baseMin = -maxAbsInv;
  } else {
    rng = maxV - minV || 1;
    baseMin = minV;
  }

  // ── Smooth bilinear interpolation via ImageData ──
  const physW = Math.round(pw * dpr);
  const physH = Math.round(ph * dpr);
  if (physW <= 0 || physH <= 0) return;

  const img = ctx.createImageData(physW, physH);
  const dt = img.data;

  for (let x = 0; x < physW; x++) {
    for (let y = 0; y < physH; y++) {
      const gx = (x / (physW - 1)) * (nD - 1);
      const gy = ((physH - 1 - y) / (physH - 1)) * (nM - 1);

      const x0 = Math.floor(gx) | 0, x1 = Math.min(x0 + 1, nD - 1);
      const y0 = Math.floor(gy) | 0, y1 = Math.min(y0 + 1, nM - 1);
      const fx = gx - x0, fy = gy - y0;

      const v00 = lk.get(`${dates[x0]}|${mats[y0]}`);
      const v10 = lk.get(`${dates[x1]}|${mats[y0]}`);
      const v01 = lk.get(`${dates[x0]}|${mats[y1]}`);
      const v11 = lk.get(`${dates[x1]}|${mats[y1]}`);

      const def = [v00, v10, v01, v11].filter((v) => v != null);
      if (!def.length) continue;

      const val =
        def.length === 4
          ? v00 * (1 - fx) * (1 - fy) +
          v10 * fx * (1 - fy) +
          v01 * (1 - fx) * fy +
          v11 * fx * fy
          : def.reduce((a, b) => a + b, 0) / def.length;

      const t = Math.max(0, Math.min(1, (val - baseMin) / rng));
      const [r, g, b] = toRGB(cfn(invertColors ? 1 - t : t));
      const i = (y * physW + x) * 4;
      dt[i] = r; dt[i + 1] = g; dt[i + 2] = b; dt[i + 3] = 255;
    }
  }

  ctx.putImageData(img, Math.round(P.l * dpr), Math.round(P.t * dpr));

  // ── Plot border ──
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 0.75;
  ctx.strokeRect(P.l + 0.5, P.t + 0.5, pw - 1, ph - 1);

  if (!showLabels) return;

  // ── Grid lines ──
  if (showGrid) {
    ctx.strokeStyle = rgba(color.contrast, alpha.line.subtle);
    ctx.lineWidth = 0.5;
    const uYrs = [...new Set(dates.map((d) => d.slice(0, 4)))];
    uYrs.forEach((yr) => {
      const fi = dates.findIndex((d) => d.startsWith(yr));
      if (fi < 0) return;
      const xp = P.l + (fi / (nD - 1)) * pw;
      ctx.beginPath(); ctx.moveTo(xp, P.t); ctx.lineTo(xp, P.t + ph); ctx.stroke();
    });
    [5, 10, 15, 20, 25].filter((m) => m > matMin && m < matMax).forEach((mat) => {
      const mi = mats.indexOf(mat);
      if (mi < 0) return;
      const yp = P.t + ph - (mi / (nM - 1)) * ph;
      ctx.beginPath(); ctx.moveTo(P.l, yp); ctx.lineTo(P.l + pw, yp); ctx.stroke();
    });
  }

  // ── Axes ──
  const ink = color.ink.muted;
  const fs = Math.max(11, Math.min(13, W / 100));
  ctx.font = `500 ${fs}px ${FONT}`;
  ctx.fillStyle = ink;

  // X: year labels
  const uYrs2 = [...new Set(dates.map((d) => parseInt(d.slice(0, 4))))];
  const yStep = uYrs2.length > 20 ? 5 : uYrs2.length > 10 ? 2 : 1;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  uYrs2.filter((_, i) => i % yStep === 0).forEach((yr) => {
    const fi = dates.findIndex((d) => d.startsWith(String(yr)));
    if (fi < 0) return;
    const xp = P.l + (fi / (nD - 1)) * pw;
    ctx.fillStyle = ink;
    ctx.fillText(yr, xp, P.t + ph + 10);
    ctx.strokeStyle = LINE_STRONG;
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(xp, P.t + ph); ctx.lineTo(xp, P.t + ph + 5); ctx.stroke();
  });

  // Y: maturity labels
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const yTicks = isMobile ? [1, 5, 10, 30] : [1, 2, 3, 5, 7, 10, 15, 20, 25, 30];
  yTicks.filter((m) => m >= matMin && m <= matMax).forEach((mat) => {
    const mi = mats.indexOf(mat);
    if (mi < 0) return;
    const yp = P.t + ph - (mi / (nM - 1)) * ph;
    ctx.fillStyle = ink;
    ctx.fillText(`${mat}Y`, P.l - 8, yp);
    ctx.strokeStyle = LINE_STRONG;
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(P.l - 4, yp); ctx.lineTo(P.l, yp); ctx.stroke();
  });
}

// ── Main App ──────────────────────────────────────────────────────────────────

export default function YieldCurveApp() {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const [colorMode, setColorMode] = useState("global");
  const [invertColors, setInvertColors] = useState(false);
  const [viewMode, setViewMode] = useState("2d"); // "2d" or "3d"
  const [recs, setRecs] = useState(() => makeSynthData(2000, 2025));
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dataSource, setDataSource] = useState("Data: Synthetic");
  const [errMsg, setErrMsg] = useState("");

  const [startYear, setStartYear] = useState(2000);
  const [endYear, setEndYear] = useState(2025);
  const [palette, setPalette] = useState("RdYlBu");
  const [paletteGroup, setPaletteGroup] = useState("Classic");
  const [matMin, setMatMin] = useState(1);
  const [matMax, setMatMax] = useState(30);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  const [tooltip, setTooltip] = useState(null);
  const [showPopup, setShowPopup] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [mobTab, setMobTab] = useState("palette");
  const [dims, setDims] = useState({ w: 800, h: 500 });
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(PHONE).matches);

  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const check = () => setIsMobile(phone.matches);
    phone.addEventListener("change", check);
    return () => phone.removeEventListener("change", check);
  }, []);

  const maxDataYear = useMemo(() => {
    if (!recs?.length) return new Date().getFullYear();
    const years = recs.map(r => parseInt(r.date.split("-")[0]));
    return Math.max(...years);
  }, [recs]);

  const { minV, maxV, maxAbsInv, dates, mats } = useMemo(() => {
    if (!recs?.length) return {};
    const fr = recs.filter((r) => {
      const y = parseInt(r.date.split("-")[0]);
      return r.maturity >= matMin && r.maturity <= matMax && y >= startYear && y <= endYear;
    });

    const maxMatPerDate = {};
    fr.forEach((r) => {
      if (!maxMatPerDate[r.date] || r.maturity > maxMatPerDate[r.date]) {
        maxMatPerDate[r.date] = r.maturity;
      }
    });

    const lk = {};
    fr.forEach((r) => {
      if (!lk[r.date]) lk[r.date] = {};
      lk[r.date][r.maturity] = r.value;
    });

    let maxInv = 0;
    fr.forEach((r) => {
      const longYield = lk[r.date]?.[maxMatPerDate[r.date]];
      if (longYield !== undefined) {
        const inv = r.value - longYield; // positive means inverted
        if (Math.abs(inv) > maxInv) maxInv = Math.abs(inv);
      }
    });

    const vals = fr.map((r) => r.value);
    const dates = [...new Set(fr.map((r) => r.date))].sort();
    const mats = [...new Set(fr.map((r) => r.maturity))].sort((a, b) => a - b);
    return {
      minV: parseFloat(d3.min(vals)?.toFixed(3) || 0),
      maxV: parseFloat(d3.max(vals)?.toFixed(3) || 0),
      maxAbsInv: maxInv,
      dates,
      mats,
    };
  }, [recs, matMin, matMax, startYear, endYear]);

  // Compute 3D Plotly Data
  const plotlyData = useMemo(() => {
    if (viewMode !== "3d" || !dates?.length || !mats?.length) return null;

    // Create a matrix Z[mats_index][dates_index]
    const zMatrix = mats.map((m) => new Array(dates.length).fill(null));

    // Lookup
    const lk = {};
    const fr = recs.filter((r) => {
      const y = parseInt(r.date.split("-")[0]);
      return r.maturity >= matMin && r.maturity <= matMax && y >= startYear && y <= endYear;
    });

    const maxMatPerDate = {};
    fr.forEach((r) => {
      if (!maxMatPerDate[r.date] || r.maturity > maxMatPerDate[r.date]) {
        maxMatPerDate[r.date] = r.maturity;
      }
    });

    fr.forEach((r) => {
      if (!lk[r.date]) lk[r.date] = {};
      lk[r.date][r.maturity] = r.value;
    });

    mats.forEach((m, yIdx) => {
      dates.forEach((d, xIdx) => {
        const val = lk[d]?.[m];
        if (val === undefined) return;
        if (colorMode === "inversion") {
          const longYield = lk[d]?.[maxMatPerDate[d]];
          if (longYield !== undefined) zMatrix[yIdx][xIdx] = val - longYield;
        } else {
          zMatrix[yIdx][xIdx] = val;
        }
      });
    });

    // Create colorscale array for Plotly (must be [ [step, "rgb()"], ... ])
    const numStops = 20;
    const cfn = PALETTES[palette].fn;
    const plColorscale = Array.from({ length: numStops }, (_, i) => {
      const t = i / (numStops - 1);
      const mappedT = invertColors ? 1 - t : t;
      const d3c = d3.rgb(cfn(mappedT));
      return [t, `rgb(${d3c.r}, ${d3c.g}, ${d3c.b})`];
    });

    let cmin, cmax;
    if (colorMode === "inversion") {
      cmin = -maxAbsInv;
      cmax = maxAbsInv;
    } else {
      cmin = minV;
      cmax = maxV;
    }

    return [{
      z: zMatrix,
      x: dates,
      y: mats.map(m => `${m}Y`),
      type: "surface",
      colorscale: plColorscale,
      cmin,
      cmax,
      contours: {
        z: { show: true, usecolormap: true, highlightcolor: color.ink.strong, project: { z: true } }
      },
      hoverinfo: "x+y+z",
      showscale: false
    }];
  }, [viewMode, dates, mats, recs, matMin, matMax, startYear, endYear, colorMode, palette, invertColors, minV, maxV, maxAbsInv]);

  // Resize observer
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      if (width > 10 && height > 10) setDims({ w: Math.floor(width), h: Math.floor(height) });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // Redraw
  useEffect(() => {
    if (!canvasRef.current || minV == null) return;
    const c = canvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    c.width = dims.w * dpr;
    c.height = dims.h * dpr;
    c.style.width = dims.w + "px";
    c.style.height = dims.h + "px";
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);

    const fr = recs.filter((r) => {
      const y = parseInt(r.date.split("-")[0]);
      return r.maturity >= matMin && r.maturity <= matMax && y >= startYear && y <= endYear;
    });

    renderCanvas(c, { recs: fr, cfn: PALETTES[palette].fn, invertColors, minV, maxV, colorMode, maxAbsInv, matMin, matMax, showGrid, showLabels, dpr, isMobile });
  }, [recs, dims, palette, invertColors, matMin, matMax, showGrid, showLabels, minV, maxV, colorMode, maxAbsInv, startYear, endYear, isMobile, viewMode]);

  // Fetch from Bundesbank
  const handleFetch = async () => {
    setLoading(true);
    setErrMsg("");
    setProgress(0);
    const fetchStartY = 2000;
    const fetchEndY = new Date().getFullYear();
    const start = `${fetchStartY}-01`, end = `${fetchEndY}-12`;
    const matsToFetch = ALL_MATS; // always fetch all
    const all = [];

    try {
      for (let i = 0; i < matsToFetch.length; i++) {
        const m = matsToFetch[i];
        const csv = await fetchMatCSV(m, start, end);
        all.push(...parseCSV(csv, m));
        setProgress(Math.round(((i + 1) / matsToFetch.length) * 100));
        if (i < matsToFetch.length - 1) await new Promise((r) => setTimeout(r, 250));
      }
      if (!all.length) throw new Error("No data returned");
      setRecs(all);
      setDataSource("Data: Bundesbank");
      
      // Reset view to default
      setStartYear(fetchStartY);
      setEndYear(fetchEndY);
      setMatMin(1);
      setMatMax(30);
      setShowGrid(true);
      setShowLabels(true);
    } catch (err) {
      setErrMsg(`API unavailable (${err.message}). Showing synthetic data.`);
      setRecs(makeSynthData(fetchStartY, fetchEndY));
      setDataSource("Data: Synthetic");
      
      setStartYear(fetchStartY);
      setEndYear(fetchEndY);
      setMatMin(1);
      setMatMax(30);
      setShowGrid(true);
      setShowLabels(true);
    }
    setLoading(false);
  };

  // Tooltip on hover
  const handleMouseMove = useCallback(
    (e) => {
      if (!canvasRef.current || !dates?.length || !mats?.length) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const W = rect.width, H = rect.height;
      const P = showLabels ? { t: 20, r: 24, b: 52, l: 56 } : { t: 8, r: 8, b: 8, l: 8 };
      const pw = W - P.l - P.r, ph = H - P.t - P.b;

      if (cx < P.l || cx > P.l + pw || cy < P.t || cy > P.t + ph) {
        setTooltip(null);
        return;
      }

      const gx = ((cx - P.l) / pw) * (dates.length - 1);
      const gy = (1 - (cy - P.t) / ph) * (mats.length - 1);
      const di = Math.round(Math.max(0, Math.min(dates.length - 1, gx)));
      const mi = Math.round(Math.max(0, Math.min(mats.length - 1, gy)));

      const date = dates[di], mat = mats[mi];
      const rec = recs.find((r) => r.date === date && r.maturity === mat);

      let spread;
      if (colorMode === "inversion" && rec) {
        const sameDateRecs = recs.filter((r) => r.date === date && r.maturity >= matMin && r.maturity <= matMax);
        const maxM = Math.max(...sameDateRecs.map((r) => r.maturity));
        const longEnd = sameDateRecs.find((r) => r.maturity === maxM);
        if (longEnd) spread = rec.value - longEnd.value;
      }

      setTooltip(rec ? { x: e.clientX, y: e.clientY, date, mat, value: rec.value, spread } : null);
    },
    [dates, mats, recs, showLabels, colorMode, matMin, matMax]
  );

  // High-res export
  const executeExport = useCallback(() => {
    setExporting(true);
    setTimeout(() => {
      const off = document.createElement("canvas");
      off.width = 5120;
      off.height = 2880;
      const ctx = off.getContext("2d");
      ctx.scale(2, 2);
      
      // We pass the currently filtered records instead of all records
      const fr = recs.filter((r) => {
        const y = parseInt(r.date.split("-")[0]);
        return r.maturity >= matMin && r.maturity <= matMax && y >= startYear && y <= endYear;
      });

      renderCanvas(off, {
        recs: fr,
        cfn: PALETTES[palette].fn,
        invertColors,
        minV,
        maxV,
        colorMode,
        maxAbsInv,
        matMin,
        matMax,
        showGrid: showLabels ? showGrid : false,
        showLabels,
        dpr: 2,
        isMobile: false, // export is always full res
      });
      off.toBlob((blob) => {
        if (!blob) {
          setExporting(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `yield-curve-${palette.toLowerCase()}-${startYear}-${endYear}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => { URL.revokeObjectURL(url); setExporting(false); setShowPopup(false); }, 1000);
      }, "image/png");
    }, 50);
  }, [recs, palette, invertColors, minV, maxV, colorMode, maxAbsInv, matMin, matMax, showGrid, showLabels, startYear, endYear]);

  // CSV Export (Dates as Rows, Maturities as Columns)
  const executeExportCSV = useCallback(() => {
    const fr = recs.filter((r) => {
      const y = parseInt(r.date.split("-")[0]);
      return r.maturity >= matMin && r.maturity <= matMax && y >= startYear && y <= endYear;
    });
    
    // Extract unique sorted dates and maturities from the filtered set
    const fDates = [...new Set(fr.map(r => r.date))].sort();
    const fMats = [...new Set(fr.map(r => r.maturity))].sort((a, b) => a - b);
    
    // Header row: "Date", then each maturity column
    const header = ["Date", ...fMats].join(",");
    
    // Group records by date for fast lookup
    const ByDateMat = {};
    fr.forEach(r => {
      if (!ByDateMat[r.date]) ByDateMat[r.date] = {};
      ByDateMat[r.date][r.maturity] = r.value;
    });

    // Generate rows
    const rows = fDates.map(d => {
      const rowVals = fMats.map(m => {
        const val = ByDateMat[d][m];
        return val !== undefined ? val.toFixed(2) : "";
      });
      return [d, ...rowVals].join(",");
    });

    const csvContent = [header, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `yield-curve-data-${startYear}-${endYear}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [recs, matMin, matMax, startYear, endYear]);

  // ── Control groups ── the sidebar stacks them all, the phone sheet shows
  // the ones its open tab asks for.
  const closePopup = useCallback(() => setShowPopup(false), []);
  const gradient = (k) => {
    const stops = Array.from({ length: 20 }, (_, i) => PALETTES[k].fn(invertColors ? 1 - i / 19 : i / 19));
    return `linear-gradient(to right, ${stops.join(", ")})`;
  };
  const [scaleMin, scaleMax] = colorMode === "global"
    ? [minV != null ? `${minV.toFixed(2)}%` : "—", maxV != null ? `${maxV.toFixed(2)}%` : "—"]
    : [maxAbsInv ? `-${maxAbsInv.toFixed(2)}%` : "—", maxAbsInv ? `+${maxAbsInv.toFixed(2)}%` : "—"];

  const groups = {
    range: (
      <>
        <Group title="View mode">
          <Segmented label="View mode" options={[["2d", "2D heatmap"], ["3d", "3D surface"]]} value={viewMode} onChange={setViewMode} />
        </Group>
        <Group title="Coloring mode">
          <Segmented label="Coloring mode" options={[["global", "Global yield"], ["inversion", "Inversion"]]} value={colorMode} onChange={setColorMode} />
          <p className="hint">
            {colorMode === "global"
              ? "Colors represent absolute yield values."
              : "Colors represent the yield spread relative to the longest available maturity (curve inversion)."}
          </p>
        </Group>
        <Group title="Date range">
          <Slider
            range
            min={2000}
            max={maxDataYear}
            value={[startYear, Math.min(endYear, maxDataYear)]}
            onChange={(val) => { setStartYear(val[0]); setEndYear(val[1]); }}
            ariaLabelForHandle={["First year", "Last year"]}
          />
          <div className="ends"><span>{startYear}</span><span>{endYear}</span></div>
        </Group>
        <Group title="Maturity range">
          <Slider
            range
            min={1}
            max={30}
            value={[matMin, matMax]}
            onChange={(val) => { setMatMin(val[0]); setMatMax(val[1]); }}
            ariaLabelForHandle={["Shortest maturity", "Longest maturity"]}
          />
          <div className="ends"><span>{matMin}Y</span><span>{matMax}Y</span></div>
        </Group>
      </>
    ),
    palette: (
      <Group title="Color palette">
        <div className="scale">
          <div className="scale-bar" style={{ background: gradient(palette) }} />
          <div className="ends">
            <span>{scaleMin}</span>
            <span className="scale-name">{colorMode === "global" ? "Yield" : "Spread"}</span>
            <span>{scaleMax}</span>
          </div>
        </div>
        <Segmented label="Palette family" options={PALETTE_GROUPS.map((g) => [g, g])} value={paletteGroup} onChange={setPaletteGroup} />
        <div className="palettes">
          {PALETTE_KEYS.filter((k) => PALETTES[k].group === paletteGroup).map((k) => (
            <button key={k} type="button" className="palette" aria-pressed={palette === k} onClick={() => setPalette(k)}>
              <span className="palette-bar" style={{ background: gradient(k) }} />
              <span className="palette-name">{PALETTES[k].label}</span>
            </button>
          ))}
        </div>
      </Group>
    ),
    display: (
      <Group title="Display">
        <Switch checked={invertColors} onChange={setInvertColors}>Invert colors</Switch>
        <Switch checked={showLabels} onChange={setShowLabels}>Axis labels</Switch>
        <Switch checked={showGrid && showLabels} onChange={setShowGrid} disabled={!showLabels}>Grid lines</Switch>
      </Group>
    ),
    data: (
      <Group title="Live data">
        <p className="hint">
          Fetches from Deutsche Bundesbank BBSIS (Svensson yield curve, 1–30Y monthly). Falls back to synthetic if CORS/network unavailable.
        </p>
        {isMobile && <p className="meta">{dataSource}</p>}
        {errMsg && <p className="hint warn" role="alert">{errMsg}</p>}
        {loading && <div className="progress" aria-hidden="true"><div style={{ width: `${progress}%` }} /></div>}
        <button type="button" className="btn btn-sm btn-primary btn-block" onClick={handleFetch} disabled={loading}>
          {loading ? `Loading… ${progress}%` : "Fetch live data"}
        </button>
      </Group>
    ),
    export: (
      <Group title="Export">
        <button type="button" className="btn btn-sm btn-solid btn-block" onClick={() => setShowPopup(true)}>
          <DownloadIcon size={16} /> Export PNG
        </button>
        <button type="button" className="btn btn-sm btn-block" onClick={executeExportCSV}>
          <DownloadIcon size={16} /> Export CSV data (matrix)
        </button>
      </Group>
    ),
  };

  const axis = (title) => ({
    showgrid: showGrid,
    showticklabels: showLabels,
    color: color.ink.muted,
    gridcolor: LINE_3D,
    zerolinecolor: LINE_3D,
    title: { text: showLabels ? title : "", font: { family: FONT, color: color.ink.muted } },
    tickfont: { family: FONT, size: 11 },
  });

  return (
    <div className="app">
      <Nav title="Interactive Yield Curve App" siteUrl={SITE_URL} repoUrl={REPO_URL}>
        <p className="meta source">{dataSource}</p>
      </Nav>

      {/* ── Controls ──────────────────────────────────────────────────── */}
      <aside className="controls panel" aria-label="Chart settings">
        {isMobile && (
          <div className="tabs">
            <Segmented
              label="Settings"
              options={[["palette", "Palette"], ["range", "Range"], ["display", "View"], ["data", "Data"], ["export", "Export"]]}
              value={mobTab}
              onChange={setMobTab}
            />
          </div>
        )}
        <div className="controls-scroll">
          {isMobile ? groups[mobTab] : <>{groups.range}{groups.palette}{groups.display}{groups.data}{groups.export}</>}
          <Credit siteUrl={SITE_URL} />
        </div>
      </aside>

      {/* ── Chart ─────────────────────────────────────────────────────── */}
      <main className="figure" ref={containerRef}>
        {viewMode === "2d" ? (
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Heatmap of German government bond yields by month and maturity"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTooltip(null)}
          />
        ) : plotlyData ? (
          <Plot
            data={plotlyData}
            layout={{
              autosize: true,
              margin: { l: 0, r: 0, b: 0, t: 0, pad: 0 },
              paper_bgcolor: color.surface,
              plot_bgcolor: color.surface,
              font: { family: FONT },
              scene: {
                xaxis: axis("Date"),
                yaxis: axis("Maturity"),
                zaxis: axis(colorMode === "global" ? "Yield %" : "Spread %"),
                camera: { eye: { x: 1.5, y: -1.5, z: 1.0 } },
              },
            }}
            useResizeHandler={true}
            className="plot"
            config={{ responsive: true, displayModeBar: false, scrollZoom: true }}
          />
        ) : (
          <p className="figure-wait">Rendering 3D…</p>
        )}
      </main>

      {/* ── Tooltip ───────────────────────────────────────────────────── */}
      {viewMode === "2d" && tooltip && (
        <div
          className="tooltip"
          role="tooltip"
          style={{
            left: Math.min(tooltip.x + 14, window.innerWidth - 180),
            top: Math.max(40, Math.min(tooltip.y - 30, window.innerHeight - 120)),
          }}
        >
          <p className="meta"><span>{tooltip.date}</span><span className="meta-sep" aria-hidden="true" /><span>{tooltip.mat}Y</span></p>
          <p className="stat-value">{tooltip.value.toFixed(2)}%</p>
          {colorMode === "inversion" && tooltip.spread !== undefined && (
            <p className={`spread ${tooltip.spread > 0 ? "is-inverted" : ""}`}>
              Spread {tooltip.spread > 0 ? "+" : ""}{tooltip.spread.toFixed(2)}%
            </p>
          )}
        </div>
      )}

      {/* ── Export dialog ─────────────────────────────────────────────── */}
      {showPopup && (
        <Dialog
          title={exporting ? "Exporting…" : "Support my work"}
          copy={exporting
            ? "Calculating 14.7M pixels, this may take a few seconds."
            : "If this tool has been useful for your research or work, consider buying me a coffee to support continued development!"}
          onClose={closePopup}
        >
          <button type="button" className="btn" onClick={executeExport} disabled={exporting}>Just download</button>
          <a
            className="btn btn-solid"
            href="https://buymeacoffee.com/julianhilgemann"
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={exporting}
            onClick={() => !exporting && executeExport()}
          >
            <CupIcon /> Buy me a coffee
          </a>
        </Dialog>
      )}
    </div>
  );
}
