import { calculateStatsForSpots, getCategoryActiveSpots } from './conquest';
import { groupActiveVisitsBySpot } from './visits';
import type { AppDataSnapshot, ConquestStats } from '../types/models';

export type TitleRank = 'bronze' | 'silver' | 'gold' | 'platinum' | 'legend';

export interface SpotTitleTier {
  threshold: number;
  suffix: string;
  rank: TitleRank;
}

/** 確定仕様①：スポット別・常連称号（上限50回） */
export const SPOT_TITLE_TIERS: readonly SpotTitleTier[] = [
  { threshold: 3, suffix: '常連', rank: 'bronze' },
  { threshold: 5, suffix: 'マスター', rank: 'silver' },
  { threshold: 10, suffix: 'グランドマスター', rank: 'gold' },
  { threshold: 20, suffix: 'レジェンド', rank: 'platinum' },
  { threshold: 50, suffix: '殿堂入り', rank: 'legend' },
] as const;

export interface SpotTitleBadge {
  id: string;
  spotId: string;
  spotName: string;
  title: string;
  suffix: string;
  rank: TitleRank;
  threshold: number;
  visitCount: number;
  nextThreshold: number | null;
  nextSuffix: string | null;
}

export interface ListTitleBadge {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  level: 'half' | 'complete' | 'kiwami';
  rank: TitleRank;
  rateText: string;
}

export interface MilestoneTitleItem {
  id: string;
  groupKey: string;
  title: string;
  description: string;
  rank: TitleRank;
  unlocked: boolean;
  current: number;
  target: number;
  unit: string;
}

export interface TitlesSummary {
  spotTitles: SpotTitleBadge[];
  listTitles: ListTitleBadge[];
  unlockedMilestones: MilestoneTitleItem[];
  /** 段階開示：各やり込みグループにつき「次に目指せる1段階だけ」を表示 */
  nextMilestones: MilestoneTitleItem[];
  allUnlockedIds: string[];
  allUnlockedMap: Map<string, string>; // id -> display title
  totalUnlockedCount: number;
}

export function getSpotTitleProgress(
  spotId: string,
  spotName: string,
  visitCount: number,
): SpotTitleBadge | null {
  let highest: SpotTitleTier | null = null;
  let nextTier: SpotTitleTier | null = null;

  for (const tier of SPOT_TITLE_TIERS) {
    if (visitCount >= tier.threshold) {
      highest = tier;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }

  if (!highest) return null;

  return {
    id: `spot:${spotId}:${highest.threshold}`,
    spotId,
    spotName,
    title: `${spotName}${highest.suffix}`,
    suffix: highest.suffix,
    rank: highest.rank,
    threshold: highest.threshold,
    visitCount,
    nextThreshold: nextTier?.threshold ?? null,
    nextSuffix: nextTier?.suffix ?? null,
  };
}

export function getNextSpotTitleHint(visitCount: number): {
  remaining: number;
  suffix: string;
  threshold: number;
} | null {
  for (const tier of SPOT_TITLE_TIERS) {
    if (visitCount < tier.threshold) {
      return {
        remaining: tier.threshold - visitCount,
        suffix: tier.suffix,
        threshold: tier.threshold,
      };
    }
  }
  return null;
}

export function getListHighestTitle(
  categoryId: string,
  categoryName: string,
  stats: ConquestStats,
): ListTitleBadge | null {
  if (stats.totalCount <= 0) return null;

  if (stats.visitedCount === stats.totalCount && stats.gpsAchievedCount === stats.totalCount) {
    return {
      id: `list:${categoryId}:kiwami`,
      categoryId,
      categoryName,
      title: `【極】${categoryName} 完全制覇`,
      level: 'kiwami',
      rank: 'legend',
      rateText: stats.rateText,
    };
  }

  if (stats.visitedCount === stats.totalCount) {
    return {
      id: `list:${categoryId}:complete`,
      categoryId,
      categoryName,
      title: `${categoryName} 完全制覇`,
      level: 'complete',
      rank: 'gold',
      rateText: stats.rateText,
    };
  }

  if (stats.rate >= 50) {
    return {
      id: `list:${categoryId}:half`,
      categoryId,
      categoryName,
      title: `${categoryName} 折り返し達成`,
      level: 'half',
      rank: 'silver',
      rateText: stats.rateText,
    };
  }

  return null;
}

interface MilestoneStepDef {
  id: string;
  title: string;
  target: number;
  rank: TitleRank;
  description: string;
}

const GPS_SPOT_STEPS: readonly MilestoneStepDef[] = [
  {
    id: 'milestone:gps_debut',
    title: '現地デビュー',
    target: 1,
    rank: 'bronze',
    description: '初めて現地GPSチェックインで達成スタンプを押す',
  },
  {
    id: 'milestone:gps_spots:5',
    title: 'フィールド探検家',
    target: 5,
    rank: 'silver',
    description: '5か所のスポットを現地GPSチェックインで達成する',
  },
  {
    id: 'milestone:gps_spots:10',
    title: 'スタンプ収集家',
    target: 10,
    rank: 'gold',
    description: '10か所のスポットを現地GPSチェックインで達成する',
  },
  {
    id: 'milestone:gps_spots:30',
    title: 'リアル踏破者',
    target: 30,
    rank: 'platinum',
    description: '30か所のスポットを現地GPSチェックインで達成する',
  },
  {
    id: 'milestone:gps_spots:50',
    title: 'リアル踏破王',
    target: 50,
    rank: 'legend',
    description: '50か所のスポットを現地GPSチェックインで達成する',
  },
];

const TOTAL_VISITS_STEPS: readonly MilestoneStepDef[] = [
  {
    id: 'milestone:total_visits:10',
    title: 'フットワーク軽快',
    target: 10,
    rank: 'bronze',
    description: '全スポット合計で10回訪問する',
  },
  {
    id: 'milestone:total_visits:30',
    title: '旅の常連',
    target: 30,
    rank: 'silver',
    description: '全スポット合計で30回訪問する',
  },
  {
    id: 'milestone:total_visits:50',
    title: '熟練トラベラー',
    target: 50,
    rank: 'gold',
    description: '全スポット合計で50回訪問する',
  },
  {
    id: 'milestone:total_visits:100',
    title: '百戦錬磨',
    target: 100,
    rank: 'legend',
    description: '全スポット合計で100回訪問する',
  },
];

function evaluateProgressiveGroup(
  groupKey: string,
  steps: readonly MilestoneStepDef[],
  current: number,
  unit: string,
): { unlocked: MilestoneTitleItem[]; next: MilestoneTitleItem | null } {
  const unlocked: MilestoneTitleItem[] = [];
  let next: MilestoneTitleItem | null = null;

  for (const step of steps) {
    const item: MilestoneTitleItem = {
      id: step.id,
      groupKey,
      title: step.title,
      description: step.description,
      rank: step.rank,
      unlocked: current >= step.target,
      current: Math.min(current, step.target),
      target: step.target,
      unit,
    };
    if (item.unlocked) {
      unlocked.push(item);
    } else if (!next) {
      next = item;
    }
  }

  return { unlocked, next };
}

export function computeAllTitles(snapshot: AppDataSnapshot): TitlesSummary {
  const activeSpots = snapshot.spots.filter((s) => s.deletedAt === null);
  const activeSpotIdSet = new Set(activeSpots.map((s) => s.id));
  const activeCategories = snapshot.categories
    .filter((c) => c.deletedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));

  const activeVisits = snapshot.visits.filter(
    (v) => v.deletedAt === null && activeSpotIdSet.has(v.spotId),
  );
  const visitsBySpot = groupActiveVisitsBySpot(activeVisits);

  const allUnlockedMap = new Map<string, string>();

  // ① スポット別・常連称号
  const spotTitles: SpotTitleBadge[] = [];
  for (const spot of activeSpots) {
    const count = visitsBySpot.get(spot.id)?.length ?? 0;
    // 獲得した段階すべてを allUnlockedMap に記録（5回達成時にマスターが新獲得として検出されるように）
    for (const tier of SPOT_TITLE_TIERS) {
      if (count >= tier.threshold) {
        allUnlockedMap.set(`spot:${spot.id}:${tier.threshold}`, `${spot.name}${tier.suffix}`);
      }
    }
    const highest = getSpotTitleProgress(spot.id, spot.name, count);
    if (highest) {
      spotTitles.push(highest);
    }
  }
  spotTitles.sort((a, b) => b.visitCount - a.visitCount || a.spotName.localeCompare(b.spotName, 'ja'));

  // ② リスト制覇称号
  const listTitles: ListTitleBadge[] = [];
  for (const cat of activeCategories) {
    const spots = getCategoryActiveSpots(cat.id, snapshot);
    const stats = calculateStatsForSpots(spots, visitsBySpot);
    if (stats.totalCount <= 0) continue;

    if (stats.rate >= 50) {
      allUnlockedMap.set(`list:${cat.id}:half`, `${cat.name} 折り返し達成`);
    }
    if (stats.visitedCount === stats.totalCount) {
      allUnlockedMap.set(`list:${cat.id}:complete`, `${cat.name} 完全制覇`);
    }
    if (stats.visitedCount === stats.totalCount && stats.gpsAchievedCount === stats.totalCount) {
      allUnlockedMap.set(`list:${cat.id}:kiwami`, `【極】${cat.name} 完全制覇`);
    }

    const highest = getListHighestTitle(cat.id, cat.name, stats);
    if (highest) {
      listTitles.push(highest);
    }
  }

  // ④ 現地チェックイン・やり込み称号
  const gpsSpotIds = new Set(
    activeVisits.filter((v) => v.checkInMethod === 'gps').map((v) => v.spotId),
  );
  const totalVisitCount = activeVisits.length;
  const memoCount = activeVisits.filter((v) => v.memo.trim().length > 0).length;

  // 同日に2か所以上を現地GPSチェックイン（ハシゴの達人）
  const gpsSpotsByDate = new Map<string, Set<string>>();
  for (const v of activeVisits) {
    if (v.checkInMethod !== 'gps' || !v.visitDate) continue;
    let set = gpsSpotsByDate.get(v.visitDate);
    if (!set) {
      set = new Set();
      gpsSpotsByDate.set(v.visitDate, set);
    }
    set.add(v.spotId);
  }
  let maxGpsSpotsInOneDay = 0;
  for (const set of gpsSpotsByDate.values()) {
    if (set.size > maxGpsSpotsInOneDay) {
      maxGpsSpotsInOneDay = set.size;
    }
  }

  const unlockedMilestones: MilestoneTitleItem[] = [];
  const nextMilestones: MilestoneTitleItem[] = [];

  const gpsGroup = evaluateProgressiveGroup('gps_spots', GPS_SPOT_STEPS, gpsSpotIds.size, 'か所');
  unlockedMilestones.push(...gpsGroup.unlocked);
  if (gpsGroup.next) nextMilestones.push(gpsGroup.next);

  const totalGroup = evaluateProgressiveGroup(
    'total_visits',
    TOTAL_VISITS_STEPS,
    totalVisitCount,
    '回',
  );
  unlockedMilestones.push(...totalGroup.unlocked);
  if (totalGroup.next) nextMilestones.push(totalGroup.next);

  const hashigoItem: MilestoneTitleItem = {
    id: 'milestone:hashigo',
    groupKey: 'hashigo',
    title: 'ハシゴの達人',
    description: '同じ日に2か所以上のスポットを現地GPSチェックインする',
    rank: 'gold',
    unlocked: maxGpsSpotsInOneDay >= 2,
    current: Math.min(maxGpsSpotsInOneDay, 2),
    target: 2,
    unit: 'か所/日',
  };
  if (hashigoItem.unlocked) unlockedMilestones.push(hashigoItem);
  else nextMilestones.push(hashigoItem);

  const memoItem: MilestoneTitleItem = {
    id: 'milestone:memo_10',
    groupKey: 'memo',
    title: '旅の記録者',
    description: '訪問メモを10件以上記録する',
    rank: 'silver',
    unlocked: memoCount >= 10,
    current: Math.min(memoCount, 10),
    target: 10,
    unit: '件',
  };
  if (memoItem.unlocked) unlockedMilestones.push(memoItem);
  else nextMilestones.push(memoItem);

  for (const m of unlockedMilestones) {
    allUnlockedMap.set(m.id, m.title);
  }

  const allUnlockedIds = Array.from(allUnlockedMap.keys());
  const totalUnlockedCount = spotTitles.length + listTitles.length + unlockedMilestones.length;

  return {
    spotTitles,
    listTitles,
    unlockedMilestones,
    nextMilestones,
    allUnlockedIds,
    allUnlockedMap,
    totalUnlockedCount,
  };
}
