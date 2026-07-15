import { Migration } from '@nocobase/server';
import { DataTypes } from '@nocobase/database';

export default class AddDimensionKeyMigration extends Migration {
  appVersion = '<2.1.21';
  on = 'beforeLoad';

  async up() {
    const { db } = this.context;
    const collection = db.collection({
      name: 'sequences',
      fields: [
        { type: 'string', name: 'collection' },
        { type: 'string', name: 'field' },
        { type: 'integer', name: 'key' },
        { type: 'bigInt', name: 'current' },
        { type: 'date', name: 'lastGeneratedAt' },
        { type: 'string', name: 'dimensionKey' },
      ],
    });

    const tableNameWithSchema = collection.getTableNameWithSchema();
    const dimCol = collection.getField('dimensionKey');
    const colExists = await dimCol.existsInDb();

    // tableNameWithSchema may be a TableName object in Sequelize v7+ — use String() for string ops
    const rawTableName = typeof tableNameWithSchema === 'string'
      ? tableNameWithSchema
      : String(tableNameWithSchema.tableName || tableNameWithSchema);

    await db.sequelize.transaction(async (transaction) => {
      if (!colExists) {
        await this.queryInterface.addColumn(tableNameWithSchema, dimCol.columnName(), {
          type: DataTypes.STRING,
        }, { transaction });
      }

      const indexes = (await this.queryInterface.showIndex(tableNameWithSchema, { transaction })) as any[];
      const indexName = rawTableName.replace(/"/g, '') + '_collection_field_key_dimension_key_uk';
      const existingIndexes = indexes.map((idx) => idx.name);

      if (!existingIndexes.includes(indexName)) {
        await this.queryInterface.addIndex(
          tableNameWithSchema,
          [
            collection.getField('collection').columnName(),
            collection.getField('field').columnName(),
            collection.getField('key').columnName(),
            dimCol.columnName(),
          ],
          {
            name: indexName,
            unique: true,
            transaction,
          },
        );
      }
    });

    db.removeCollection('sequences');
  }

  async down() {}
}
