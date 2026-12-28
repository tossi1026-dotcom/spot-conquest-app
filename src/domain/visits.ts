import type { Visit, VisitSummary } from '../types/models';

export function getTodayDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
}

export function isFutureDate(dateStr: string, todayStr: string = getTodayDateString()): boolean {
  return dateStr > todayStr;
}

/**
 * 確定仕様：
 * - 日付あり履歴を新しい順（降順）で上部に表示
 * - 日付不明（null）の履歴は下部にまとめて表示（日付不明同士は新しい登録順）
 */
export function sortVisits(visits: Visit[]): Visit[] {
  return [...visits].sort((a, b) => {
    if (a.visitDate !== null && b.visitDate !== null) {
      if (a.visitDate !== b.visitDate) {
        return b.visitDate.localeCompare(a.visitDate);
      }
      return b.createdAt.localeCompare(a.createdAt);
    }
    if (a.visitDate !== null && b.visitDate === null) return -1;
    if (a.visitDate === null && b.visitDate !== null) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function summarizeSpotVisits(
  visits: Visit[],
  todayStr: string = getTodayDateString(),
): VisitSummary {
  const activeVisits = visits.filter((v) => v.deletedAt === null);
  const sortedVisits = sortVisits(activeVisits);

  const datedValues = activeVisits
    .map((v) => v.visitDate)
    .filter((d): d is string => d !== null)
    .sort();

  const firstVisitDate = datedValues.length > 0 ? datedValues[0] : null;
  const lastVisitDate = datedValues.length > 0 ? datedValues[datedValues.length - 1] : null;
  const hasVisitedToday = activeVisits.some((v) => v.visitDate === todayStr);

  const gpsVisits = activeVisits.filter((v) => v.checkInMethod === 'gps');
  const gpsDates = gpsVisits
    .map((v) => v.visitDate)
    .filter((d): d is string => d !== null)
    .sort();
  const latestGpsDate = gpsDates.length > 0 ? gpsDates[gpsDates.length - 1] : null;
  const hasGpsVisitedToday = gpsVisits.some((v) => v.visitDate === todayStr);

  return {
    isVisited: activeVisits.length > 0,
    visitCount: activeVisits.length,
    firstVisitDate,
    lastVisitDate,
    hasVisitedToday,
    hasGpsAchieved: gpsVisits.length > 0,
    gpsAchievedCount: gpsVisits.length,
    latestGpsDate,
    hasGpsVisitedToday,
    sortedVisits,
  };
}

export function groupActiveVisitsBySpot(visits: Visit[]): Map<string, Visit[]> {
  const map = new Map<string, Visit[]>();
  for (const visit of visits) {
    if (visit.deletedAt !== null) continue;
    const list = map.get(visit.spotId);
    if (list) {
      list.push(visit);
    } else {
      map.set(visit.spotId, [visit]);
    }
  }
  return map;
}

export function formatDisplayDate(dateStr: string | null): string {
  if (!dateStr) return '日付なし（不明）';
  return dateStr.replace(/-/g, '/');
}
