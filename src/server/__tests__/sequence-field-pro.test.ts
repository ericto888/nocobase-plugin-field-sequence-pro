/**
 * Tests for plugin-field-sequence-pro enhancements:
 * - variable pattern extraction
 * - value mapping
 * - dimension-based isolation
 */

import { Database, mockDatabase as createMockDB } from '@nocobase/database';
import dayjs from 'dayjs';
import { SequenceField } from '../fields/sequence-field';

const RUN_ID = `${Date.now()}_`;
let uid = 0;
const nextUid = () => `${RUN_ID}${++uid}`;

describe('sequence field pro', () => {
  let db: Database;

  beforeEach(async () => {
    db = createMockDB({}) as any;
    db.registerFieldTypes({ sequence: SequenceField });
    db.collection({
      name: 'sequences',
      dataCategory: 'system',
      shared: true,
      fields: [
        { name: 'collection', type: 'string' },
        { name: 'field', type: 'string' },
        { name: 'key', type: 'integer' },
        { name: 'current', type: 'bigInt' },
        { name: 'lastGeneratedAt', type: 'date' },
        { name: 'dimensionKey', type: 'string' },
      ],
    });
    await db.sync();
  });

  afterEach(async () => {
    await db.close();
  });

  describe('variable pattern', () => {
    it('should extract field value from instance', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type' } },
              { type: 'integer', options: { key: 1 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('监理0');
      expect((await M.create({ business_type: '施工' })).get('code')).toBe('施工1');
    });

    it('should apply value mapping', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL', '施工': 'SG' } } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0000');
      expect((await M.create({ business_type: '施工' })).get('code')).toBe('SG0001');
    });

    it('should return original value when mapping has no match', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL' } } },
              { type: 'integer', options: { key: 1 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ business_type: '未知' })).get('code')).toBe('未知0');
    });

    it('should return empty string for null field value', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type' } },
              { type: 'integer', options: { key: 1 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({})).get('code')).toBe('0');
    });
  });

  describe('dimension-based isolation', () => {
    it('should maintain independent counters per dimension', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL', '施工': 'SG' }, isDimension: true } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0000');
      expect((await M.create({ business_type: '施工' })).get('code')).toBe('SG0000');
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0001');
      expect((await M.create({ business_type: '施工' })).get('code')).toBe('SG0001');
    });

    it('should combine variable and date in dimensionKey', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL', '施工': 'SG' }, isDimension: true } },
              { type: 'date', options: { format: 'YYYYMM' } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      const YYYYMM = dayjs(new Date()).format('YYYYMM');
      expect((await M.create({ business_type: '监理' })).get('code')).toBe(`JL${YYYYMM}0000`);
      expect((await M.create({ business_type: '施工' })).get('code')).toBe(`SG${YYYYMM}0000`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe(`JL${YYYYMM}0001`);
    });

    it('should work with multiple dimension variables', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'project_type' },
          { type: 'string', name: 'region' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'project_type', mapping: { '房建': 'FJ' }, isDimension: true } },
              { type: 'variable', options: { path: 'region', mapping: { '华东': 'HD' }, isDimension: true } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ project_type: '房建', region: '华东' })).get('code')).toBe('FJHD0000');
      expect((await M.create({ project_type: '房建', region: '华东' })).get('code')).toBe('FJHD0001');
    });

    it('should use default counter when no dimension variables configured', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type' } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('监理0000');
      expect((await M.create({ business_type: '施工' })).get('code')).toBe('施工0001');
    });
  });

  describe('mixed patterns with variable', () => {
    it('should combine fixed text, variable, date, and integer', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'string', options: { value: 'P-' } },
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL' }, isDimension: true } },
              { type: 'date', options: { format: 'YYYYMM' } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      const YYYYMM = dayjs(new Date()).format('YYYYMM');
      expect((await M.create({ business_type: '监理' })).get('code')).toBe(`P-JL${YYYYMM}0000`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe(`P-JL${YYYYMM}0001`);
    });

    it('should support inputable with variable pattern', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL' }, isDimension: true } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
            inputable: true, match: true,
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0000');
      expect((await M.create({ business_type: '监理', code: 'JL0005' })).get('code')).toBe('JL0005');
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0006');
    });

    it('should keep counters isolated with manual input per dimension', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL', '施工': 'SG' }, isDimension: true } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
            inputable: true, match: true,
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0000');
      expect((await M.create({ business_type: '监理', code: 'JL0100' })).get('code')).toBe('JL0100');
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0101');
      expect((await M.create({ business_type: '施工' })).get('code')).toBe('SG0000');
    });
  });

  describe('dimension edge cases', () => {
    it('should handle undefined dimension variable gracefully', async () => {
      const id = nextUid();
      db.collection({
        name: `tests_${id}`,
        fields: [
          { type: 'string', name: 'business_type' },
          {
            type: 'sequence', name: 'code',
            patterns: [
              { type: 'variable', options: { path: 'business_type', mapping: { '监理': 'JL' }, isDimension: true } },
              { type: 'integer', options: { key: 1, digits: 4 } },
            ],
          },
        ],
      });
      await db.sync();
      const M = db.getModel(`tests_${id}`);
      expect((await M.create({})).get('code')).toBe('0000');
      expect((await M.create({ business_type: '监理' })).get('code')).toBe('JL0000');
      expect((await M.create({})).get('code')).toBe('0001');
    });
  });
});
