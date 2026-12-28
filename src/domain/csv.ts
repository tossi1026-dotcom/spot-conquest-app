import Papa from 'papaparse';
import { isValidPrefecture } from '../data/regions';
import type { Spot } from '../types/models';

export const EXACT_MATCH_DISTANCE_METERS = 100;
export const NEAR_MATCH_DISTANCE_METERS = 200;

/**
 * 比較用のスポット名正規化：
 * - 前後の空白除去
 * - 全角英数記号（U+FF01..U+FF5E）を半角化
 * - 全角スペース・連続空白を半角スペース1つへ統一
 * - 英字は小文字化
 */
export function normalizeSpotName(name: string): string {
  return name
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Haversine公式による2点間の測地線距離（メートル）
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface CsvRowError {
  rowNumber: number;
  rawLine: string;
  reasons: string[];
}

export type CsvRowStatus =
  | 'new'
  | 'exact_match'
  | 'already_linked'
  | 'same_name_diff_location'
  | 'near_location_diff_name'
  | 'csv_internal_duplicate';

export interface CsvCandidateMatch {
  spot: Spot;
  distanceMeters: number;
  reason: string;
}

export interface CsvAnalyzedRow {
  rowNumber: number;
  name: string;
  latitude: number;
  longitude: number;
  prefecture: string;
  status: CsvRowStatus;
  matchedSpot?: Spot;
  distanceMeters?: number;
  candidates: CsvCandidateMatch[];
  duplicateOfCsvRowNumber?: number;
  reasonText: string;
  defaultAction: 'new' | 'reuse' | 'skip';
}

export interface CsvAnalysisResult {
  validRows: CsvAnalyzedRow[];
  errors: CsvRowError[];
  summary: {
    totalDataRows: number;
    newCount: number;
    exactMatchCount: number;
    alreadyLinkedCount: number;
    needsReviewCount: number;
    errorCount: number;
  };
}

function isHeaderRow(cols: string[]): boolean {
  const c0 = (cols[0] ?? '').trim();
  const c1 = (cols[1] ?? '').trim();
  const c2 = (cols[2] ?? '').trim();
  const c3 = (cols[3] ?? '').trim();
  return (
    (c0 === 'スポット名' || c0.toLowerCase() === 'name') &&
    (c1 === '緯度' || c1.toLowerCase() === 'latitude' || c1.toLowerCase() === 'lat') &&
    (c2 === '経度' || c2.toLowerCase() === 'longitude' || c2.toLowerCase() === 'lng') &&
    (c3 === '都道府県' || c3.toLowerCase() === 'prefecture')
  );
}

export function analyzeCsvImport(
  csvText: string,
  existingActiveSpots: Spot[],
  existingCategorySpotIds: Set<string>,
): CsvAnalysisResult {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<string[]>(cleaned, {
    skipEmptyLines: 'greedy',
  });

  const rows = parsed.data;
  const errors: CsvRowError[] = [];
  const validRows: CsvAnalyzedRow[] = [];

  if (rows.length === 0) {
    return {
      validRows,
      errors,
      summary: {
        totalDataRows: 0,
        newCount: 0,
        exactMatchCount: 0,
        alreadyLinkedCount: 0,
        needsReviewCount: 0,
        errorCount: 0,
      },
    };
  }

  const startIndex = isHeaderRow(rows[0]) ? 1 : 0;

  const existingNormalized = existingActiveSpots.map((spot) => ({
    spot,
    normName: normalizeSpotName(spot.name),
  }));

  const seenValidRows: {
    rowNumber: number;
    name: string;
    normName: string;
    latitude: number;
    longitude: number;
    prefecture: string;
  }[] = [];

  for (let i = startIndex; i < rows.length; i += 1) {
    const rowNumber = i + 1; // 1-indexed file line number
    const cols = rows[i];
    const rawLine = cols.join(',');
    const reasons: string[] = [];

    if (cols.length < 4) {
      errors.push({
        rowNumber,
        rawLine,
        reasons: ['必要な列（スポット名,緯度,経度,都道府県）が不足しています。'],
      });
      continue;
    }

    const name = (cols[0] ?? '').trim();
    const latStr = (cols[1] ?? '').trim();
    const lngStr = (cols[2] ?? '').trim();
    const prefecture = (cols[3] ?? '').trim();

    if (!name) {
      reasons.push('スポット名が未入力です。');
    }

    let lat = NaN;
    let lng = NaN;

    if (!latStr) {
      reasons.push('緯度が未入力です。');
    } else {
      lat = Number(latStr);
      if (!Number.isFinite(lat)) {
        reasons.push('緯度が数値ではありません。');
      } else if (lat < -90 || lat > 90) {
        reasons.push('緯度が範囲外（-90〜90）です。');
      }
    }

    if (!lngStr) {
      reasons.push('経度が未入力です。');
    } else {
      lng = Number(lngStr);
      if (!Number.isFinite(lng)) {
        reasons.push('経度が数値ではありません。');
      } else if (lng < -180 || lng > 180) {
        reasons.push('経度が範囲外（-180〜180）です。');
      }
    }

    if (!prefecture) {
      reasons.push('都道府県が未入力です。');
    } else if (!isValidPrefecture(prefecture)) {
      reasons.push(`都道府県が不正です（"${prefecture}"）。`);
    }

    if (reasons.length > 0) {
      errors.push({ rowNumber, rawLine, reasons });
      continue;
    }

    const normName = normalizeSpotName(name);

    // 1. Check CSV-internal duplicates against earlier valid rows
    let internalDupRow: number | undefined;
    for (const prev of seenValidRows) {
      const dist = haversineDistanceMeters(lat, lng, prev.latitude, prev.longitude);
      if (prev.normName === normName || dist <= NEAR_MATCH_DISTANCE_METERS) {
        internalDupRow = prev.rowNumber;
        break;
      }
    }

    // 2. Check against existing spots
    let exactMatch: { spot: Spot; distanceMeters: number } | undefined;
    const sameNameDiffCandidates: CsvCandidateMatch[] = [];
    const nearDiffNameCandidates: CsvCandidateMatch[] = [];

    for (const entry of existingNormalized) {
      const dist = haversineDistanceMeters(lat, lng, entry.spot.latitude, entry.spot.longitude);
      const sameName = entry.normName === normName;
      const samePref = entry.spot.prefecture === prefecture;

      if (sameName && samePref && dist <= EXACT_MATCH_DISTANCE_METERS) {
        if (!exactMatch || dist < exactMatch.distanceMeters) {
          exactMatch = { spot: entry.spot, distanceMeters: dist };
        }
      } else if (sameName) {
        sameNameDiffCandidates.push({
          spot: entry.spot,
          distanceMeters: dist,
          reason: !samePref
            ? `同名の既存スポット（${entry.spot.prefecture} / 距離約${Math.round(dist)}m）`
            : `同名の既存スポット（距離約${Math.round(dist)}m）`,
        });
      } else if (dist <= NEAR_MATCH_DISTANCE_METERS) {
        nearDiffNameCandidates.push({
          spot: entry.spot,
          distanceMeters: dist,
          reason: `近接する既存スポット（${entry.spot.name} / 距離約${Math.round(dist)}m）`,
        });
      }
    }

    seenValidRows.push({
      rowNumber,
      name,
      normName,
      latitude: lat,
      longitude: lng,
      prefecture,
    });

    if (internalDupRow !== undefined) {
      const candidates = [...sameNameDiffCandidates, ...nearDiffNameCandidates];
      if (exactMatch) {
        candidates.unshift({
          spot: exactMatch.spot,
          distanceMeters: exactMatch.distanceMeters,
          reason: `既存スポット一致（${exactMatch.spot.name}）`,
        });
      }
      validRows.push({
        rowNumber,
        name,
        latitude: lat,
        longitude: lng,
        prefecture,
        status: 'csv_internal_duplicate',
        matchedSpot: exactMatch?.spot,
        candidates,
        duplicateOfCsvRowNumber: internalDupRow,
        reasonText: `CSV内の ${internalDupRow} 行目と重複候補です。`,
        defaultAction: 'skip',
      });
    } else if (exactMatch) {
      const alreadyLinked = existingCategorySpotIds.has(exactMatch.spot.id);
      validRows.push({
        rowNumber,
        name,
        latitude: lat,
        longitude: lng,
        prefecture,
        status: alreadyLinked ? 'already_linked' : 'exact_match',
        matchedSpot: exactMatch.spot,
        distanceMeters: exactMatch.distanceMeters,
        candidates: [],
        reasonText: alreadyLinked
          ? `このリストにすでに登録済みです（${exactMatch.spot.name}）。`
          : `既存スポット「${exactMatch.spot.name}」を利用します（距離約${Math.round(exactMatch.distanceMeters)}m）。`,
        defaultAction: alreadyLinked ? 'skip' : 'reuse',
      });
    } else if (sameNameDiffCandidates.length > 0) {
      sameNameDiffCandidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
      validRows.push({
        rowNumber,
        name,
        latitude: lat,
        longitude: lng,
        prefecture,
        status: 'same_name_diff_location',
        matchedSpot: sameNameDiffCandidates[0].spot,
        distanceMeters: sameNameDiffCandidates[0].distanceMeters,
        candidates: sameNameDiffCandidates,
        reasonText: `同名の既存スポットがありますが座標（または都道府県）が異なります。`,
        defaultAction: 'reuse',
      });
    } else if (nearDiffNameCandidates.length > 0) {
      nearDiffNameCandidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
      validRows.push({
        rowNumber,
        name,
        latitude: lat,
        longitude: lng,
        prefecture,
        status: 'near_location_diff_name',
        matchedSpot: nearDiffNameCandidates[0].spot,
        distanceMeters: nearDiffNameCandidates[0].distanceMeters,
        candidates: nearDiffNameCandidates,
        reasonText: `200m以内に別名の既存スポットがあります（${nearDiffNameCandidates[0].spot.name}）。`,
        defaultAction: 'new',
      });
    } else {
      validRows.push({
        rowNumber,
        name,
        latitude: lat,
        longitude: lng,
        prefecture,
        status: 'new',
        candidates: [],
        reasonText: '新規スポットとして登録します。',
        defaultAction: 'new',
      });
    }
  }

  const newCount = validRows.filter((r) => r.status === 'new').length;
  const exactMatchCount = validRows.filter((r) => r.status === 'exact_match').length;
  const alreadyLinkedCount = validRows.filter((r) => r.status === 'already_linked').length;
  const needsReviewCount = validRows.filter(
    (r) =>
      r.status === 'same_name_diff_location' ||
      r.status === 'near_location_diff_name' ||
      r.status === 'csv_internal_duplicate',
  ).length;

  return {
    validRows,
    errors,
    summary: {
      totalDataRows: validRows.length + errors.length,
      newCount,
      exactMatchCount,
      alreadyLinkedCount,
      needsReviewCount,
      errorCount: errors.length,
    },
  };
}

export function exportSpotsToCsv(spots: Spot[]): string {
  const data = spots.map((s) => [s.name, String(s.latitude), String(s.longitude), s.prefecture]);
  const csv = Papa.unparse(
    {
      fields: ['スポット名', '緯度', '経度', '都道府県'],
      data,
    },
    { newline: '\r\n' },
  );
  return `\uFEFF${csv}`;
}

export function getSampleCsvContent(): string {
  return `\uFEFFスポット名,緯度,経度,都道府県\r\n東京競馬場,35.6628,139.4857,東京都\r\n京都競馬場,34.9079,135.7267,京都府\r\n`;
}
