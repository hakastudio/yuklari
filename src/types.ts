export type Discipline = 'ROAD' | 'TRAIL' | 'TREK';

export type SitePageId =
  | 'beranda'
  | 'tentang'
  | 'panduan'
  | 'legal-syarat'
  | 'legal-privasi'
  | 'legal-keselamatan'
  | 'kontak';

export type ToolId =
  | 'program-lari'
  | 'running-calculator'
  | 'mileage-builder'
  | 'form-analisis'
  | 'buat-rute'
  | 'animasi-lari'
  | 'calendar-pro'
  | 'coach-trackmaster'
  | 'race-master'
  | 'database-gpx';

export type AppViewId = SitePageId | ToolId;

export type WaypointPoiKind =
  | 'TRACK'
  | 'SIMPANG'
  | 'WATER_STATION'
  | 'POS_SHELTER'
  | 'MATA_AIR'
  | 'PUNCAK';

export interface GpxPoint {
  lat: number;
  lon: number;
  ele: number;
  timeIso?: string;
  hr?: number;
  poiKind?: WaypointPoiKind;
  poiLabel?: string;
}

export interface GpxRouteItem {
  id: string;
  title: string;
  city: string;
  discipline: Discipline;
  distanceKm: number;
  elevGainM: number;
  elevLossM: number;
  uploader: string;
  note?: string;
  suggestedNames: string[];
  createdAt: string;
  isSample: boolean;
  featured?: boolean;
  points: GpxPoint[];
}

export interface CalendarSession {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  discipline: Discipline | 'RECOVERY';
  distanceKm: number;
  elevGainM: number;
  notes: string;
  completed: boolean;
}

export interface RaceCheckpoint {
  id: string;
  name: string;
  distanceKm: number;
  elevGainM: number;
  elevLossM: number;
  cutOffMinutes: number | null;
  nutritionPlan: string;
}
