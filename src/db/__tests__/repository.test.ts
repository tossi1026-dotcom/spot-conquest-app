import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SpotConquestDB } from '../schema';
import { IndexedDbRepository } from '../repository';

describe('IndexedDbRepository 結合テスト', () => {
  let db: SpotConquestDB;
  let repo: IndexedDbRepository;

  beforeEach(() => {
    db = new SpotConquestDB(`TestDB_${Math.random().toString(36).slice(2)}`);
    repo = new IndexedDbRepository(db);
  });

  afterEach(async () => {
    await db.delete();
  });

  it('同日訪問は1件制限、日付不明は複数件OK、ごみ箱復元時の同日衝突をブロックする', async () => {
    const spot = await repo.createSpot({
      name: '東京競馬場',
      latitude: 35.6628,
      longitude: 139.4857,
      prefecture: '東京都',
    });

    const v1 = await repo.addVisit(spot.id, '2026-05-10', '初訪問');
    await expect(repo.addVisit(spot.id, '2026-05-10', '重複')).rejects.toThrow('1日1件');

    // 日付不明は複数件OK
    await repo.addVisit(spot.id, null, '昔の訪問1');
    await repo.addVisit(spot.id, null, '昔の訪問2');

    // v1 をごみ箱へ移動 → 同日の新履歴を追加 → v1の復元は同日衝突で拒否
    await repo.softDeleteVisit(v1.id);
    await repo.addVisit(spot.id, '2026-05-10', '再登録');

    const restoreResult = await repo.restoreVisit(v1.id);
    expect(restoreResult.ok).toBe(false);
    expect(restoreResult.reason).toBe('SAME_DAY_CONFLICT');
  });

  it('CSV一括登録の取り消しでリスト所属のみ解除され、スポット本体と訪問履歴は保持される', async () => {
    const cat = await repo.createCategory('全国競馬場', 'individual');

    const batch = await repo.executeCsvImport(
      cat.id,
      'keiba.csv',
      [
        {
          action: 'new',
          spotInput: {
            name: '京都競馬場',
            latitude: 34.9079,
            longitude: 135.7267,
            prefecture: '京都府',
          },
        },
      ],
      0,
    );

    let snap = await repo.loadSnapshot();
    expect(snap.spots).toHaveLength(1);
    expect(snap.categorySpots).toHaveLength(1);

    // 訪問履歴を追加
    await repo.addVisit(snap.spots[0].id, '2026-10-11', '秋華賞');

    // CSV取り込みを取り消し
    const revert = await repo.revertCsvImport(batch.id);
    expect(revert.unlinkedCount).toBe(1);

    snap = await repo.loadSnapshot();
    expect(snap.categorySpots).toHaveLength(0);
    expect(snap.spots).toHaveLength(1);
    expect(snap.visits).toHaveLength(1);
    expect(snap.csvImportBatches[0].revertedAt).not.toBeNull();
  });

  it('JSONバックアップにごみ箱・CSV履歴を含め、破損JSON復元で既存データを壊さず、正常JSONで完全復元する', async () => {
    const cat = await repo.createCategory('タワー制覇', 'individual');
    const spot = await repo.createSpot(
      { name: '東京タワー', latitude: 35.6586, longitude: 139.7454, prefecture: '東京都' },
      [cat.id],
    );
    const visit = await repo.addVisit(spot.id, '2026-01-05', '展望台');
    await repo.softDeleteVisit(visit.id);

    const backup = await repo.exportBackup();
    expect(backup.data.visits).toHaveLength(1);
    expect(backup.data.visits[0].deletedAt).not.toBeNull();

    // 破損JSONを渡しても既存データは保護される
    await expect(repo.restoreBackup({ schemaVersion: 1, data: 'corrupted' })).rejects.toThrow();
    const afterFailedRestore = await repo.loadSnapshot();
    expect(afterFailedRestore.spots).toHaveLength(1);

    // 空にしてからバックアップ復元
    await repo.emptyTrash();
    await repo.permanentDeleteSpots([spot.id]);
    await repo.permanentDeleteCategory(cat.id);
    expect((await repo.loadSnapshot()).spots).toHaveLength(0);

    await repo.restoreBackup(backup);
    const restored = await repo.loadSnapshot();
    expect(restored.spots).toHaveLength(1);
    expect(restored.categories).toHaveLength(1);
    expect(restored.visits).toHaveLength(1);
    expect(restored.visits[0].deletedAt).not.toBeNull();
  });

  it('同日の手動登録を現地GPSチェックインで「現地達成」へ昇格でき、同日2回目のGPSチェックインは拒否される', async () => {
    const spot = await repo.createSpot({
      name: '東京競馬場',
      latitude: 35.6628,
      longitude: 139.4857,
      prefecture: '東京都',
    });

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    await repo.addVisit(spot.id, todayStr, 'ダービー観戦');

    // 同日に現地GPSチェックイン → 手動記録がメモを保持したまま現地達成へ昇格
    const res = await repo.gpsCheckIn(spot.id, 62);
    expect(res.upgraded).toBe(true);
    expect(res.visit.checkInMethod).toBe('gps');
    expect(res.visit.checkInDistanceMeters).toBe(62);
    expect(res.visit.memo).toBe('ダービー観戦');

    const snap = await repo.loadSnapshot();
    expect(snap.visits).toHaveLength(1);

    // 同日2回目のGPSチェックインはエラー
    await expect(repo.gpsCheckIn(spot.id, 40)).rejects.toThrow('すでに現地チェックイン済み');
  });

  it('カテゴリーの並び替え順（sortOrder）を保存・維持できる', async () => {
    const c1 = await repo.createCategory('リストA', 'individual');
    const c2 = await repo.createCategory('リストB', 'individual');
    const c3 = await repo.createCategory('リストC', 'individual');

    await repo.reorderCategories([c3.id, c1.id, c2.id]);
    const snap = await repo.loadSnapshot();
    const sorted = [...snap.categories].sort((a, b) => a.sortOrder - b.sortOrder);
    expect(sorted.map((c) => c.name)).toEqual(['リストC', 'リストA', 'リストB']);
  });
});
