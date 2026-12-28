import {
  APP_VERSION,
  SCHEMA_VERSION,
  type AppDataSnapshot,
  type BackupPayload,
  type Category,
  type CategorySpot,
  type CategoryType,
  type CompositeLink,
  type CsvImportBatch,
  type RegionId,
  type Spot,
  type Visit,
} from '../types/models';
import { validateBackupPayload } from '../domain/backup';
import { getTodayDateString, isFutureDate, isValidDateString } from '../domain/visits';
import { isValidPrefecture } from '../data/regions';
import { defaultDb, type SpotConquestDB } from './schema';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

export interface SpotInput {
  name: string;
  latitude: number;
  longitude: number;
  prefecture: string;
}

export interface CsvImportActionItem {
  action: 'new' | 'reuse' | 'skip';
  existingSpotId?: string;
  spotInput?: SpotInput;
}

export interface RestoreVisitResult {
  ok: boolean;
  reason?: 'NOT_FOUND' | 'PARENT_SPOT_TRASHED' | 'SAME_DAY_CONFLICT';
  message?: string;
}

export interface CategoryOptionsInput {
  markerIcon?: string;
  markerColor?: string;
  filterRegions?: RegionId[];
  filterPrefectures?: string[];
}

/**
 * 将来のクラウドAPI差し替えを見据えたリポジトリインターフェース
 */
export interface SpotConquestRepository {
  loadSnapshot(): Promise<AppDataSnapshot>;
  createCategory(
    name: string,
    type: CategoryType,
    childIndividualIds?: string[],
    options?: CategoryOptionsInput,
  ): Promise<Category>;
  updateCategory(
    id: string,
    name: string,
    childIndividualIds?: string[],
    options?: CategoryOptionsInput,
  ): Promise<void>;
  softDeleteCategory(id: string): Promise<void>;
  restoreCategory(id: string): Promise<void>;
  permanentDeleteCategory(id: string): Promise<void>;
  reorderCategories(orderedIds: string[]): Promise<void>;

  createSpot(input: SpotInput, initialCategoryIds?: string[]): Promise<Spot>;
  updateSpot(id: string, input: SpotInput): Promise<void>;
  softDeleteSpots(ids: string[]): Promise<void>;
  restoreSpots(ids: string[]): Promise<void>;
  permanentDeleteSpots(ids: string[]): Promise<void>;

  linkSpotsToCategory(categoryId: string, spotIds: string[]): Promise<number>;
  unlinkSpotsFromCategory(categoryId: string, spotIds: string[]): Promise<number>;

  addVisit(spotId: string, visitDate: string | null, memo: string): Promise<Visit>;
  gpsCheckIn(
    spotId: string,
    distanceMeters: number,
    memo?: string,
  ): Promise<{ visit: Visit; upgraded: boolean }>;
  updateVisit(id: string, visitDate: string | null, memo: string): Promise<void>;
  softDeleteVisit(id: string): Promise<void>;
  restoreVisit(id: string, alsoRestoreParentSpot?: boolean): Promise<RestoreVisitResult>;
  permanentDeleteVisit(id: string): Promise<void>;

  executeCsvImport(
    categoryId: string,
    fileName: string,
    items: CsvImportActionItem[],
    errorCount: number,
  ): Promise<CsvImportBatch>;
  revertCsvImport(batchId: string): Promise<{ unlinkedCount: number }>;

  emptyTrash(): Promise<void>;
  exportBackup(): Promise<BackupPayload>;
  restoreBackup(raw: unknown): Promise<void>;
}

function assertValidSpotInput(input: SpotInput): SpotInput {
  const name = input.name.trim();
  if (!name) throw new Error('スポット名を入力してください。');
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    throw new Error('緯度は -90 〜 90 の数値で入力してください。');
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new Error('経度は -180 〜 180 の数値で入力してください。');
  }
  if (!isValidPrefecture(input.prefecture)) {
    throw new Error('正しい都道府県を選択してください。');
  }
  return {
    name,
    latitude: input.latitude,
    longitude: input.longitude,
    prefecture: input.prefecture,
  };
}

export class IndexedDbRepository implements SpotConquestRepository {
  private readonly db: SpotConquestDB;

  constructor(db: SpotConquestDB = defaultDb) {
    this.db = db;
  }

  async loadSnapshot(): Promise<AppDataSnapshot> {
    const [spots, categories, categorySpots, compositeLinks, visits, csvImportBatches, meta] =
      await Promise.all([
        this.db.spots.toArray(),
        this.db.categories.toArray(),
        this.db.categorySpots.toArray(),
        this.db.compositeLinks.toArray(),
        this.db.visits.toArray(),
        this.db.csvImportBatches.toArray(),
        this.db.appMeta.toArray(),
      ]);

    const schemaMeta = meta.find((m) => m.key === 'schemaVersion');
    if (!schemaMeta) {
      await this.db.appMeta.put({ key: 'schemaVersion', value: String(SCHEMA_VERSION) });
    }

    const lastBackupAt = meta.find((m) => m.key === 'lastBackupAt')?.value ?? null;

    return {
      spots,
      categories,
      categorySpots,
      compositeLinks,
      visits,
      csvImportBatches,
      lastBackupAt,
    };
  }

  async createCategory(
    name: string,
    type: CategoryType,
    childIndividualIds: string[] = [],
    options?: CategoryOptionsInput,
  ): Promise<Category> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('リスト名を入力してください。');

    const now = nowIso();
    const existingCount = await this.db.categories.count();
    const cleanRegions =
      type === 'composite' && options?.filterRegions && options.filterRegions.length > 0
        ? Array.from(new Set(options.filterRegions))
        : undefined;
    const cleanPrefs =
      type === 'composite' && options?.filterPrefectures && options.filterPrefectures.length > 0
        ? Array.from(new Set(options.filterPrefectures))
        : undefined;

    const category: Category = {
      id: generateId(),
      name: trimmed,
      type,
      sortOrder: existingCount,
      ...(type === 'individual' && options?.markerIcon ? { markerIcon: options.markerIcon } : {}),
      ...(type === 'individual' && options?.markerColor
        ? { markerColor: options.markerColor }
        : {}),
      ...(cleanRegions ? { filterRegions: cleanRegions } : {}),
      ...(cleanPrefs ? { filterPrefectures: cleanPrefs } : {}),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await this.db.transaction('rw', this.db.categories, this.db.compositeLinks, async () => {
      await this.db.categories.add(category);
      if (type === 'composite' && childIndividualIds.length > 0) {
        const uniqueChildIds = Array.from(new Set(childIndividualIds));
        const links: CompositeLink[] = uniqueChildIds.map((childId) => ({
          id: generateId(),
          compositeCategoryId: category.id,
          individualCategoryId: childId,
          createdAt: now,
        }));
        await this.db.compositeLinks.bulkAdd(links);
      }
    });

    return category;
  }

  async updateCategory(
    id: string,
    name: string,
    childIndividualIds?: string[],
    options?: CategoryOptionsInput,
  ): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('リスト名を入力してください。');
    const now = nowIso();

    await this.db.transaction('rw', this.db.categories, this.db.compositeLinks, async () => {
      const cat = await this.db.categories.get(id);
      if (!cat) throw new Error('対象のリストが見つかりません。');
      const updates: Partial<Category> = { name: trimmed, updatedAt: now };
      if (cat.type === 'individual' && options) {
        if (options.markerIcon !== undefined) updates.markerIcon = options.markerIcon;
        if (options.markerColor !== undefined) updates.markerColor = options.markerColor;
      }
      if (cat.type === 'composite' && options) {
        if (options.filterRegions !== undefined) {
          updates.filterRegions =
            options.filterRegions.length > 0 ? Array.from(new Set(options.filterRegions)) : undefined;
        }
        if (options.filterPrefectures !== undefined) {
          updates.filterPrefectures =
            options.filterPrefectures.length > 0
              ? Array.from(new Set(options.filterPrefectures))
              : undefined;
        }
      }
      await this.db.categories.update(id, updates);

      if (cat.type === 'composite' && childIndividualIds !== undefined) {
        await this.db.compositeLinks.where('compositeCategoryId').equals(id).delete();
        const uniqueChildIds = Array.from(new Set(childIndividualIds));
        if (uniqueChildIds.length > 0) {
          await this.db.compositeLinks.bulkAdd(
            uniqueChildIds.map((childId) => ({
              id: generateId(),
              compositeCategoryId: id,
              individualCategoryId: childId,
              createdAt: now,
            })),
          );
        }
      }
    });
  }

  async softDeleteCategory(id: string): Promise<void> {
    const now = nowIso();
    await this.db.categories.update(id, { deletedAt: now, updatedAt: now });
  }

  async restoreCategory(id: string): Promise<void> {
    const now = nowIso();
    await this.db.categories.update(id, { deletedAt: null, updatedAt: now });
  }

  async permanentDeleteCategory(id: string): Promise<void> {
    await this.db.transaction(
      'rw',
      this.db.categories,
      this.db.categorySpots,
      this.db.compositeLinks,
      async () => {
        // スポット本体や訪問履歴は削除しない（確定仕様）
        await this.db.categorySpots.where('categoryId').equals(id).delete();
        await this.db.compositeLinks.where('compositeCategoryId').equals(id).delete();
        await this.db.compositeLinks.where('individualCategoryId').equals(id).delete();
        await this.db.categories.delete(id);
      },
    );
  }

  async reorderCategories(orderedIds: string[]): Promise<void> {
    if (orderedIds.length === 0) return;
    const now = nowIso();
    await this.db.transaction('rw', this.db.categories, async () => {
      for (let i = 0; i < orderedIds.length; i += 1) {
        await this.db.categories.update(orderedIds[i], {
          sortOrder: i,
          updatedAt: now,
        });
      }
    });
  }

  async createSpot(input: SpotInput, initialCategoryIds: string[] = []): Promise<Spot> {
    const clean = assertValidSpotInput(input);
    const now = nowIso();
    const spot: Spot = {
      id: generateId(),
      ...clean,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await this.db.transaction('rw', this.db.spots, this.db.categorySpots, async () => {
      await this.db.spots.add(spot);
      const uniqueCatIds = Array.from(new Set(initialCategoryIds));
      if (uniqueCatIds.length > 0) {
        const links: CategorySpot[] = uniqueCatIds.map((categoryId) => ({
          id: generateId(),
          categoryId,
          spotId: spot.id,
          importBatchId: null,
          createdAt: now,
        }));
        await this.db.categorySpots.bulkAdd(links);
      }
    });

    return spot;
  }

  async updateSpot(id: string, input: SpotInput): Promise<void> {
    const clean = assertValidSpotInput(input);
    await this.db.spots.update(id, {
      ...clean,
      updatedAt: nowIso(),
    });
  }

  async softDeleteSpots(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const now = nowIso();
    await this.db.transaction('rw', this.db.spots, async () => {
      for (const id of ids) {
        await this.db.spots.update(id, { deletedAt: now, updatedAt: now });
      }
    });
  }

  async restoreSpots(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const now = nowIso();
    await this.db.transaction('rw', this.db.spots, async () => {
      for (const id of ids) {
        await this.db.spots.update(id, { deletedAt: null, updatedAt: now });
      }
    });
  }

  async permanentDeleteSpots(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.transaction(
      'rw',
      this.db.spots,
      this.db.categorySpots,
      this.db.visits,
      async () => {
        await this.db.categorySpots.where('spotId').anyOf(ids).delete();
        await this.db.visits.where('spotId').anyOf(ids).delete();
        await this.db.spots.bulkDelete(ids);
      },
    );
  }

  async linkSpotsToCategory(categoryId: string, spotIds: string[]): Promise<number> {
    if (spotIds.length === 0) return 0;
    const now = nowIso();
    let added = 0;

    await this.db.transaction('rw', this.db.categorySpots, async () => {
      const existing = await this.db.categorySpots.where('categoryId').equals(categoryId).toArray();
      const existingSpotIds = new Set(existing.map((e) => e.spotId));
      const toAdd: CategorySpot[] = [];
      for (const spotId of new Set(spotIds)) {
        if (!existingSpotIds.has(spotId)) {
          toAdd.push({
            id: generateId(),
            categoryId,
            spotId,
            importBatchId: null,
            createdAt: now,
          });
        }
      }
      if (toAdd.length > 0) {
        await this.db.categorySpots.bulkAdd(toAdd);
        added = toAdd.length;
      }
    });

    return added;
  }

  async unlinkSpotsFromCategory(categoryId: string, spotIds: string[]): Promise<number> {
    if (spotIds.length === 0) return 0;
    const targetSet = new Set(spotIds);
    const existing = await this.db.categorySpots.where('categoryId').equals(categoryId).toArray();
    const deleteIds = existing.filter((e) => targetSet.has(e.spotId)).map((e) => e.id);
    if (deleteIds.length > 0) {
      await this.db.categorySpots.bulkDelete(deleteIds);
    }
    return deleteIds.length;
  }

  async addVisit(spotId: string, visitDate: string | null, memo: string): Promise<Visit> {
    const normalizedDate = visitDate && visitDate.trim() !== '' ? visitDate.trim() : null;
    if (normalizedDate !== null) {
      if (!isValidDateString(normalizedDate)) {
        throw new Error('日付の形式が正しくありません（YYYY-MM-DD）。');
      }
      if (isFutureDate(normalizedDate, getTodayDateString())) {
        throw new Error('未来の日付は登録できません。');
      }
    }

    const now = nowIso();
    const visit: Visit = {
      id: generateId(),
      spotId,
      visitDate: normalizedDate,
      memo: memo.trim(),
      checkInMethod: 'manual',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await this.db.transaction('rw', this.db.visits, async () => {
      if (normalizedDate !== null) {
        const spotVisits = await this.db.visits.where('spotId').equals(spotId).toArray();
        const duplicate = spotVisits.find(
          (v) => v.deletedAt === null && v.visitDate === normalizedDate,
        );
        if (duplicate) {
          throw new Error('同じ日付の訪問履歴は1日1件までです。');
        }
      }
      await this.db.visits.add(visit);
    });

    return visit;
  }

  /**
   * 現地GPSチェックイン：
   * - 同日にすでに「現地チェックイン済み」ならエラー
   * - 同日に「手動登録」がある場合は、その履歴を「現地達成（GPS）」へ昇格する（確定仕様2：A）
   * - 同日履歴がなければ新規登録
   */
  async gpsCheckIn(
    spotId: string,
    distanceMeters: number,
    memo = '',
  ): Promise<{ visit: Visit; upgraded: boolean }> {
    const today = getTodayDateString();
    const now = nowIso();
    const roundedDist = Math.max(0, Math.round(distanceMeters));

    return this.db.transaction('rw', this.db.visits, async () => {
      const spotVisits = await this.db.visits.where('spotId').equals(spotId).toArray();
      const existingToday = spotVisits.find(
        (v) => v.deletedAt === null && v.visitDate === today,
      );

      if (existingToday) {
        if (existingToday.checkInMethod === 'gps') {
          throw new Error('本日はすでに現地チェックイン済みです。');
        }
        const updatedMemo = existingToday.memo || memo.trim();
        await this.db.visits.update(existingToday.id, {
          checkInMethod: 'gps',
          checkInDistanceMeters: roundedDist,
          memo: updatedMemo,
          updatedAt: now,
        });
        return {
          visit: {
            ...existingToday,
            checkInMethod: 'gps',
            checkInDistanceMeters: roundedDist,
            memo: updatedMemo,
            updatedAt: now,
          },
          upgraded: true,
        };
      }

      const visit: Visit = {
        id: generateId(),
        spotId,
        visitDate: today,
        memo: memo.trim(),
        checkInMethod: 'gps',
        checkInDistanceMeters: roundedDist,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await this.db.visits.add(visit);
      return { visit, upgraded: false };
    });
  }

  async updateVisit(id: string, visitDate: string | null, memo: string): Promise<void> {
    const normalizedDate = visitDate && visitDate.trim() !== '' ? visitDate.trim() : null;
    if (normalizedDate !== null) {
      if (!isValidDateString(normalizedDate)) {
        throw new Error('日付の形式が正しくありません（YYYY-MM-DD）。');
      }
      if (isFutureDate(normalizedDate, getTodayDateString())) {
        throw new Error('未来の日付は登録できません。');
      }
    }

    await this.db.transaction('rw', this.db.visits, async () => {
      const target = await this.db.visits.get(id);
      if (!target) throw new Error('訪問履歴が見つかりません。');

      if (normalizedDate !== null) {
        const spotVisits = await this.db.visits.where('spotId').equals(target.spotId).toArray();
        const duplicate = spotVisits.find(
          (v) => v.id !== id && v.deletedAt === null && v.visitDate === normalizedDate,
        );
        if (duplicate) {
          throw new Error('同じ日付の訪問履歴がすでに存在するため保存できません。');
        }
      }

      await this.db.visits.update(id, {
        visitDate: normalizedDate,
        memo: memo.trim(),
        updatedAt: nowIso(),
      });
    });
  }

  async softDeleteVisit(id: string): Promise<void> {
    const now = nowIso();
    await this.db.visits.update(id, { deletedAt: now, updatedAt: now });
  }

  async restoreVisit(id: string, alsoRestoreParentSpot = false): Promise<RestoreVisitResult> {
    return this.db.transaction('rw', this.db.visits, this.db.spots, async () => {
      const target = await this.db.visits.get(id);
      if (!target) {
        return { ok: false, reason: 'NOT_FOUND', message: '訪問履歴が見つかりません。' };
      }

      const parentSpot = await this.db.spots.get(target.spotId);
      if (!parentSpot || parentSpot.deletedAt !== null) {
        if (parentSpot && alsoRestoreParentSpot) {
          await this.db.spots.update(parentSpot.id, { deletedAt: null, updatedAt: nowIso() });
        } else {
          return {
            ok: false,
            reason: 'PARENT_SPOT_TRASHED',
            message: 'この履歴のスポットがごみ箱にあるため、先にスポットを復元してください。',
          };
        }
      }

      if (target.visitDate !== null) {
        const spotVisits = await this.db.visits.where('spotId').equals(target.spotId).toArray();
        const conflict = spotVisits.find(
          (v) => v.id !== id && v.deletedAt === null && v.visitDate === target.visitDate,
        );
        if (conflict) {
          return {
            ok: false,
            reason: 'SAME_DAY_CONFLICT',
            message: `同じ日付（${target.visitDate}）の訪問履歴がすでに存在するため復元できません。`,
          };
        }
      }

      await this.db.visits.update(id, { deletedAt: null, updatedAt: nowIso() });
      return { ok: true };
    });
  }

  async permanentDeleteVisit(id: string): Promise<void> {
    await this.db.visits.delete(id);
  }

  async executeCsvImport(
    categoryId: string,
    fileName: string,
    items: CsvImportActionItem[],
    errorCount: number,
  ): Promise<CsvImportBatch> {
    const now = nowIso();
    const batchId = generateId();

    return this.db.transaction(
      'rw',
      this.db.categories,
      this.db.spots,
      this.db.categorySpots,
      this.db.csvImportBatches,
      async () => {
        const category = await this.db.categories.get(categoryId);
        if (!category || category.type !== 'individual' || category.deletedAt !== null) {
          throw new Error('登録先の個別制覇リストが見つかりません。');
        }

        const existingLinks = await this.db.categorySpots
          .where('categoryId')
          .equals(categoryId)
          .toArray();
        const linkedSpotIds = new Set(existingLinks.map((l) => l.spotId));

        let addedSpotCount = 0;
        let reusedSpotCount = 0;
        let linkedCount = 0;
        let skippedAlreadyLinkedCount = 0;

        const newSpots: Spot[] = [];
        const newLinks: CategorySpot[] = [];

        for (const item of items) {
          if (item.action === 'skip') continue;

          let spotId: string | undefined;
          if (item.action === 'reuse' && item.existingSpotId) {
            spotId = item.existingSpotId;
            reusedSpotCount += 1;
          } else if (item.action === 'new' && item.spotInput) {
            const clean = assertValidSpotInput(item.spotInput);
            const newSpot: Spot = {
              id: generateId(),
              ...clean,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
            };
            newSpots.push(newSpot);
            spotId = newSpot.id;
            addedSpotCount += 1;
          }

          if (!spotId) continue;

          if (linkedSpotIds.has(spotId)) {
            skippedAlreadyLinkedCount += 1;
          } else {
            linkedSpotIds.add(spotId);
            newLinks.push({
              id: generateId(),
              categoryId,
              spotId,
              importBatchId: batchId,
              createdAt: now,
            });
            linkedCount += 1;
          }
        }

        if (newSpots.length > 0) {
          await this.db.spots.bulkAdd(newSpots);
        }
        if (newLinks.length > 0) {
          await this.db.categorySpots.bulkAdd(newLinks);
        }

        const batch: CsvImportBatch = {
          id: batchId,
          categoryId,
          categoryNameSnapshot: category.name,
          fileName,
          importedAt: now,
          addedSpotCount,
          reusedSpotCount,
          linkedCount,
          skippedAlreadyLinkedCount,
          errorCount,
          revertedAt: null,
        };
        await this.db.csvImportBatches.add(batch);
        return batch;
      },
    );
  }

  async revertCsvImport(batchId: string): Promise<{ unlinkedCount: number }> {
    const now = nowIso();
    return this.db.transaction(
      'rw',
      this.db.categorySpots,
      this.db.csvImportBatches,
      async () => {
        const batch = await this.db.csvImportBatches.get(batchId);
        if (!batch) throw new Error('取り込み履歴が見つかりません。');
        if (batch.revertedAt !== null) {
          throw new Error('この取り込みはすでに取り消し済みです。');
        }

        // スポット本体・訪問履歴・他リスト所属は一切削除せず、この取り込みの所属リンクのみ解除
        const linksToDelete = await this.db.categorySpots
          .where('importBatchId')
          .equals(batchId)
          .toArray();

        if (linksToDelete.length > 0) {
          await this.db.categorySpots.bulkDelete(linksToDelete.map((l) => l.id));
        }

        await this.db.csvImportBatches.update(batchId, { revertedAt: now });
        return { unlinkedCount: linksToDelete.length };
      },
    );
  }

  async emptyTrash(): Promise<void> {
    await this.db.transaction(
      'rw',
      this.db.spots,
      this.db.categories,
      this.db.categorySpots,
      this.db.compositeLinks,
      this.db.visits,
      async () => {
        const [allSpots, allCategories, allVisits] = await Promise.all([
          this.db.spots.toArray(),
          this.db.categories.toArray(),
          this.db.visits.toArray(),
        ]);

        const trashedSpotIds = allSpots.filter((s) => s.deletedAt !== null).map((s) => s.id);
        const trashedCategoryIds = allCategories
          .filter((c) => c.deletedAt !== null)
          .map((c) => c.id);
        const trashedVisitIds = allVisits.filter((v) => v.deletedAt !== null).map((v) => v.id);

        if (trashedVisitIds.length > 0) {
          await this.db.visits.bulkDelete(trashedVisitIds);
        }

        if (trashedSpotIds.length > 0) {
          await this.db.categorySpots.where('spotId').anyOf(trashedSpotIds).delete();
          await this.db.visits.where('spotId').anyOf(trashedSpotIds).delete();
          await this.db.spots.bulkDelete(trashedSpotIds);
        }

        if (trashedCategoryIds.length > 0) {
          await this.db.categorySpots.where('categoryId').anyOf(trashedCategoryIds).delete();
          await this.db.compositeLinks
            .where('compositeCategoryId')
            .anyOf(trashedCategoryIds)
            .delete();
          await this.db.compositeLinks
            .where('individualCategoryId')
            .anyOf(trashedCategoryIds)
            .delete();
          await this.db.categories.bulkDelete(trashedCategoryIds);
        }
      },
    );
  }

  async exportBackup(): Promise<BackupPayload> {
    const exportedAt = nowIso();
    const [spots, categories, categorySpots, compositeLinks, visits, csvImportBatches] =
      await Promise.all([
        this.db.spots.toArray(),
        this.db.categories.toArray(),
        this.db.categorySpots.toArray(),
        this.db.compositeLinks.toArray(),
        this.db.visits.toArray(),
        this.db.csvImportBatches.toArray(),
      ]);

    await this.db.appMeta.put({ key: 'lastBackupAt', value: exportedAt });

    return {
      schemaVersion: SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt,
      data: {
        spots,
        categories,
        categorySpots,
        compositeLinks,
        visits,
        csvImportBatches,
      },
    };
  }

  async restoreBackup(raw: unknown): Promise<void> {
    const validation = validateBackupPayload(raw);
    if (!validation.valid || !validation.payload) {
      throw new Error(validation.errors.join('\n'));
    }

    const { data, schemaVersion } = validation.payload;

    await this.db.transaction(
      'rw',
      [
        this.db.spots,
        this.db.categories,
        this.db.categorySpots,
        this.db.compositeLinks,
        this.db.visits,
        this.db.csvImportBatches,
        this.db.appMeta,
      ],
      async () => {
        await Promise.all([
          this.db.spots.clear(),
          this.db.categories.clear(),
          this.db.categorySpots.clear(),
          this.db.compositeLinks.clear(),
          this.db.visits.clear(),
          this.db.csvImportBatches.clear(),
        ]);

        if (data.spots.length > 0) await this.db.spots.bulkAdd(data.spots);
        if (data.categories.length > 0) await this.db.categories.bulkAdd(data.categories);
        if (data.categorySpots.length > 0) await this.db.categorySpots.bulkAdd(data.categorySpots);
        if (data.compositeLinks.length > 0)
          await this.db.compositeLinks.bulkAdd(data.compositeLinks);
        if (data.visits.length > 0) await this.db.visits.bulkAdd(data.visits);
        if (data.csvImportBatches.length > 0)
          await this.db.csvImportBatches.bulkAdd(data.csvImportBatches);

        await this.db.appMeta.put({ key: 'schemaVersion', value: String(schemaVersion) });
      },
    );
  }
}

export const defaultRepository = new IndexedDbRepository(defaultDb);
