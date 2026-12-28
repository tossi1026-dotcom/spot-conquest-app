export const SCHEMA_VERSION = 1;
export const APP_VERSION = '1.0.0';

export type CategoryType = 'individual' | 'composite';

export type RegionId =
  | 'hokkaido'
  | 'tohoku'
  | 'kanto'
  | 'chubu'
  | 'kinki'
  | 'chugoku'
  | 'shikoku'
  | 'kyushu'
  | 'okinawa';

export interface Spot {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  prefecture: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  sortOrder: number;
  markerIcon?: string; // preset key (e.g. "horse", "bike") or "emoji:🎯"
  markerColor?: string; // hex color (e.g. "#2563eb")
  filterRegions?: RegionId[]; // 複合リスト用：対象9地方（未指定・空は全国）
  filterPrefectures?: string[]; // 複合リスト用：対象都道府県（未指定・空は制限なし）
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CategorySpot {
  id: string;
  categoryId: string;
  spotId: string;
  importBatchId: string | null;
  createdAt: string;
}

export interface CompositeLink {
  id: string;
  compositeCategoryId: string;
  individualCategoryId: string;
  createdAt: string;
}

export type CheckInMethod = 'gps' | 'manual';

export interface Visit {
  id: string;
  spotId: string;
  visitDate: string | null; // "YYYY-MM-DD" or null (日付不明)
  memo: string;
  checkInMethod?: CheckInMethod; // 'gps' (現地達成) | 'manual' (手動・未指定時も手動扱い)
  checkInDistanceMeters?: number; // GPSチェックイン時の距離(m)
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CsvImportBatch {
  id: string;
  categoryId: string;
  categoryNameSnapshot: string;
  fileName: string;
  importedAt: string;
  addedSpotCount: number;
  reusedSpotCount: number;
  linkedCount: number;
  skippedAlreadyLinkedCount: number;
  errorCount: number;
  revertedAt: string | null;
}

export interface AppMetaRecord {
  key: string;
  value: string;
}

export interface AppDataSnapshot {
  spots: Spot[];
  categories: Category[];
  categorySpots: CategorySpot[];
  compositeLinks: CompositeLink[];
  visits: Visit[];
  csvImportBatches: CsvImportBatch[];
  lastBackupAt: string | null;
}

export interface BackupPayload {
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  data: {
    spots: Spot[];
    categories: Category[];
    categorySpots: CategorySpot[];
    compositeLinks: CompositeLink[];
    visits: Visit[];
    csvImportBatches: CsvImportBatch[];
  };
}

export interface VisitSummary {
  isVisited: boolean;
  visitCount: number;
  firstVisitDate: string | null;
  lastVisitDate: string | null;
  hasVisitedToday: boolean;
  hasGpsAchieved: boolean;
  gpsAchievedCount: number;
  latestGpsDate: string | null;
  hasGpsVisitedToday: boolean;
  sortedVisits: Visit[];
}

export interface ConquestStats {
  totalCount: number;
  visitedCount: number;
  gpsAchievedCount: number;
  totalVisits: number;
  rate: number; // 0.0 - 100.0 (max 99.9 when visitedCount < totalCount)
  rateText: string; // e.g. "42.5%"
}

export interface PrefectureStats {
  prefecture: string;
  regionId: RegionId;
  stats: ConquestStats;
}

export interface RegionStats {
  regionId: RegionId;
  regionName: string;
  stats: ConquestStats;
  prefectures: PrefectureStats[];
}

export type VisitFilterStatus = 'all' | 'visited' | 'unvisited';
