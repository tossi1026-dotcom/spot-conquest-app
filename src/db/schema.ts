import Dexie, { type Table } from 'dexie';
import type {
  AppMetaRecord,
  Category,
  CategorySpot,
  CompositeLink,
  CsvImportBatch,
  Spot,
  Visit,
} from '../types/models';

export class SpotConquestDB extends Dexie {
  spots!: Table<Spot, string>;
  categories!: Table<Category, string>;
  categorySpots!: Table<CategorySpot, string>;
  compositeLinks!: Table<CompositeLink, string>;
  visits!: Table<Visit, string>;
  csvImportBatches!: Table<CsvImportBatch, string>;
  appMeta!: Table<AppMetaRecord, string>;

  constructor(name = 'SpotConquestDB') {
    super(name);
    this.version(1).stores({
      spots: 'id, name, prefecture, deletedAt, updatedAt',
      categories: 'id, type, sortOrder, deletedAt, updatedAt',
      categorySpots: 'id, categoryId, spotId, importBatchId, [categoryId+spotId]',
      compositeLinks:
        'id, compositeCategoryId, individualCategoryId, [compositeCategoryId+individualCategoryId]',
      visits: 'id, spotId, visitDate, deletedAt, createdAt',
      csvImportBatches: 'id, categoryId, importedAt, revertedAt',
      appMeta: 'key',
    });
  }
}

export const defaultDb = new SpotConquestDB();
