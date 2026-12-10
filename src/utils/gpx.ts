import { GpxPoint, GpxRouteItem } from '../types';

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: GpxPoint, b: GpxPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeTrackStats(points: GpxPoint[]): {
  distanceKm: number;
  elevGainM: number;
  elevLossM: number;
  durationSec: number | null;
  avgHr: number | null;
} {
  if (points.length < 2) {
    return {
      distanceKm: 0,
      elevGainM: 0,
      elevLossM: 0,
      durationSec: null,
      avgHr: null,
    };
  }
  let dist = 0;
  let gain = 0;
  let loss = 0;
  let hrSum = 0;
  let hrCount = 0;

  for (let i = 0; i < points.length; i++) {
    if (points[i].hr && Number.isFinite(points[i].hr)) {
      hrSum += points[i].hr!;
      hrCount += 1;
    }
    if (i > 0) {
      dist += haversineKm(points[i - 1], points[i]);
      const diff = points[i].ele - points[i - 1].ele;
      if (diff > 0) gain += diff;
      if (diff < 0) loss += Math.abs(diff);
    }
  }

  let durationSec: number | null = null;
  const firstT = points[0].timeIso ? Date.parse(points[0].timeIso) : NaN;
  const lastT = points[points.length - 1].timeIso
    ? Date.parse(points[points.length - 1].timeIso!)
    : NaN;
  if (Number.isFinite(firstT) && Number.isFinite(lastT) && lastT > firstT) {
    durationSec = Math.round((lastT - firstT) / 1000);
  }

  return {
    distanceKm: Number(dist.toFixed(2)),
    elevGainM: Math.round(gain),
    elevLossM: Math.round(loss),
    durationSec,
    avgHr: hrCount > 0 ? Math.round(hrSum / hrCount) : null,
  };
}

/**
 * Parses GPX 1.1 (Strava, Garmin, Coros, Suunto) AND TCX (Training Center XML)
 */
export function parseGpxXml(xmlText: string): {
  name?: string;
  points: GpxPoint[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error(
      'Format XML tidak valid. Pastikan file aktivitas berformat .gpx atau .tcx yang utuh.'
    );
  }

  // Check if TCX (Garmin / Strava TrainingCenterDatabase)
  const tcxTrackpoints = Array.from(doc.getElementsByTagName('Trackpoint'));
  if (tcxTrackpoints.length >= 2) {
    const tcxId =
      doc.getElementsByTagName('Id')[0]?.textContent?.trim() ||
      doc.getElementsByTagName('Notes')[0]?.textContent?.trim();
    const points: GpxPoint[] = [];
    for (const tp of tcxTrackpoints) {
      const latText =
        tp.getElementsByTagName('LatitudeDegrees')[0]?.textContent;
      const lonText =
        tp.getElementsByTagName('LongitudeDegrees')[0]?.textContent;
      if (!latText || !lonText) continue;
      const lat = Number(latText);
      const lon = Number(lonText);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const eleText = tp.getElementsByTagName('AltitudeMeters')[0]?.textContent;
      const timeText = tp.getElementsByTagName('Time')[0]?.textContent?.trim();
      const hrNode = tp
        .getElementsByTagName('HeartRateBpm')[0]
        ?.getElementsByTagName('Value')[0];
      const hrVal = hrNode?.textContent ? Number(hrNode.textContent) : undefined;

      points.push({
        lat,
        lon,
        ele: eleText ? Number(eleText) || 0 : 0,
        timeIso: timeText || undefined,
        hr: hrVal && Number.isFinite(hrVal) ? hrVal : undefined,
      });
    }
    if (points.length >= 2) {
      return {
        name: tcxId ? `Aktivitas TCX (${tcxId.slice(0, 10)})` : 'Aktivitas Strava/Garmin TCX',
        points,
      };
    }
  }

  const trkName =
    doc.querySelector('trk > name')?.textContent?.trim() ||
    doc.querySelector('metadata > name')?.textContent?.trim() ||
    doc.querySelector('rte > name')?.textContent?.trim();

  let ptNodes = Array.from(doc.querySelectorAll('trkpt'));
  if (ptNodes.length === 0) {
    ptNodes = Array.from(doc.querySelectorAll('rtept'));
  }
  if (ptNodes.length === 0) {
    ptNodes = Array.from(doc.querySelectorAll('wpt'));
  }

  if (ptNodes.length < 2) {
    throw new Error(
      'File tidak memiliki minimal 2 titik koordinat (<trkpt>, <rtept>, atau <Trackpoint> TCX).'
    );
  }

  const points: GpxPoint[] = [];
  for (const node of ptNodes) {
    const lat = Number(node.getAttribute('lat'));
    const lon = Number(node.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      continue;
    }
    const eleText = node.querySelector('ele')?.textContent;
    const ele = eleText !== null && eleText !== undefined ? Number(eleText) : 0;
    const timeIso = node.querySelector('time')?.textContent?.trim() || undefined;

    // Heart rate extension in Strava/Garmin GPX (<gpxtpx:hr> or <hr>)
    const hrEl =
      node.getElementsByTagName('gpxtpx:hr')[0] ||
      node.getElementsByTagName('ns3:hr')[0] ||
      node.getElementsByTagName('hr')[0];
    const hr = hrEl?.textContent ? Number(hrEl.textContent) : undefined;

    points.push({
      lat,
      lon,
      ele: Number.isFinite(ele) ? ele : 0,
      timeIso,
      hr: hr && Number.isFinite(hr) ? hr : undefined,
    });
  }

  if (points.length < 2) {
    throw new Error('Titik koordinat gagal dibaca (atribut lat/lon rusak).');
  }

  return { name: trkName, points };
}

/**
 * Decodes a Strava / Google Encoded Polyline string OR GeoJSON / Strava latlng JSON stream
 */
export function parseStravaTextData(rawInput: string): {
  name?: string;
  points: GpxPoint[];
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Input kosong. Tempelkan teks polyline Strava atau JSON koordinat.');
  }

  // If user pasted raw GPX/TCX XML into the box, support that seamlessly too
  if (trimmed.startsWith('<')) {
    return parseGpxXml(trimmed);
  }

  // Try JSON (Strava API activity object with map.summary_polyline, latlng stream, or GeoJSON)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);

    // Case 1: Strava Activity JSON with map.polyline or map.summary_polyline
    const poly =
      parsed?.map?.polyline ||
      parsed?.map?.summary_polyline ||
      parsed?.summary_polyline ||
      parsed?.polyline;
    if (typeof poly === 'string' && poly.length > 4) {
      return {
        name: parsed?.name || 'Aktivitas Strava Polyline',
        points: decodeEncodedPolyline(poly),
      };
    }

    // Case 2: GeoJSON Feature / LineString ([lon, lat, ele?])
    const geoCoords =
      parsed?.features?.[0]?.geometry?.coordinates ||
      parsed?.geometry?.coordinates;
    if (Array.isArray(geoCoords) && geoCoords.length >= 2) {
      const pts: GpxPoint[] = geoCoords
        .filter((c: unknown) => Array.isArray(c) && c.length >= 2)
        .map((c: number[]) => ({
          lat: Number(c[1]),
          lon: Number(c[0]),
          ele: Number.isFinite(Number(c[2])) ? Number(c[2]) : 0,
        }));
      if (pts.length >= 2) {
        return {
          name: parsed?.features?.[0]?.properties?.name || 'Rute GeoJSON',
          points: pts,
        };
      }
    }

    // Case 3: Strava latlng stream ([[lat, lon], [lat, lon], ...] or { latlng: { data: [...] } })
    const streamArr = Array.isArray(parsed)
      ? parsed
      : parsed?.latlng?.data || parsed?.data;
    const altArr = parsed?.altitude?.data;
    if (Array.isArray(streamArr) && streamArr.length >= 2) {
      const pts: GpxPoint[] = streamArr
        .filter((c: unknown) => Array.isArray(c) && c.length >= 2)
        .map((c: number[], idx: number) => ({
          lat: Number(c[0]),
          lon: Number(c[1]),
          ele:
            Array.isArray(altArr) && Number.isFinite(Number(altArr[idx]))
              ? Number(altArr[idx])
              : Number.isFinite(Number(c[2]))
              ? Number(c[2])
              : 0,
        }));
      if (pts.length >= 2) {
        return { name: 'Strava Stream Koordinat', points: pts };
      }
    }

    throw new Error(
      'Format JSON tidak dikenali. Gunakan objek aktivitas Strava, stream latlng [[lat,lon],...], atau GeoJSON.'
    );
  }

  // Otherwise decode as Google / Strava Encoded Polyline
  const decoded = decodeEncodedPolyline(trimmed);
  if (decoded.length < 2) {
    throw new Error(
      'String polyline tidak menghasilkan minimal 2 titik koordinat yang valid.'
    );
  }
  return { name: 'Rute Strava Polyline', points: decoded };
}

export function decodeEncodedPolyline(encoded: string): GpxPoint[] {
  const points: GpxPoint[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b = 0;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index <= encoded.length);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    if (index >= encoded.length) break;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index <= encoded.length);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    const finalLat = lat / 1e5;
    const finalLon = lng / 1e5;
    if (Math.abs(finalLat) <= 90 && Math.abs(finalLon) <= 180) {
      points.push({ lat: finalLat, lon: finalLon, ele: 0 });
    }
  }
  return points;
}

/**
 * Interpolates a track into `sampleCount` evenly-spaced points by cumulative distance
 * so route flyover animations move smoothly without jumping across sparse segments.
 */
export interface InterpolatedFramePoint {
  lat: number;
  lon: number;
  ele: number;
  cumKm: number;
  cumGainM: number;
  hr?: number;
}

export function buildSmoothAnimationFrames(
  points: GpxPoint[],
  frameCount = 240
): InterpolatedFramePoint[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [
      {
        lat: points[0].lat,
        lon: points[0].lon,
        ele: points[0].ele,
        cumKm: 0,
        cumGainM: 0,
        hr: points[0].hr,
      },
    ];
  }

  const cumDist: number[] = [0];
  const cumGain: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const d = haversineKm(points[i - 1], points[i]);
    cumDist.push(cumDist[i - 1] + d);
    const diff = points[i].ele - points[i - 1].ele;
    cumGain.push(cumGain[i - 1] + (diff > 0 ? diff : 0));
  }

  const totalKm = cumDist[cumDist.length - 1];
  if (totalKm <= 0.0001) {
    return points.map((p) => ({
      lat: p.lat,
      lon: p.lon,
      ele: p.ele,
      cumKm: 0,
      cumGainM: 0,
      hr: p.hr,
    }));
  }

  const frames: InterpolatedFramePoint[] = [];
  let segIdx = 0;

  for (let f = 0; f < frameCount; f++) {
    const targetKm = (f / (frameCount - 1)) * totalKm;
    while (
      segIdx < cumDist.length - 2 &&
      cumDist[segIdx + 1] < targetKm
    ) {
      segIdx++;
    }
    const d0 = cumDist[segIdx];
    const d1 = cumDist[segIdx + 1];
    const span = Math.max(1e-9, d1 - d0);
    const t = Math.max(0, Math.min(1, (targetKm - d0) / span));

    const p0 = points[segIdx];
    const p1 = points[segIdx + 1];

    frames.push({
      lat: p0.lat + (p1.lat - p0.lat) * t,
      lon: p0.lon + (p1.lon - p0.lon) * t,
      ele: p0.ele + (p1.ele - p0.ele) * t,
      cumKm: targetKm,
      cumGainM: cumGain[segIdx] + (cumGain[segIdx + 1] - cumGain[segIdx]) * t,
      hr:
        p0.hr && p1.hr
          ? Math.round(p0.hr + (p1.hr - p0.hr) * t)
          : p0.hr ?? p1.hr,
    });
  }

  return frames;
}

export function buildGpxXml(route: GpxRouteItem): string {
  const safeTitle = escapeXml(route.title);
  const safeDesc = escapeXml(
    `${route.discipline} | ${route.city} | Jarak ${route.distanceKm} km | +${route.elevGainM}m / -${route.elevLossM}m`
  );

  const poiWpts = route.points
    .filter((pt) => pt.poiKind && pt.poiKind !== 'TRACK')
    .map((pt, idx) => {
      const wptName = escapeXml(
        pt.poiLabel?.trim() || `${pt.poiKind} #${idx + 1}`
      );
      const wptType = escapeXml(pt.poiKind || 'WAYPOINT');
      return `  <wpt lat="${pt.lat.toFixed(6)}" lon="${pt.lon.toFixed(6)}"><ele>${pt.ele.toFixed(1)}</ele><name>${wptName}</name><type>${wptType}</type></wpt>`;
    })
    .join('\n');

  const trkpts = route.points
    .map((pt) => {
      const timeTag = pt.timeIso ? `<time>${escapeXml(pt.timeIso)}</time>` : '';
      return `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lon.toFixed(6)}"><ele>${pt.ele.toFixed(1)}</ele>${timeTag}</trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="yuklari" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${safeTitle}</name>
    <desc>${safeDesc}</desc>
    <time>${new Date(route.createdAt).toISOString()}</time>
  </metadata>
${poiWpts ? `${poiWpts}\n` : ''}  <trk>
    <name>${safeTitle}</name>
    <type>${route.discipline}</type>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
}

export function triggerGpxDownload(route: GpxRouteItem): void {
  const xml = buildGpxXml(route);
  const blob = new Blob([xml], { type: 'application/gpx+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = route.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug || 'yuklari-rute'}.gpx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function projectPointsToSvg(
  points: GpxPoint[],
  width = 280,
  height = 160,
  padding = 24
): {
  polyline: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
} {
  if (points.length === 0) {
    return {
      polyline: '',
      start: { x: width / 2, y: height / 2 },
      end: { x: width / 2, y: height / 2 },
    };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }

  const latSpan = Math.max(maxLat - minLat, 0.0005);
  const lonSpan = Math.max(maxLon - minLon, 0.0005);
  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const scale = Math.min(innerW / lonSpan, innerH / latSpan);

  const offsetX = padding + (innerW - lonSpan * scale) / 2;
  const offsetY = padding + (innerH - latSpan * scale) / 2;

  const mapped = points.map((p) => ({
    x: Number((offsetX + (p.lon - minLon) * scale).toFixed(1)),
    y: Number((height - (offsetY + (p.lat - minLat) * scale)).toFixed(1)),
  }));

  return {
    polyline: mapped.map((m) => `${m.x},${m.y}`).join(' '),
    start: mapped[0],
    end: mapped[mapped.length - 1],
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
