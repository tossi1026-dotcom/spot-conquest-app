import { isValidPrefecture, REGIONS } from '../data/regions';
import { SCHEMA_VERSION, type BackupPayload } from '../types/models';
import { isValidDateString } from './visits';

const VALID_REGION_IDS = new Set<string>(REGIONS.map((r) => r.id));

export interface DataCountsSummary {
  activeSpots: number;
  trashedSpots: number;
  activeCategories: number;
  trashedCategories: number;
  activeVisits: number;
  trashedVisits: number;
  csvImportBatches: number;
}

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  payload?: BackupPayload;
  counts?: DataCountsSummary;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

function isNullableString(v: unknown): v is string | null {
  return v === null || typeof v === 'string';
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function summarizeDataCounts(data: BackupPayload['data']): DataCountsSummary {
  return {
    activeSpots: data.spots.filter((s) => s.deletedAt === null).length,
    trashedSpots: data.spots.filter((s) => s.deletedAt !== null).length,
    activeCategories: data.categories.filter((c) => c.deletedAt === null).length,
    trashedCategories: data.categories.filter((c) => c.deletedAt !== null).length,
    activeVisits: data.visits.filter((v) => v.deletedAt === null).length,
    trashedVisits: data.visits.filter((v) => v.deletedAt !== null).length,
    csvImportBatches: data.csvImportBatches.length,
  };
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  const errors: string[] = [];

  if (!isObject(raw)) {
    return { valid: false, errors: ['JSONのルートがオブジェクト形式ではありません。'] };
  }

  if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion)) {
    errors.push('schemaVersion が存在しないか数値ではありません。');
  } else if (raw.schemaVersion !== SCHEMA_VERSION) {
    errors.push(
      `未対応のデータ構造バージョンです（ファイル: v${raw.schemaVersion} / 対応: v${SCHEMA_VERSION}）。`,
    );
  }

  if (!isString(raw.exportedAt)) {
    errors.push('exportedAt（出力日時）が不正です。');
  }

  if (!isObject(raw.data)) {
    errors.push('data オブジェクトが存在しません。');
    return { valid: false, errors };
  }

  const d = raw.data;
  const requiredArrays = [
    'spots',
    'categories',
    'categorySpots',
    'compositeLinks',
    'visits',
    'csvImportBatches',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(d[key])) {
      errors.push(`data.${key} が配列ではありません。`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const spots = d.spots as unknown[];
  const categories = d.categories as unknown[];
  const categorySpots = d.categorySpots as unknown[];
  const compositeLinks = d.compositeLinks as unknown[];
  const visits = d.visits as unknown[];
  const csvImportBatches = d.csvImportBatches as unknown[];

  const spotIds = new Set<string>();
  for (let i = 0; i < spots.length; i += 1) {
    const item = spots[i];
    if (!isObject(item)) {
      errors.push(`spots[${i}] が不正な形式です。`);
      continue;
    }
    if (!isString(item.id) || !item.id) errors.push(`spots[${i}].id が不正です。`);
    else if (spotIds.has(item.id)) errors.push(`spots に重複ID（${item.id}）があります。`);
    else spotIds.add(item.id);

    if (!isString(item.name) || !item.name.trim()) errors.push(`spots[${i}].name が不正です。`);
    if (!isFiniteNumber(item.latitude) || item.latitude < -90 || item.latitude > 90) {
      errors.push(`spots[${i}].latitude が不正です。`);
    }
    if (!isFiniteNumber(item.longitude) || item.longitude < -180 || item.longitude > 180) {
      errors.push(`spots[${i}].longitude が不正です。`);
    }
    if (!isString(item.prefecture) || !isValidPrefecture(item.prefecture)) {
      errors.push(`spots[${i}].prefecture が不正です。`);
    }
    if (!isString(item.createdAt) || !isString(item.updatedAt) || !isNullableString(item.deletedAt)) {
      errors.push(`spots[${i}] の日時項目が不正です。`);
    }
  }

  const categoryIds = new Set<string>();
  for (let i = 0; i < categories.length; i += 1) {
    const item = categories[i];
    if (!isObject(item)) {
      errors.push(`categories[${i}] が不正な形式です。`);
      continue;
    }
    if (!isString(item.id) || !item.id) errors.push(`categories[${i}].id が不正です。`);
    else if (categoryIds.has(item.id)) errors.push(`categories に重複ID（${item.id}）があります。`);
    else categoryIds.add(item.id);

    if (!isString(item.name) || !item.name.trim()) errors.push(`categories[${i}].name が不正です。`);
    if (item.type !== 'individual' && item.type !== 'composite') {
      errors.push(`categories[${i}].type が不正です。`);
    }
    if (!isFiniteNumber(item.sortOrder)) errors.push(`categories[${i}].sortOrder が不正です。`);
    if (item.markerIcon !== undefined && !isString(item.markerIcon)) {
      errors.push(`categories[${i}].markerIcon が不正です。`);
    }
    if (item.markerColor !== undefined && !isString(item.markerColor)) {
      errors.push(`categories[${i}].markerColor が不正です。`);
    }
    if (item.filterRegions !== undefined) {
      if (
        !Array.isArray(item.filterRegions) ||
        item.filterRegions.some((r) => !isString(r) || !VALID_REGION_IDS.has(r))
      ) {
        errors.push(`categories[${i}].filterRegions が不正です。`);
      }
    }
    if (item.filterPrefectures !== undefined) {
      if (
        !Array.isArray(item.filterPrefectures) ||
        item.filterPrefectures.some((p) => !isString(p) || !isValidPrefecture(p))
      ) {
        errors.push(`categories[${i}].filterPrefectures が不正です。`);
      }
    }
    if (!isString(item.createdAt) || !isString(item.updatedAt) || !isNullableString(item.deletedAt)) {
      errors.push(`categories[${i}] の日時項目が不正です。`);
    }
  }

  const csIds = new Set<string>();
  for (let i = 0; i < categorySpots.length; i += 1) {
    const item = categorySpots[i];
    if (!isObject(item)) {
      errors.push(`categorySpots[${i}] が不正な形式です。`);
      continue;
    }
    if (!isString(item.id) || !item.id) errors.push(`categorySpots[${i}].id が不正です。`);
    else if (csIds.has(item.id)) errors.push(`categorySpots に重複IDがあります。`);
    else csIds.add(item.id);

    if (!isString(item.categoryId) || !categoryIds.has(item.categoryId)) {
      errors.push(`categorySpots[${i}].categoryId が存在しないカテゴリーを参照しています。`);
    }
    if (!isString(item.spotId) || !spotIds.has(item.spotId)) {
      errors.push(`categorySpots[${i}].spotId が存在しないスポットを参照しています。`);
    }
    if (!isNullableString(item.importBatchId) || !isString(item.createdAt)) {
      errors.push(`categorySpots[${i}] の項目が不正です。`);
    }
  }

  const clIds = new Set<string>();
  for (let i = 0; i < compositeLinks.length; i += 1) {
    const item = compositeLinks[i];
    if (!isObject(item)) {
      errors.push(`compositeLinks[${i}] が不正な形式です。`);
      continue;
    }
    if (!isString(item.id) || !item.id) errors.push(`compositeLinks[${i}].id が不正です。`);
    else if (clIds.has(item.id)) errors.push(`compositeLinks に重複IDがあります。`);
    else clIds.add(item.id);

    if (!isString(item.compositeCategoryId) || !categoryIds.has(item.compositeCategoryId)) {
      errors.push(`compositeLinks[${i}].compositeCategoryId の参照先が存在しません。`);
    }
    if (!isString(item.individualCategoryId) || !categoryIds.has(item.individualCategoryId)) {
      errors.push(`compositeLinks[${i}].individualCategoryId の参照先が存在しません。`);
    }
    if (!isString(item.createdAt)) {
      errors.push(`compositeLinks[${i}].createdAt が不正です。`);
    }
  }

  const visitIds = new Set<string>();
  for (let i = 0; i < visits.length; i += 1) {
    const item = visits[i];
    if (!isObject(item)) {
      errors.push(`visits[${i}] が不正な形式です。`);
      continue;
    }
    if (!isString(item.id) || !item.id) errors.push(`visits[${i}].id が不正です。`);
    else if (visitIds.has(item.id)) errors.push(`visits に重複IDがあります。`);
    else visitIds.add(item.id);

    if (!isString(item.spotId) || !spotIds.has(item.spotId)) {
      errors.push(`visits[${i}].spotId が存在しないスポットを参照しています。`);
    }
    if (item.visitDate !== null && (!isString(item.visitDate) || !isValidDateString(item.visitDate))) {
      errors.push(`visits[${i}].visitDate が不正です。`);
    }
    if (!isString(item.memo)) {
      errors.push(`visits[${i}].memo が不正です。`);
    }
    if (
      item.checkInMethod !== undefined &&
      item.checkInMethod !== 'gps' &&
      item.checkInMethod !== 'manual'
    ) {
      errors.push(`visits[${i}].checkInMethod が不正です。`);
    }
    if (
      item.checkInDistanceMeters !== undefined &&
      (!isFiniteNumber(item.checkInDistanceMeters) || item.checkInDistanceMeters < 0)
    ) {
      errors.push(`visits[${i}].checkInDistanceMeters が不正です。`);
    }
    if (!isString(item.createdAt) || !isString(item.updatedAt) || !isNullableString(item.deletedAt)) {
      errors.push(`visits[${i}] の日時項目が不正です。`);
    }
  }

  const batchIds = new Set<string>();
  for (let i = 0; i < csvImportBatches.length; i += 1) {
    const item = csvImportBatches[i];
    if (!isObject(item)) {
      errors.push(`csvImportBatches[${i}] が不正な形式です。`);
      continue;
    }
    if (!isString(item.id) || !item.id) errors.push(`csvImportBatches[${i}].id が不正です。`);
    else if (batchIds.has(item.id)) errors.push(`csvImportBatches に重複IDがあります。`);
    else batchIds.add(item.id);

    if (
      !isString(item.categoryId) ||
      !isString(item.categoryNameSnapshot) ||
      !isString(item.fileName) ||
      !isString(item.importedAt) ||
      !isNullableString(item.revertedAt)
    ) {
      errors.push(`csvImportBatches[${i}] の基本項目が不正です。`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors: errors.slice(0, 15) };
  }

  const payload = raw as unknown as BackupPayload;
  return {
    valid: true,
    errors: [],
    payload,
    counts: summarizeDataCounts(payload.data),
  };
}

export function formatBackupFilename(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `spot-conquest-backup-${y}${m}${d}-${hh}${mm}.json`;
}
