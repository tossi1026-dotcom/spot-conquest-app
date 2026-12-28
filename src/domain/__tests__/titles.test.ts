import { describe, expect, it } from 'vitest';
import { computeAllTitles, getNextSpotTitleHint, getSpotTitleProgress } from '../titles';
import type { AppDataSnapshot, Spot, Visit } from '../../types/models';

const now = '2026-12-28T06:00:00.000Z';

function makeSpot(id: string, name: string, prefecture = '京都府'): Spot {
  return {
    id,
    name,
    latitude: 34.9079,
    longitude: 135.7267,
    prefecture,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

function makeVisits(
  spotId: string,
  count: number,
  options?: { gps?: boolean; memo?: string; baseDate?: string },
): Visit[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${spotId}-v-${idx}`,
    spotId,
    visitDate: options?.baseDate ?? null,
    memo: options?.memo ?? '',
    checkInMethod: options?.gps ? 'gps' : 'manual',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }));
}

describe('称号システム ロジック', () => {
  it('スポット別常連称号が3/5/10/20/50回で正しく昇格し50回が上限となる', () => {
    expect(getSpotTitleProgress('s1', '京都競馬場', 2)).toBeNull();
    expect(getSpotTitleProgress('s1', '京都競馬場', 3)?.title).toBe('京都競馬場常連');
    expect(getSpotTitleProgress('s1', '京都競馬場', 5)?.title).toBe('京都競馬場マスター');
    expect(getSpotTitleProgress('s1', '京都競馬場', 10)?.title).toBe('京都競馬場グランドマスター');
    expect(getSpotTitleProgress('s1', '京都競馬場', 20)?.title).toBe('京都競馬場レジェンド');
    const max = getSpotTitleProgress('s1', '京都競馬場', 60);
    expect(max?.title).toBe('京都競馬場殿堂入り');
    expect(max?.nextThreshold).toBeNull();

    expect(getNextSpotTitleHint(3)).toEqual({ remaining: 2, suffix: 'マスター', threshold: 5 });
    expect(getNextSpotTitleHint(50)).toBeNull();
  });

  it('リスト制覇（50%・100%・【極】100%）・やり込み（段階開示・ハシゴ・メモ10件）を正確に算出する', () => {
    const s1 = makeSpot('s1', '京都競馬場');
    const s2 = makeSpot('s2', '阪神競馬場', '兵庫県');
    const s3 = makeSpot('s3', '東京競馬場', '東京都');

    const snapshot: AppDataSnapshot = {
      spots: [s1, s2, s3],
      categories: [
        {
          id: 'c-kiwami',
          name: '近畿競馬場',
          type: 'individual',
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        {
          id: 'c-normal',
          name: '全国競馬場',
          type: 'individual',
          sortOrder: 1,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ],
      categorySpots: [
        { id: 'cs1', categoryId: 'c-kiwami', spotId: 's1', importBatchId: null, createdAt: now },
        { id: 'cs2', categoryId: 'c-kiwami', spotId: 's2', importBatchId: null, createdAt: now },
        { id: 'cs3', categoryId: 'c-normal', spotId: 's1', importBatchId: null, createdAt: now },
        { id: 'cs4', categoryId: 'c-normal', spotId: 's2', importBatchId: null, createdAt: now },
        { id: 'cs5', categoryId: 'c-normal', spotId: 's3', importBatchId: null, createdAt: now },
      ],
      compositeLinks: [],
      visits: [
        // s1: 10回（うち1回は同日GPS・メモあり）
        ...makeVisits('s1', 9, { memo: '観戦メモ' }),
        ...makeVisits('s1', 1, { gps: true, memo: '現地観戦', baseDate: '2026-10-11' }),
        // s2: 同日にGPSチェックイン → ハシゴの達人 & 近畿競馬場が【極】完全制覇
        ...makeVisits('s2', 1, { gps: true, baseDate: '2026-10-11' }),
        // s3: 手動1回 → 全国競馬場は通常の完全制覇
        ...makeVisits('s3', 1, { gps: false }),
      ],
      csvImportBatches: [],
      lastBackupAt: null,
    };

    const result = computeAllTitles(snapshot);

    // ① スポット称号
    expect(result.spotTitles).toHaveLength(1);
    expect(result.spotTitles[0].title).toBe('京都競馬場グランドマスター');

    // ② リスト称号
    const kiwami = result.listTitles.find((l) => l.categoryId === 'c-kiwami');
    const normal = result.listTitles.find((l) => l.categoryId === 'c-normal');
    expect(kiwami?.level).toBe('kiwami');
    expect(kiwami?.title).toBe('【極】近畿競馬場 完全制覇');
    expect(normal?.level).toBe('complete');
    expect(normal?.title).toBe('全国競馬場 完全制覇');

    // ④ やり込み：現地デビュー・フットワーク軽快(10回)・ハシゴの達人・旅の記録者(メモ10件)が獲得
    const unlockedIds = result.unlockedMilestones.map((m) => m.id);
    expect(unlockedIds).toContain('milestone:gps_debut');
    expect(unlockedIds).toContain('milestone:total_visits:10');
    expect(unlockedIds).toContain('milestone:hashigo');
    expect(unlockedIds).toContain('milestone:memo_10');

    // 段階開示：次の目標は「5か所(フィールド探検家)」と「30回(旅の常連)」の2つだけ出る（50か所・100回はまだ隠れている）
    const nextIds = result.nextMilestones.map((m) => m.id);
    expect(nextIds).toEqual(['milestone:gps_spots:5', 'milestone:total_visits:30']);
  });
});
