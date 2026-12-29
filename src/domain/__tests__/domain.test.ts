import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MARKER_COLOR,
  DEFAULT_MARKER_ICON,
  encodeCustomEmoji,
  resolveSpotMarkerStyle,
} from '../../data/markerStyles';
import {
  calculateConquestRate,
  calculateRegionStats,
  calculateStatsForSpots,
  formatCategoryAreaBadge,
  getCategoryActiveSpots,
} from '../conquest';
import {
  analyzeCsvImport,
  exportSpotsToCsv,
  haversineDistanceMeters,
  normalizeSpotName,
} from '../csv';
import { validateBackupPayload } from '../backup';
import { evaluateGpsCheckIn, findNearbySpots } from '../gps';
import { groupActiveVisitsBySpot, isFutureDate, isValidDateString, summarizeSpotVisits } from '../visits';
import type { AppDataSnapshot, BackupPayload, Spot, Visit } from '../../types/models';

const now = '2026-12-28T06:00:00.000Z';

function makeSpot(partial: Partial<Spot> & { id: string; name: string; prefecture: string }): Spot {
  return {
    latitude: 35.6628,
    longitude: 139.4857,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...partial,
  };
}

function makeVisit(partial: Partial<Visit> & { id: string; spotId: string }): Visit {
  return {
    visitDate: '2026-10-11',
    memo: '',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...partial,
  };
}

describe('制覇率・9地方集計ロジック', () => {
  it('小数第1位・0件時0.0%・未制覇時は最大99.9%・全達成時のみ100.0%となる', () => {
    expect(calculateConquestRate(0, 0)).toEqual({ rate: 0, rateText: '0.0%' });
    expect(calculateConquestRate(0, 10)).toEqual({ rate: 0, rateText: '0.0%' });
    expect(calculateConquestRate(17, 40)).toEqual({ rate: 42.5, rateText: '42.5%' });
    expect(calculateConquestRate(1, 3)).toEqual({ rate: 33.3, rateText: '33.3%' });
    expect(calculateConquestRate(999, 1000)).toEqual({ rate: 99.9, rateText: '99.9%' });
    expect(calculateConquestRate(9999, 10000)).toEqual({ rate: 99.9, rateText: '99.9%' });
    expect(calculateConquestRate(10, 10)).toEqual({ rate: 100, rateText: '100.0%' });
  });

  it('複合リストで重複スポットを二重カウントせず、ごみ箱内の個別リスト・スポットを除外する', () => {
    const s1 = makeSpot({ id: 's1', name: '東京競馬場', prefecture: '東京都' });
    const s2 = makeSpot({ id: 's2', name: '大井競馬場', prefecture: '東京都' });
    const s3 = makeSpot({ id: 's3', name: 'ごみ箱スポット', prefecture: '京都府', deletedAt: now });
    const s4 = makeSpot({ id: 's4', name: '沖縄スポット', prefecture: '沖縄県' });

    const snapshot: AppDataSnapshot = {
      spots: [s1, s2, s3, s4],
      categories: [
        { id: 'c1', name: '全国競馬', type: 'individual', sortOrder: 0, createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'c2', name: '関東競馬', type: 'individual', sortOrder: 1, createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'c3', name: '削除済みリスト', type: 'individual', sortOrder: 2, createdAt: now, updatedAt: now, deletedAt: now },
        { id: 'comp', name: 'ギャンブラー', type: 'composite', sortOrder: 3, createdAt: now, updatedAt: now, deletedAt: null },
      ],
      categorySpots: [
        { id: 'cs1', categoryId: 'c1', spotId: 's1', importBatchId: null, createdAt: now },
        { id: 'cs2', categoryId: 'c1', spotId: 's2', importBatchId: null, createdAt: now },
        { id: 'cs3', categoryId: 'c1', spotId: 's3', importBatchId: null, createdAt: now },
        // s1 overlaps in c1 and c2
        { id: 'cs4', categoryId: 'c2', spotId: 's1', importBatchId: null, createdAt: now },
        // s4 is only in trashed c3
        { id: 'cs5', categoryId: 'c3', spotId: 's4', importBatchId: null, createdAt: now },
      ],
      compositeLinks: [
        { id: 'cl1', compositeCategoryId: 'comp', individualCategoryId: 'c1', createdAt: now },
        { id: 'cl2', compositeCategoryId: 'comp', individualCategoryId: 'c2', createdAt: now },
        { id: 'cl3', compositeCategoryId: 'comp', individualCategoryId: 'c3', createdAt: now },
      ],
      visits: [
        makeVisit({ id: 'v1', spotId: 's1', visitDate: '2026-05-01' }),
        makeVisit({ id: 'v2', spotId: 's1', visitDate: '2026-10-01' }),
      ],
      csvImportBatches: [],
      lastBackupAt: null,
    };

    const compSpots = getCategoryActiveSpots('comp', snapshot);
    expect(compSpots.map((s) => s.id).sort()).toEqual(['s1', 's2']);

    const visitsMap = groupActiveVisitsBySpot(snapshot.visits);
    const stats = calculateStatsForSpots(compSpots, visitsMap);
    expect(stats.totalCount).toBe(2);
    expect(stats.visitedCount).toBe(1);
    expect(stats.totalVisits).toBe(2);
    expect(stats.rateText).toBe('50.0%');
  });

  it('9地方区分で九州と沖縄が分離して集計される', () => {
    const spots = [
      makeSpot({ id: 's1', name: '福岡スポット', prefecture: '福岡県' }),
      makeSpot({ id: 's2', name: '沖縄スポット', prefecture: '沖縄県' }),
    ];
    const visitsMap = groupActiveVisitsBySpot([
      makeVisit({ id: 'v1', spotId: 's2', visitDate: '2026-08-01' }),
    ]);

    const regions = calculateRegionStats(spots, visitsMap);
    expect(regions.map((r) => r.regionId)).toEqual(['kyushu', 'okinawa']);
    expect(regions[0].regionName).toBe('九州');
    expect(regions[0].stats.rateText).toBe('0.0%');
    expect(regions[1].regionName).toBe('沖縄');
    expect(regions[1].stats.rateText).toBe('100.0%');
  });
});

describe('訪問履歴・日付集計ロジック', () => {
  it('日付あり新しい順→日付不明下部の並び順、初回/最終日は日付ありのみで算出される', () => {
    const visits: Visit[] = [
      makeVisit({ id: 'u1', spotId: 's1', visitDate: null, createdAt: '2026-01-01T00:00:00Z' }),
      makeVisit({ id: 'd1', spotId: 's1', visitDate: '2024-05-12', createdAt: '2026-01-02T00:00:00Z' }),
      makeVisit({ id: 'u2', spotId: 's1', visitDate: null, createdAt: '2026-02-01T00:00:00Z' }),
      makeVisit({ id: 'd2', spotId: 's1', visitDate: '2026-10-11', createdAt: '2026-01-03T00:00:00Z' }),
      makeVisit({ id: 'trashed', spotId: 's1', visitDate: '2026-12-28', deletedAt: now }),
    ];

    const summary = summarizeSpotVisits(visits, '2026-12-28');
    expect(summary.isVisited).toBe(true);
    expect(summary.visitCount).toBe(4);
    expect(summary.firstVisitDate).toBe('2024-05-12');
    expect(summary.lastVisitDate).toBe('2026-10-11');
    expect(summary.hasVisitedToday).toBe(false);
    expect(summary.sortedVisits.map((v) => v.id)).toEqual(['d2', 'd1', 'u2', 'u1']);
  });

  it('日付不明のみの場合は初回/最終日がnullで訪問回数のみカウントされる', () => {
    const visits: Visit[] = [
      makeVisit({ id: 'u1', spotId: 's1', visitDate: null }),
      makeVisit({ id: 'u2', spotId: 's1', visitDate: null }),
    ];
    const summary = summarizeSpotVisits(visits, '2026-12-28');
    expect(summary.isVisited).toBe(true);
    expect(summary.visitCount).toBe(2);
    expect(summary.firstVisitDate).toBeNull();
    expect(summary.lastVisitDate).toBeNull();
  });

  it('不正日付・未来日を検出できる', () => {
    expect(isValidDateString('2026-02-28')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isFutureDate('2026-12-29', '2026-12-28')).toBe(true);
    expect(isFutureDate('2026-12-28', '2026-12-28')).toBe(false);
  });
});

describe('CSV解析・重複判定ロジック', () => {
  it('名称正規化とHaversine距離計算が正しく動作する', () => {
    expect(normalizeSpotName('　ＪＲＡ　東京競馬場 ')).toBe('jra 東京競馬場');
    const dist = haversineDistanceMeters(35.6628, 139.4857, 35.6632, 139.4857);
    expect(dist).toBeGreaterThan(30);
    expect(dist).toBeLessThan(60);
  });

  it('完全一致(100m以内)・同名別座標(100m超)・近接別名(200m以内)・CSV内重複・エラー行を分類する', () => {
    const existing: Spot[] = [
      makeSpot({ id: 'e1', name: '東京競馬場', latitude: 35.6628, longitude: 139.4857, prefecture: '東京都' }),
      makeSpot({ id: 'e2', name: '京都競馬場', latitude: 34.9079, longitude: 135.7267, prefecture: '京都府' }),
      makeSpot({ id: 'e3', name: '東京タワー', latitude: 35.6586, longitude: 139.7454, prefecture: '東京都' }),
    ];

    const csv = [
      'スポット名,緯度,経度,都道府県',
      // Exact match (within ~44m) & already linked
      '東京競馬場,35.6632,139.4857,東京都',
      // Exact match not yet linked
      '京都競馬場,34.9079,135.7267,京都府',
      // Same name > 100m away
      '東京タワー,35.6650,139.7454,東京都',
      // Different name within 200m of 東京タワー (~55m)
      'Tokyo Tower,35.6591,139.7454,東京都',
      // Brand new spot
      '札幌競馬場,43.0764,141.3247,北海道',
      // CSV internal duplicate of 札幌競馬場
      '札幌競馬場,43.0765,141.3247,北海道',
      // Error row: invalid prefecture & latitude out of range
      'エラー場,120,139.0,存在しない県',
    ].join('\n');

    const analysis = analyzeCsvImport(csv, existing, new Set(['e1']));

    expect(analysis.errors).toHaveLength(1);
    expect(analysis.errors[0].rowNumber).toBe(8);
    expect(analysis.validRows.map((r) => r.status)).toEqual([
      'already_linked',
      'exact_match',
      'same_name_diff_location',
      'near_location_diff_name',
      'new',
      'csv_internal_duplicate',
    ]);

    const exported = exportSpotsToCsv([existing[0]]);
    expect(exported).toContain('スポット名,緯度,経度,都道府県');
    expect(exported).toContain('東京競馬場,35.6628,139.4857,東京都');
  });
});

describe('JSONバックアップ事前検証ロジック', () => {
  it('破損・参照切れ・未対応バージョンのJSONを拒否し、正常JSONを許可する', () => {
    expect(validateBackupPayload(null).valid).toBe(false);
    expect(validateBackupPayload({ schemaVersion: 99, exportedAt: now, data: {} }).valid).toBe(false);

    const brokenRef: BackupPayload = {
      schemaVersion: 1,
      appVersion: '1.0.0',
      exportedAt: now,
      data: {
        spots: [],
        categories: [],
        categorySpots: [],
        compositeLinks: [],
        visits: [makeVisit({ id: 'v1', spotId: 'non-existent' })],
        csvImportBatches: [],
      },
    };
    const brokenResult = validateBackupPayload(brokenRef);
    expect(brokenResult.valid).toBe(false);
    expect(brokenResult.errors.some((e) => e.includes('spotId'))).toBe(true);

    const validPayload: BackupPayload = {
      schemaVersion: 1,
      appVersion: '1.0.0',
      exportedAt: now,
      data: {
        spots: [makeSpot({ id: 's1', name: '東京競馬場', prefecture: '東京都' })],
        categories: [
          {
            id: 'c1',
            name: '全国競馬',
            type: 'individual',
            sortOrder: 0,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
        ],
        categorySpots: [
          { id: 'cs1', categoryId: 'c1', spotId: 's1', importBatchId: null, createdAt: now },
        ],
        compositeLinks: [],
        visits: [makeVisit({ id: 'v1', spotId: 's1', visitDate: '2026-05-01', memo: '観戦' })],
        csvImportBatches: [],
      },
    };
    const okResult = validateBackupPayload(validPayload);
    expect(okResult.valid).toBe(true);
    expect(okResult.counts?.activeSpots).toBe(1);
    expect(okResult.counts?.activeVisits).toBe(1);
  });
});

describe('リスト別地図マーク・色解決ロジック', () => {
  it('個別・複合・全スポット表示時にリストのアイコンと色を正しく解決する', () => {
    const s1 = makeSpot({ id: 's1', name: '東京競馬場', prefecture: '東京都' });
    const s2 = makeSpot({ id: 's2', name: '川口オート', prefecture: '埼玉県' });
    const s3 = makeSpot({ id: 's3', name: '未所属スポット', prefecture: '千葉県' });

    const snapshot: AppDataSnapshot = {
      spots: [s1, s2, s3],
      categories: [
        {
          id: 'c-jra',
          name: '中央競馬場',
          type: 'individual',
          sortOrder: 0,
          markerIcon: 'horse',
          markerColor: '#2563eb',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        {
          id: 'c-auto',
          name: 'オートレース場',
          type: 'individual',
          sortOrder: 1,
          markerIcon: 'bike',
          markerColor: '#1e293b',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        {
          id: 'c-custom',
          name: 'カスタム絵文字リスト',
          type: 'individual',
          sortOrder: 2,
          markerIcon: encodeCustomEmoji('🐴'),
          markerColor: '#dc2626',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        {
          id: 'comp',
          name: 'ギャンブラー制覇',
          type: 'composite',
          sortOrder: 3,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ],
      categorySpots: [
        { id: 'cs1', categoryId: 'c-jra', spotId: 's1', importBatchId: null, createdAt: now },
        { id: 'cs2', categoryId: 'c-custom', spotId: 's1', importBatchId: null, createdAt: now },
        { id: 'cs3', categoryId: 'c-auto', spotId: 's2', importBatchId: null, createdAt: now },
      ],
      compositeLinks: [
        { id: 'cl1', compositeCategoryId: 'comp', individualCategoryId: 'c-jra', createdAt: now },
        { id: 'cl2', compositeCategoryId: 'comp', individualCategoryId: 'c-auto', createdAt: now },
      ],
      visits: [],
      csvImportBatches: [],
      lastBackupAt: null,
    };

    // 個別リスト表示時はそのリストの設定
    expect(resolveSpotMarkerStyle('s1', 'c-custom', snapshot)).toMatchObject({
      icon: 'emoji:🐴',
      color: '#dc2626',
    });

    // 複合リスト表示時は各スポット所属の個別リスト設定（馬青・バイク黒が混在表示！）
    expect(resolveSpotMarkerStyle('s1', 'comp', snapshot)).toMatchObject({
      icon: 'horse',
      color: '#2563eb',
    });
    expect(resolveSpotMarkerStyle('s2', 'comp', snapshot)).toMatchObject({
      icon: 'bike',
      color: '#1e293b',
    });

    // 未所属スポットはデフォルト
    expect(resolveSpotMarkerStyle('s3', 'all', snapshot)).toMatchObject({
      icon: DEFAULT_MARKER_ICON,
      color: DEFAULT_MARKER_COLOR,
    });
  });
});

describe('複合リストの対象エリア絞り込み（例：近畿限定ギャンブラー）', () => {
  it('9地方・都道府県フィルタで対象エリアのスポットだけ自動抽出し、地図マークも個別リストのまま保持する', () => {
    const sTokyo = makeSpot({ id: 's-tokyo', name: '東京競馬場', prefecture: '東京都' });
    const sKyoto = makeSpot({ id: 's-kyoto', name: '京都競馬場', prefecture: '京都府' });
    const sSonoda = makeSpot({ id: 's-sonoda', name: '園田競馬場', prefecture: '兵庫県' });
    const sKawaguchi = makeSpot({ id: 's-kawaguchi', name: '川口オート', prefecture: '埼玉県' });

    const kinkiComp = {
      id: 'comp-kinki',
      name: '近畿限定ギャンブラー',
      type: 'composite' as const,
      sortOrder: 3,
      filterRegions: ['kinki' as const],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const prefComp = {
      id: 'comp-pref',
      name: '京都・埼玉テスト',
      type: 'composite' as const,
      sortOrder: 4,
      filterPrefectures: ['京都府', '埼玉県'],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const snapshot: AppDataSnapshot = {
      spots: [sTokyo, sKyoto, sSonoda, sKawaguchi],
      categories: [
        {
          id: 'c-jra',
          name: '中央競馬場',
          type: 'individual',
          sortOrder: 0,
          markerIcon: 'horse',
          markerColor: '#2563eb',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        {
          id: 'c-nar',
          name: '地方競馬場',
          type: 'individual',
          sortOrder: 1,
          markerIcon: 'horse',
          markerColor: '#dc2626',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        {
          id: 'c-auto',
          name: 'オートレース場',
          type: 'individual',
          sortOrder: 2,
          markerIcon: 'bike',
          markerColor: '#1e293b',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        kinkiComp,
        prefComp,
      ],
      categorySpots: [
        { id: 'cs1', categoryId: 'c-jra', spotId: 's-tokyo', importBatchId: null, createdAt: now },
        { id: 'cs2', categoryId: 'c-jra', spotId: 's-kyoto', importBatchId: null, createdAt: now },
        { id: 'cs3', categoryId: 'c-nar', spotId: 's-sonoda', importBatchId: null, createdAt: now },
        { id: 'cs4', categoryId: 'c-auto', spotId: 's-kawaguchi', importBatchId: null, createdAt: now },
      ],
      compositeLinks: [
        { id: 'cl1', compositeCategoryId: 'comp-kinki', individualCategoryId: 'c-jra', createdAt: now },
        { id: 'cl2', compositeCategoryId: 'comp-kinki', individualCategoryId: 'c-nar', createdAt: now },
        { id: 'cl3', compositeCategoryId: 'comp-kinki', individualCategoryId: 'c-auto', createdAt: now },
        { id: 'cl4', compositeCategoryId: 'comp-pref', individualCategoryId: 'c-jra', createdAt: now },
        { id: 'cl5', compositeCategoryId: 'comp-pref', individualCategoryId: 'c-auto', createdAt: now },
      ],
      visits: [makeVisit({ id: 'v1', spotId: 's-kyoto', visitDate: '2026-10-11' })],
      csvImportBatches: [],
      lastBackupAt: null,
    };

    const kinkiSpots = getCategoryActiveSpots('comp-kinki', snapshot);
    expect(kinkiSpots.map((s) => s.id)).toEqual(['s-kyoto', 's-sonoda']);
    expect(formatCategoryAreaBadge(kinkiComp)).toBe('近畿');

    const kinkiStats = calculateStatsForSpots(kinkiSpots, groupActiveVisitsBySpot(snapshot.visits));
    expect(kinkiStats.totalCount).toBe(2);
    expect(kinkiStats.visitedCount).toBe(1);
    expect(kinkiStats.rateText).toBe('50.0%');

    // 地図マークは中央競馬（青馬）・地方競馬（赤馬）のまま解決される
    expect(resolveSpotMarkerStyle('s-kyoto', 'comp-kinki', snapshot)).toMatchObject({
      icon: 'horse',
      color: '#2563eb',
    });
    expect(resolveSpotMarkerStyle('s-sonoda', 'comp-kinki', snapshot)).toMatchObject({
      icon: 'horse',
      color: '#dc2626',
    });

    const prefSpots = getCategoryActiveSpots('comp-pref', snapshot);
    expect(prefSpots.map((s) => s.id).sort()).toEqual(['s-kawaguchi', 's-kyoto']);
    expect(formatCategoryAreaBadge(prefComp)).toBe('京都府・埼玉県');
  });
});

describe('現地GPSチェックイン判定（500m以内）と現地達成集計', () => {
  it('500m以内なら達成許可、500m超なら拒否される', () => {
    const spot = makeSpot({
      id: 's1',
      name: '東京競馬場',
      latitude: 35.6628,
      longitude: 139.4857,
      prefecture: '東京都',
    });

    // 約110m地点 → OK
    const near = evaluateGpsCheckIn(spot, 35.6638, 139.4857);
    expect(near.allowed).toBe(true);
    expect(near.distanceMeters).toBeLessThanOrEqual(500);

    // 約1.1km地点 → NG
    const far = evaluateGpsCheckIn(spot, 35.673, 139.4857);
    expect(far.allowed).toBe(false);
    expect(far.distanceMeters).toBeGreaterThan(500);
  });

  it('手動訪問と現地達成を分けて集計できる', () => {
    const s1 = makeSpot({ id: 's1', name: '東京競馬場', prefecture: '東京都' });
    const s2 = makeSpot({ id: 's2', name: '京都競馬場', prefecture: '京都府' });
    const visitsMap = groupActiveVisitsBySpot([
      makeVisit({ id: 'v1', spotId: 's1', checkInMethod: 'gps', checkInDistanceMeters: 85 }),
      makeVisit({ id: 'v2', spotId: 's2', checkInMethod: 'manual' }),
    ]);

    const stats = calculateStatsForSpots([s1, s2], visitsMap);
    expect(stats.visitedCount).toBe(2);
    expect(stats.gpsAchievedCount).toBe(1);
  });

  it('現在地から500m以内のチェックイン可能スポットと近隣スポットを距離順に抽出する', () => {
    const sonoda = makeSpot({
      id: 'sonoda',
      name: '園田競馬場',
      latitude: 34.7655,
      longitude: 135.4449,
      prefecture: '兵庫県',
    });
    const hanshin = makeSpot({
      id: 'hanshin',
      name: '阪神競馬場',
      latitude: 34.7782,
      longitude: 135.3619,
      prefecture: '兵庫県',
    });
    const kyoto = makeSpot({
      id: 'kyoto',
      name: '京都競馬場',
      latitude: 34.9079,
      longitude: 135.7267,
      prefecture: '京都府',
    });

    // 園田競馬場のすぐ近く（約15m）
    const nearby = findNearbySpots([kyoto, hanshin, sonoda], 34.7656, 135.445);
    expect(nearby.checkInReady.map((x) => x.spot.id)).toEqual(['sonoda']);
    expect(nearby.nearestOutside.map((x) => x.spot.id)).toEqual(['hanshin', 'kyoto']);
  });
});
