import { GpxPoint } from '../types';

export type MapStyleId =
  | 'osm-standard'
  | 'carto-voyager'
  | 'opentopomap'
  | 'carto-dark'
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
    label: 'Peta Jalan Klasik OSM (Seperti Gambar)',
    attribution: '(c) OpenStreetMap contributors',
    maxZoom: 18,
    bgFallback: '#EFECE6',
    gridColor: 'rgba(100, 116, 139, 0.16)',
  },
  {
    id: 'carto-voyager',
    label: 'Peta Jalan Cerah Modern (Voyager)',
    attribution: '(c) OpenStreetMap, (c) CARTO',
    maxZoom: 18,
    bgFallback: '#F4F3EF',
    gridColor: 'rgba(100, 116, 139, 0.14)',
  },
  {
    id: 'opentopomap',
    label: 'Peta Kontur Gunung & Trail (Topo)',
    attribution: '(c) OpenStreetMap, OpenTopoMap',
    maxZoom: 16,
    bgFallback: '#EAE7DC',
    gridColor: 'rgba(100, 116, 139, 0.16)',
  },
  {
    id: 'carto-dark',
    label: 'Peta Jalan Malam Gelap (Dark Map)',
    attribution: '(c) OpenStreetMap, (c) CARTO',
    maxZoom: 18,
    bgFallback: '#0E131F',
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

export function getMapStyleSpec(styleId: MapStyleId): MapStyleOption {
  return (
    MAP_STYLE_OPTIONS.find((m) => m.id === styleId) ?? MAP_STYLE_OPTIONS[0]
  );
}

export function buildTileUrl(
  styleId: MapStyleId,
  z: number,
  x: number,
  y: number
): string | null {
  if (styleId === 'radar-dark') return null;
  const maxTile = 1 << z;
  const wrappedX = ((x % maxTile) + maxTile) % maxTile;
  if (y < 0 || y >= maxTile) return null;
  const sub = SUBDOMAINS[Math.abs(wrappedX + y) % SUBDOMAINS.length];

  switch (styleId) {
    case 'osm-standard':
      return `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`;
    case 'carto-voyager':
      return `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wrappedX}/${y}.png`;
    case 'opentopomap':
      return `https://${sub}.tile.opentopomap.org/${z}/${wrappedX}/${y}.png`;
    case 'carto-dark':
      return `https://${sub}.basemaps.cartocdn.com/dark_all/${z}/${wrappedX}/${y}.png`;
    default:
      return null;
  }
}

/**
 * Converts (lat, lon) into global Web Mercator pixel coordinates at integer zoom `z`
 * where the world is (256 * 2^z) x (256 * 2^z) pixels.
 */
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

/**
 * Meters per Web Mercator pixel at latitude `lat` and integer zoom `z`.
 */
export function metersPerPixelAtLat(lat: number, z: number): number {
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return (156543.03392 * cosLat) / Math.pow(2, z);
}

/**
 * Picks optimal integer tile zoom + smooth fractional scale factor so a desired ground view radius (in meters)
 * fills the target viewport cleanly with crisp street labels.
 */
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
  const tileZoom = Math.max(
    4,
    Math.min(maxZoom, Math.round(exactZoom))
  );
  const actualMpp = metersPerPixelAtLat(centerLat, tileZoom);
  // Scale factor applied to 256px tiles on canvas (typically between 0.72 and 1.65 for crispness)
  const rawScale = actualMpp / desiredMpp;
  const zoomScale = Math.max(0.55, Math.min(2.4, rawScale));
  return { tileZoom, zoomScale };
}

/**
 * Picks optimal integer tile zoom + scale to fit an entire route bounding box in overview mode.
 */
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

interface TileCacheEntry {
  status: 'loading' | 'ready' | 'error';
  img: HTMLImageElement;
  promise: Promise<void>;
}

const tileCache = new Map<string, TileCacheEntry>();
const tileLoadListeners = new Set<() => void>();

export function subscribeTileLoads(listener: () => void): () => void {
  tileLoadListeners.add(listener);
  return () => {
    tileLoadListeners.delete(listener);
  };
}

function notifyTileLoaded(): void {
  tileLoadListeners.forEach((cb) => cb());
}

function ensureTileEntry(
  styleId: MapStyleId,
  z: number,
  tx: number,
  ty: number
): TileCacheEntry | null {
  const url = buildTileUrl(styleId, z, tx, ty);
  if (!url) return null;

  const existing = tileCache.get(url);
  if (existing) return existing;

  // Prune cache gently if user explores hundreds of tiles across many cities
  if (tileCache.size > 480) {
    const firstKey = tileCache.keys().next().value;
    if (firstKey) tileCache.delete(firstKey);
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';

  let entry!: TileCacheEntry;
  const promise = new Promise<void>((resolve) => {
    const timeoutId = window.setTimeout(() => {
      if (entry.status === 'loading') {
        entry.status = 'error';
      }
      resolve();
    }, 6500);

    img.onload = () => {
      window.clearTimeout(timeoutId);
      entry.status = 'ready';
      notifyTileLoaded();
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(timeoutId);
      entry.status = 'error';
      resolve();
    };
  });

  entry = {
    status: 'loading',
    img,
    promise,
  };
  tileCache.set(url, entry);
  img.src = url;
  return entry;
}

/**
 * Returns the loaded CORS-clean HTMLImageElement if ready, or triggers background load.
 * If exact zoom tile is still loading, checks parent zoom (z - 1) for instant progressive fallback!
 */
export function getOrRequestTile(
  styleId: MapStyleId,
  z: number,
  tx: number,
  ty: number
): {
  img: HTMLImageElement | null;
  parentFallback?: {
    img: HTMLImageElement;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
  };
} {
  const entry = ensureTileEntry(styleId, z, tx, ty);
  if (entry && entry.status === 'ready') {
    return { img: entry.img };
  }

  // Check parent tile (z - 1) if already cached for zero-flicker progressive display
  if (z > 4) {
    const parentZ = z - 1;
    const ptx = Math.floor(tx / 2);
    const pty = Math.floor(ty / 2);
    const parentUrl = buildTileUrl(styleId, parentZ, ptx, pty);
    if (parentUrl) {
      const parentEntry = tileCache.get(parentUrl);
      if (parentEntry && parentEntry.status === 'ready') {
        const quadX = ((tx % 2) + 2) % 2;
        const quadY = ((ty % 2) + 2) % 2;
        return {
          img: null,
          parentFallback: {
            img: parentEntry.img,
            sx: quadX * 128,
            sy: quadY * 128,
            sw: 128,
            sh: 128,
          },
        };
      }
    }
  }

  return { img: null };
}

/**
 * Computes all tile coordinates (tx, ty) visible around world center `(centerWx, centerWy)`
 * given canvas dimensions, zoomScale, pitchSquash, and arbitrary 360-degree map rotation.
 */
export function getVisibleTileRange(
  centerWx: number,
  centerWy: number,
  canvasW: number,
  canvasH: number,
  zoomScale: number,
  pitchSquash: number,
  z: number
): { minTx: number; maxTx: number; minTy: number; maxTy: number } {
  // Worst-case unrotated radius in world pixels considering diagonal + pitch foreshortening + camera vertical offset
  const effW = canvasW / Math.max(0.35, zoomScale);
  const effH = (canvasH * 1.32) / Math.max(0.35, zoomScale * pitchSquash);
  const halfDiagWorldPx = Math.hypot(effW, effH) * 0.56 + 64;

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

/**
 * Draws the Web Mercator tile layer inside the active ground-plane transform
 * (where origin (0,0) in canvas space corresponds to `(centerWx, centerWy)` in world pixels!).
 */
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
    // Draw subtle world-anchored coordinate grid so camera motion still feels grounded offline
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

  for (let ty = range.minTy; ty <= range.maxTy; ty++) {
    for (let tx = range.minTx; tx <= range.maxTx; tx++) {
      const dx = tx * TILE_SIZE - centerWx;
      const dy = ty * TILE_SIZE - centerWy;
      // Draw 0.6px overlap to eliminate hairline seams on rotated/tilted 2.5D canvases
      const drawSize = TILE_SIZE + 0.65;

      const res = getOrRequestTile(styleId, z, tx, ty);
      if (res.img) {
        ctx.drawImage(res.img, dx, dy, drawSize, drawSize);
      } else if (res.parentFallback) {
        const pf = res.parentFallback;
        ctx.drawImage(
          pf.img,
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
        ctx.fillStyle = spec.bgFallback;
        ctx.fillRect(dx, dy, drawSize, drawSize);
        ctx.strokeStyle = spec.gridColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(dx, dy, TILE_SIZE, TILE_SIZE);
      }
    }
  }
}

/**
 * Prefetches all map tiles needed across the entire video timeline before encoding MP4/WebM,
 * guaranteeing crisp, complete street maps on every exported frame.
 */
export async function prefetchTilesForVideoExport(params: {
  styleId: MapStyleId;
  sampleWorldCenters: Array<{ wx: number; wy: number }>;
  tileZoom: number;
  canvasW: number;
  canvasH: number;
  zoomScale: number;
  pitchSquash: number;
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
    onTileProgress,
  } = params;

  if (styleId === 'radar-dark' || sampleWorldCenters.length === 0) return;

  const uniqueCoords = new Map<string, { tx: number; ty: number }>();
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
        const key = `${tileZoom}:${tx}:${ty}`;
        if (!uniqueCoords.has(key)) {
          uniqueCoords.set(key, { tx, ty });
        }
        // Cap prefetch count to keep export fast and polite to tile servers
        if (uniqueCoords.size >= 140) break;
      }
      if (uniqueCoords.size >= 140) break;
    }
    if (uniqueCoords.size >= 140) break;
  }

  const list = Array.from(uniqueCoords.values());
  if (list.length === 0) return;

  let done = 0;
  const total = list.length;
  onTileProgress?.(0, total);

  // Load in polite concurrency batches of 6
  const concurrency = 6;
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
    while (cursor < total) {
      const idx = cursor++;
      const item = list[idx];
      const entry = ensureTileEntry(styleId, tileZoom, item.tx, item.ty);
      if (entry && entry.status === 'loading') {
        await entry.promise;
      }
      done++;
      onTileProgress?.(done, total);
    }
  });

  await Promise.all(workers);
}
