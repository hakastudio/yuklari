import { GpxPoint } from '../types';

export type MapStyleId =
  | 'osm-standard'
  | 'esri-topo'
  | 'opentopomap'
  | 'esri-satellite'
  | 'osm-night'
  | 'radar-dark';

export interface MapStyleOption {
  id: MapStyleId;
  label: string;
  attribution: string;
  maxZoom: number;
  bgFallback: string;
  gridColor: string;
}

export const MAP_STYLE_OPTIONS: MapStyleOption[] = [
  {
    id: 'osm-standard',
    label: 'Peta Jalan Klasik OSM (Perkotaan)',
    attribution: '(c) OpenStreetMap contributors',
    maxZoom: 18,
    bgFallback: '#EFECE6',
    gridColor: 'rgba(100, 116, 139, 0.14)',
  },
  {
    id: 'esri-topo',
    label: 'Peta Kontur & Relief Gunung (Cepat & Merata)',
    attribution: 'Tiles (c) Esri World Topo',
    maxZoom: 16,
    bgFallback: '#E6EAD9',
    gridColor: 'rgba(71, 85, 105, 0.12)',
  },
  {
    id: 'opentopomap',
    label: 'Peta Topografi Garis Kontur (OpenTopoMap)',
    attribution: '(c) OpenStreetMap, OpenTopoMap',
    maxZoom: 16,
    bgFallback: '#E5E8DC',
    gridColor: 'rgba(71, 85, 105, 0.12)',
  },
  {
    id: 'esri-satellite',
    label: 'Citra Satelit Hutan & Gunung (3D Earth)',
    attribution: 'Imagery (c) Esri World Imagery',
    maxZoom: 17,
    bgFallback: '#13261C',
    gridColor: 'rgba(203, 213, 225, 0.12)',
  },
  {
    id: 'osm-night',
    label: 'Peta Jalan Malam Gelap (Dark Map)',
    attribution: '(c) OpenStreetMap contributors',
    maxZoom: 18,
    bgFallback: '#0C111D',
    gridColor: 'rgba(148, 163, 196, 0.12)',
  },
  {
    id: 'radar-dark',
    label: 'Radar Telemetri Gelap (Tanpa Peta)',
    attribution: 'Yuklari Telemetry Canvas',
    maxZoom: 18,
    bgFallback: '#070A12',
    gridColor: 'rgba(144, 160, 192, 0.1)',
  },
];

const TILE_SIZE = 256;
const SUBDOMAINS = ['a', 'b', 'c'];
const MAX_CONCURRENT_TILE_FETCHES = 6;
const MAX_CACHE_ENTRIES = 650;

export function getMapStyleSpec(styleId: MapStyleId): MapStyleOption {
  return (
    MAP_STYLE_OPTIONS.find((m) => m.id === styleId) ?? MAP_STYLE_OPTIONS[0]
  );
}

export function buildTileUrl(
  styleId: MapStyleId,
  z: number,
  x: number,
  y: number,
  useBackup = false
): string | null {
  if (styleId === 'radar-dark') return null;
  const maxTile = 1 << z;
  const wrappedX = ((x % maxTile) + maxTile) % maxTile;
  if (y < 0 || y >= maxTile) return null;
  const sub = SUBDOMAINS[Math.abs(wrappedX + y) % SUBDOMAINS.length];

  if (useBackup) {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${wrappedX}`;
  }

  switch (styleId) {
    case 'osm-standard':
    case 'osm-night':
      return `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`;
    case 'esri-topo':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${wrappedX}`;
    case 'opentopomap':
      return `https://${sub}.tile.opentopomap.org/${z}/${wrappedX}/${y}.png`;
    case 'esri-satellite':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wrappedX}`;
    default:
      return null;
  }
}

export function latLonToWorldPx(
  lat: number,
  lon: number,
  z: number
): { wx: number; wy: number } {
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const worldSize = TILE_SIZE * Math.pow(2, z);
  const wx = ((lon + 180) / 360) * worldSize;
  const wy =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { wx, wy };
}

export function metersPerPixelAtLat(lat: number, z: number): number {
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return (156543.03392 * cosLat) / Math.pow(2, z);
}

export function computeZoomForMetersSpan(
  centerLat: number,
  targetMetersAcrossShortEdge: number,
  shortEdgePx: number,
  maxZoom: number
): { tileZoom: number; zoomScale: number } {
  const desiredMpp = Math.max(
    0.15,
    targetMetersAcrossShortEdge / Math.max(240, shortEdgePx)
  );
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  const exactZoom = Math.log2((156543.03392 * cosLat) / desiredMpp);
  const tileZoom = Math.max(4, Math.min(maxZoom, Math.round(exactZoom)));
  const actualMpp = metersPerPixelAtLat(centerLat, tileZoom);
  const rawScale = actualMpp / desiredMpp;
  const zoomScale = Math.max(0.55, Math.min(2.4, rawScale));
  return { tileZoom, zoomScale };
}

export function computeOverviewZoom(
  points: GpxPoint[],
  availW: number,
  availH: number,
  maxZoom: number
): {
  tileZoom: number;
  zoomScale: number;
  centerLat: number;
  centerLon: number;
} {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  for (const pt of points) {
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    if (pt.lon < minLon) minLon = pt.lon;
    if (pt.lon > maxLon) maxLon = pt.lon;
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLon = (minLon + maxLon) / 2;

  let chosenZ = Math.min(16, maxZoom);
  for (let z = maxZoom; z >= 4; z--) {
    const pMin = latLonToWorldPx(maxLat, minLon, z);
    const pMax = latLonToWorldPx(minLat, maxLon, z);
    const spanW = Math.max(32, pMax.wx - pMin.wx);
    const spanH = Math.max(32, pMax.wy - pMin.wy);
    if (spanW <= availW * 1.25 && spanH <= availH * 1.25) {
      chosenZ = z;
      break;
    }
  }

  const pMin = latLonToWorldPx(maxLat, minLon, chosenZ);
  const pMax = latLonToWorldPx(minLat, maxLon, chosenZ);
  const spanW = Math.max(24, pMax.wx - pMin.wx);
  const spanH = Math.max(24, pMax.wy - pMin.wy);
  const zoomScale = Math.max(
    0.55,
    Math.min(1.85, Math.min(availW / spanW, availH / spanH) * 0.86)
  );

  return { tileZoom: chosenZ, zoomScale, centerLat, centerLon };
}

type DrawableTileSource = HTMLImageElement | HTMLCanvasElement;

interface TileCacheEntry {
  key: string;
  styleId: MapStyleId;
  z: number;
  tx: number;
  ty: number;
  status: 'queued' | 'loading' | 'ready' | 'error';
  lastAttemptMs: number;
  drawable: DrawableTileSource | null;
  promise: Promise<void>;
  resolvePromise: () => void;
}

const tileCache = new Map<string, TileCacheEntry>();
const tileLoadListeners = new Set<() => void>();
const pendingQueue: TileCacheEntry[] = [];
let activeFetches = 0;

export function subscribeTileLoads(listener: () => void): () => void {
  tileLoadListeners.add(listener);
  return () => {
    tileLoadListeners.delete(listener);
  };
}

function notifyTileLoaded(): void {
  tileLoadListeners.forEach((cb) => cb());
}

function buildDarkMapCanvasTile(img: HTMLImageElement): DrawableTileSource {
  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return img;

  ctx.filter =
    'invert(0.92) hue-rotate(186deg) saturate(0.82) brightness(0.86) contrast(1.04)';
  ctx.drawImage(img, 0, 0, TILE_SIZE, TILE_SIZE);
  ctx.filter = 'none';
  return c;
}

function fetchImageOnce(
  url: string,
  timeoutMs: number
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    let settled = false;
    const done = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };

    const timer = window.setTimeout(() => done(null), timeoutMs);
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

async function runSingleEntryFetch(entry: TileCacheEntry): Promise<void> {
  entry.status = 'loading';
  entry.lastAttemptMs = Date.now();

  const primaryUrl = buildTileUrl(entry.styleId, entry.z, entry.tx, entry.ty, false);
  if (!primaryUrl) {
    entry.status = 'error';
    entry.resolvePromise();
    return;
  }

  let img = await fetchImageOnce(primaryUrl, 5200);

  // One polite retry if transient network jitter occurred
  if (!img) {
    img = await fetchImageOnce(primaryUrl, 6000);
  }

  // Fallback for OpenTopoMap to reliable ArcGIS World Topo only if same style failed twice
  if (!img && entry.styleId === 'opentopomap' && entry.z <= 16) {
    const backupUrl = buildTileUrl(entry.styleId, entry.z, entry.tx, entry.ty, true);
    if (backupUrl) {
      img = await fetchImageOnce(backupUrl, 5500);
    }
  }

  if (img) {
    entry.drawable =
      entry.styleId === 'osm-night' ? buildDarkMapCanvasTile(img) : img;
    entry.status = 'ready';
    notifyTileLoaded();
  } else {
    entry.status = 'error';
  }
  entry.resolvePromise();
}

function pumpTileQueue(): void {
  while (activeFetches < MAX_CONCURRENT_TILE_FETCHES && pendingQueue.length > 0) {
    const next = pendingQueue.shift();
    if (!next || next.status !== 'queued') continue;
    activeFetches++;
    runSingleEntryFetch(next).finally(() => {
      activeFetches = Math.max(0, activeFetches - 1);
      pumpTileQueue();
    });
  }
}

function ensureTileEntry(
  styleId: MapStyleId,
  z: number,
  tx: number,
  ty: number,
  highPriority = false
): TileCacheEntry | null {
  const primaryUrl = buildTileUrl(styleId, z, tx, ty, false);
  if (!primaryUrl) return null;

  const cacheKey = `${styleId}:${z}:${tx}:${ty}`;
  const existing = tileCache.get(cacheKey);
  if (existing) {
    // Allow retry if previous transient error happened > 10s ago
    if (
      existing.status === 'error' &&
      Date.now() - existing.lastAttemptMs > 10000
    ) {
      let resolvePromise!: () => void;
      existing.promise = new Promise<void>((res) => {
        resolvePromise = res;
      });
      existing.resolvePromise = resolvePromise;
      existing.status = 'queued';
      if (highPriority) pendingQueue.unshift(existing);
      else pendingQueue.push(existing);
      pumpTileQueue();
    }
    return existing;
  }

  if (tileCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = tileCache.keys().next().value;
    if (firstKey) tileCache.delete(firstKey);
  }

  let resolvePromise!: () => void;
  const promise = new Promise<void>((res) => {
    resolvePromise = res;
  });

  const entry: TileCacheEntry = {
    key: cacheKey,
    styleId,
    z,
    tx,
    ty,
    status: 'queued',
    lastAttemptMs: Date.now(),
    drawable: null,
    promise,
    resolvePromise,
  };

  tileCache.set(cacheKey, entry);
  if (highPriority) {
    pendingQueue.unshift(entry);
  } else {
    pendingQueue.push(entry);
  }
  pumpTileQueue();
  return entry;
}

export function getOrRequestTile(
  styleId: MapStyleId,
  z: number,
  tx: number,
  ty: number
): {
  drawable: DrawableTileSource | null;
  parentFallback?: {
    drawable: DrawableTileSource;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
  };
} {
  const entry = ensureTileEntry(styleId, z, tx, ty, true);
  if (entry && entry.status === 'ready' && entry.drawable) {
    return { drawable: entry.drawable };
  }

  // Smooth multi-level progressive fallback (z-1, z-2, z-3) so canvas NEVER shows blank squares
  for (let stepUp = 1; stepUp <= 3; stepUp++) {
    const parentZ = z - stepUp;
    if (parentZ < 4) break;
    const factor = 1 << stepUp;
    const ptx = Math.floor(tx / factor);
    const pty = Math.floor(ty / factor);
    const parentKey = `${styleId}:${parentZ}:${ptx}:${pty}`;
    const parentEntry = tileCache.get(parentKey);
    if (parentEntry && parentEntry.status === 'ready' && parentEntry.drawable) {
      const subSize = TILE_SIZE / factor;
      const qx = ((tx % factor) + factor) % factor;
      const qy = ((ty % factor) + factor) % factor;
      return {
        drawable: null,
        parentFallback: {
          drawable: parentEntry.drawable,
          sx: qx * subSize,
          sy: qy * subSize,
          sw: subSize,
          sh: subSize,
        },
      };
    }
    // Gently warm z-2 coarse tile on demand so fallback becomes ready almost immediately
    if (stepUp === 2) {
      ensureTileEntry(styleId, parentZ, ptx, pty, true);
    }
  }

  return { drawable: null };
}

export function getVisibleTileRange(
  centerWx: number,
  centerWy: number,
  canvasW: number,
  canvasH: number,
  zoomScale: number,
  pitchSquash: number,
  z: number
): { minTx: number; maxTx: number; minTy: number; maxTy: number } {
  const effW = canvasW / Math.max(0.35, zoomScale);
  const effH = (canvasH * 1.38) / Math.max(0.35, zoomScale * pitchSquash);
  const halfDiagWorldPx = Math.hypot(effW, effH) * 0.58 + 72;

  const maxTile = (1 << z) - 1;
  const minTx = Math.floor((centerWx - halfDiagWorldPx) / TILE_SIZE);
  const maxTx = Math.floor((centerWx + halfDiagWorldPx) / TILE_SIZE);
  const minTy = Math.max(
    0,
    Math.floor((centerWy - halfDiagWorldPx) / TILE_SIZE)
  );
  const maxTy = Math.min(
    maxTile,
    Math.floor((centerWy + halfDiagWorldPx) / TILE_SIZE)
  );

  return { minTx, maxTx, minTy, maxTy };
}

export function drawGroundMapTiles(
  ctx: CanvasRenderingContext2D,
  styleId: MapStyleId,
  z: number,
  centerWx: number,
  centerWy: number,
  canvasW: number,
  canvasH: number,
  zoomScale: number,
  pitchSquash: number
): void {
  const spec = getMapStyleSpec(styleId);
  const range = getVisibleTileRange(
    centerWx,
    centerWy,
    canvasW,
    canvasH,
    zoomScale,
    pitchSquash,
    z
  );

  if (styleId === 'radar-dark') {
    ctx.strokeStyle = spec.gridColor;
    ctx.lineWidth = 1 / Math.max(0.5, zoomScale);
    for (let tx = range.minTx; tx <= range.maxTx + 1; tx++) {
      const x = tx * TILE_SIZE - centerWx;
      ctx.beginPath();
      ctx.moveTo(x, range.minTy * TILE_SIZE - centerWy);
      ctx.lineTo(x, (range.maxTy + 1) * TILE_SIZE - centerWy);
      ctx.stroke();
    }
    for (let ty = range.minTy; ty <= range.maxTy + 1; ty++) {
      const y = ty * TILE_SIZE - centerWy;
      ctx.beginPath();
      ctx.moveTo(range.minTx * TILE_SIZE - centerWx, y);
      ctx.lineTo((range.maxTx + 1) * TILE_SIZE - centerWx, y);
      ctx.stroke();
    }
    return;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let ty = range.minTy; ty <= range.maxTy; ty++) {
    for (let tx = range.minTx; tx <= range.maxTx; tx++) {
      const dx = tx * TILE_SIZE - centerWx;
      const dy = ty * TILE_SIZE - centerWy;
      const drawSize = TILE_SIZE + 0.85;

      const res = getOrRequestTile(styleId, z, tx, ty);
      if (res.drawable) {
        ctx.drawImage(res.drawable, dx, dy, drawSize, drawSize);
      } else if (res.parentFallback) {
        const pf = res.parentFallback;
        ctx.drawImage(
          pf.drawable,
          pf.sx,
          pf.sy,
          pf.sw,
          pf.sh,
          dx,
          dy,
          drawSize,
          drawSize
        );
      } else {
        // Uniform seamless backdrop fill (no harsh tile-edge grid lines that create checkerboards!)
        ctx.fillStyle = spec.bgFallback;
        ctx.fillRect(dx, dy, drawSize, drawSize);
      }
    }
  }

  ctx.restore();
}

/**
 * Prefetches coarse parent overview tiles first (z-2) and then exact route tiles
 * for both interactive preview and video export, ensuring a completely uniform map.
 */
export async function prefetchTilesForVideoExport(params: {
  styleId: MapStyleId;
  sampleWorldCenters: Array<{ wx: number; wy: number }>;
  tileZoom: number;
  canvasW: number;
  canvasH: number;
  zoomScale: number;
  pitchSquash: number;
  maxTiles?: number;
  onTileProgress?: (loaded: number, total: number) => void;
}): Promise<void> {
  const {
    styleId,
    sampleWorldCenters,
    tileZoom,
    canvasW,
    canvasH,
    zoomScale,
    pitchSquash,
    maxTiles = 180,
    onTileProgress,
  } = params;

  if (styleId === 'radar-dark' || sampleWorldCenters.length === 0) return;

  // Stage 1: Warm z-2 parent tiles first so 100% of the route area fills smoothly in <250ms
  const coarseMap = new Map<string, { z: number; tx: number; ty: number }>();
  const coarseZ = Math.max(4, tileZoom - 2);
  const coarseDiv = 1 << (tileZoom - coarseZ);

  const fineMap = new Map<string, { z: number; tx: number; ty: number }>();
  for (const c of sampleWorldCenters) {
    const r = getVisibleTileRange(
      c.wx,
      c.wy,
      canvasW,
      canvasH,
      zoomScale,
      pitchSquash,
      tileZoom
    );
    for (let ty = r.minTy; ty <= r.maxTy; ty++) {
      for (let tx = r.minTx; tx <= r.maxTx; tx++) {
        const ptx = Math.floor(tx / coarseDiv);
        const pty = Math.floor(ty / coarseDiv);
        const pKey = `${coarseZ}:${ptx}:${pty}`;
        if (!coarseMap.has(pKey)) {
          coarseMap.set(pKey, { z: coarseZ, tx: ptx, ty: pty });
        }

        const key = `${tileZoom}:${tx}:${ty}`;
        if (!fineMap.has(key) && fineMap.size < maxTiles) {
          fineMap.set(key, { z: tileZoom, tx, ty });
        }
      }
    }
  }

  const allTargets = [...coarseMap.values(), ...fineMap.values()];
  if (allTargets.length === 0) return;

  let done = 0;
  const total = allTargets.length;
  onTileProgress?.(0, total);

  const entries = allTargets
    .map((item) => ensureTileEntry(styleId, item.z, item.tx, item.ty, false))
    .filter((e): e is TileCacheEntry => Boolean(e));

  await Promise.all(
    entries.map((entry) =>
      entry.promise.then(() => {
        done++;
        onTileProgress?.(done, total);
      })
    )
  );
}
