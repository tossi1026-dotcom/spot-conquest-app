import {
  getPrefectureOrder,
  getRegionByPrefecture,
  getRegionName,
  REGIONS,
} from '../data/regions';
import type {
  AppDataSnapshot,
  Category,
  ConquestStats,
  PrefectureStats,
  RegionStats,
  Spot,
  Visit,
} from '../types/models';

/**
 * 確定仕様：
 * - 訪問済みスポット数 ÷ 対象スポット総数 × 100
 * - 小数第1位まで表示（例：42.5%）
 * - 対象0件時は 0.0%
 * - 未制覇時は切り捨てで最大 99.9%（全達成時のみ 100.0%）
 */
export function calculateConquestRate(
  visitedCount: number,
  totalCount: number,
): { rate: number; rateText: string } {
  if (totalCount <= 0 || visitedCount <= 0) {
    return { rate: 0, rateText: '0.0%' };
  }
  if (visitedCount >= totalCount) {
    return { rate: 100, rateText: '100.0%' };
  }
  const tenths = Math.floor((visitedCount * 1000) / totalCount);
  const clamped = Math.min(999, tenths);
  const rate = clamped / 10;
  return {
    rate,
    rateText: `${rate.toFixed(1)}%`,
  };
}

export function calculateStatsForSpots(
  spots: Spot[],
  activeVisitsBySpot: Map<string, Visit[]>,
): ConquestStats {
  const totalCount = spots.length;
  let visitedCount = 0;
  let gpsAchievedCount = 0;
  let totalVisits = 0;

  for (const spot of spots) {
    const visits = activeVisitsBySpot.get(spot.id);
    if (visits && visits.length > 0) {
      visitedCount += 1;
      totalVisits += visits.length;
      if (visits.some((v) => v.checkInMethod === 'gps')) {
        gpsAchievedCount += 1;
      }
    }
  }

  const { rate, rateText } = calculateConquestRate(visitedCount, totalCount);
  return {
    totalCount,
    visitedCount,
    gpsAchievedCount,
    totalVisits,
    rate,
    rateText,
  };
}

export function matchesCategoryAreaFilter(spot: Spot, category: Category): boolean {
  if (category.type !== 'composite') return true;
  const regions = category.filterRegions ?? [];
  const prefs = category.filterPrefectures ?? [];
  if (regions.length === 0 && prefs.length === 0) return true;

  const spotRegionId = getRegionByPrefecture(spot.prefecture)?.id;
  const regionHit = spotRegionId ? regions.includes(spotRegionId) : false;
  const prefHit = prefs.includes(spot.prefecture);
  return regionHit || prefHit;
}

export function formatCategoryAreaBadge(category: Category): string | null {
  if (category.type !== 'composite') return null;
  const regions = category.filterRegions ?? [];
  const prefs = category.filterPrefectures ?? [];
  if (regions.length === 0 && prefs.length === 0) return null;

  const labels = [...regions.map((id) => getRegionName(id)).filter(Boolean), ...prefs];
  if (labels.length === 0) return null;
  if (labels.length <= 2) return labels.join('・');
  return `${labels[0]} 他${labels.length - 1}エリア`;
}

/**
 * 個別・複合リストに属する有効スポット一覧（複合リストは重複除外＋対象エリア絞り込み、ごみ箱内の個別リスト・スポットは除外）
 */
export function getCategoryActiveSpots(categoryId: string, snapshot: AppDataSnapshot): Spot[] {
  const activeCategoryMap = new Map(
    snapshot.categories.filter((c) => c.deletedAt === null).map((c) => [c.id, c]),
  );
  const activeSpotMap = new Map(
    snapshot.spots.filter((s) => s.deletedAt === null).map((s) => [s.id, s]),
  );

  const category = activeCategoryMap.get(categoryId);
  if (!category) return [];

  const targetIndividualIds = new Set<string>();
  if (category.type === 'individual') {
    targetIndividualIds.add(category.id);
  } else {
    for (const link of snapshot.compositeLinks) {
      if (
        link.compositeCategoryId === category.id &&
        activeCategoryMap.has(link.individualCategoryId)
      ) {
        targetIndividualIds.add(link.individualCategoryId);
      }
    }
  }

  const uniqueSpotIds = new Set<string>();
  for (const cs of snapshot.categorySpots) {
    if (targetIndividualIds.has(cs.categoryId) && activeSpotMap.has(cs.spotId)) {
      uniqueSpotIds.add(cs.spotId);
    }
  }

  const result: Spot[] = [];
  for (const id of uniqueSpotIds) {
    const spot = activeSpotMap.get(id);
    if (spot && matchesCategoryAreaFilter(spot, category)) {
      result.push(spot);
    }
  }

  return result.sort((a, b) => {
    const prefDiff = getPrefectureOrder(a.prefecture) - getPrefectureOrder(b.prefecture);
    if (prefDiff !== 0) return prefDiff;
    return a.name.localeCompare(b.name, 'ja');
  });
}

/**
 * 9地方区分 → 都道府県別の集計（リスト内にスポットが存在する地方・都道府県を北から順に返す）
 */
export function calculateRegionStats(
  spots: Spot[],
  activeVisitsBySpot: Map<string, Visit[]>,
): RegionStats[] {
  const byPref = new Map<string, Spot[]>();
  for (const spot of spots) {
    const list = byPref.get(spot.prefecture);
    if (list) {
      list.push(spot);
    } else {
      byPref.set(spot.prefecture, [spot]);
    }
  }

  const regionStatsList: RegionStats[] = [];

  for (const region of REGIONS) {
    const regionSpots: Spot[] = [];
    const prefStatsList: PrefectureStats[] = [];

    for (const pref of region.prefectures) {
      const prefSpots = byPref.get(pref);
      if (prefSpots && prefSpots.length > 0) {
        regionSpots.push(...prefSpots);
        prefStatsList.push({
          prefecture: pref,
          regionId: region.id,
          stats: calculateStatsForSpots(prefSpots, activeVisitsBySpot),
        });
      }
    }

    if (regionSpots.length > 0) {
      regionStatsList.push({
        regionId: region.id,
        regionName: region.name,
        stats: calculateStatsForSpots(regionSpots, activeVisitsBySpot),
        prefectures: prefStatsList,
      });
    }
  }

  return regionStatsList;
}

export function getSpotRegionName(spot: Spot): string {
  return getRegionByPrefecture(spot.prefecture)?.name ?? '';
}
