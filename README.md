# @nocobase/plugin-field-sequence-pro

在官方 `@nocobase/plugin-field-sequence` 基础上增强，新增**表单变量段**、**值映射字典**、**多维度隔离流水**三大特性。同时保留官方全部功能（固定文本、自动递增、日期、随机字符）。

## 规则类型

| 规则 | 类型 | 说明 | 示例配置 |
|------|------|------|---------|
| 固定文本 | `string` | 静态字符串 | `value: "P-"` |
| 自动递增 | `integer` | 基于计数器的自增数字，支持位数、起始值、重置周期（cron） | `digits: 4, start: 1, cycle: "0 0 1 * *"` |
| 日期 | `date` | 从记录的日期字段取值，支持 Day.js 格式字符串 | `format: "YYYYMMDD"` |
| 随机字符 | `randomChar` | 指定长度和字符集的随机串 | `length: 6, charsets: ["number","uppercase"]` |
| **🆕 表单变量** | `variable` | 从当前表字段取值，支持映射字典和维度隔离 | `path: "business_type", mapping: {"监理":"JL"}, isDimension: true` |

## Pro 增强特性

### 1. 表单变量段 (Variable Pattern)

从正在保存的表单数据中提取字段值作为编码的一部分。

```json
{
  "patterns": [
    { "type": "variable", "options": { "path": "business_type" } },
    { "type": "integer", "options": { "key": 1, "digits": 4 } }
  ]
}
```

记录 `business_type='监理'` → 编码 `监理0001`

### 2. 值映射字典 (Value Mapping)

将变量值与映射字典匹配后替换为短码。

```json
{
  "patterns": [
    {
      "type": "variable",
      "options": {
        "path": "business_type",
        "mapping": { "监理": "JL", "施工": "SG" }
      }
    },
    { "type": "integer", "options": { "key": 1, "digits": 4 } }
  ]
}
```

记录 `business_type='监理'` → 编码 `JL0001`  
记录 `business_type='施工'` → 编码 `SG0002`（独立计数）

### 3. 多维度隔离流水 (Dimension-based Isolation)

变量段（标记 `isDimension: true`）+ 日期段组合成 `dimensionKey`，不同维度的计数器独立递增。例如按业务类型 + 月度隔离：

```json
{
  "patterns": [
    {
      "type": "variable",
      "options": { "path": "business_type", "mapping": { "监理": "JL", "施工": "SG" }, "isDimension": true }
    },
    { "type": "date", "options": { "format": "YYYYMM" } },
    { "type": "integer", "options": { "key": 1, "digits": 4 } }
  ]
}
```

| 操作 | 编码 |
|------|------|
| 插入 `business_type='监理'`（7月第1条） | `JL2026070001` |
| 插入 `business_type='施工'`（7月第1条） | `SG2026070001` ← 独立从 0001 开始 |
| 插入 `business_type='监理'`（7月第2条） | `JL2026070002` ← 监理维度继续递增 |

### 4. 智能映射键输入

当变量指向的字段（如 `business_type`）配置了下拉选项（`enum`/`choices`），配置表单中的映射原值输入框会自动变为选项下拉，无需手工输入。

## 架构

### 服务端

```
src/server/
├── Plugin.ts              # 插件入口：注册字段类型、生命周期钩子、beforeLoad 安全注入
├── collections/
│   └── sequences.ts       # 计数器表定义（+dimensionKey 列 + 四列复合唯一索引）
├── fields/
│   └── sequence-field.ts  # SequenceField：5 种规则注册 + dimension 分组批量逻辑
├── migrations/
│   └── 20250712000001-add-dimension-key.ts  # ALTER TABLE + ADD UNIQUE INDEX
└── __tests__/
    └── sequence-field-pro.test.ts           # 12 测试用例
```

### 客户端

```
src/client/                    # V1 客户端（Formily v1 + ArrayTable）
├── sequence.tsx               # SequenceFieldInterface + RuleTypes + RuleConfigForm
├── SequenceFieldProvider.tsx
├── index.tsx
└── locale/index.ts

src/client-v2/                  # V2 客户端（antd Form + FlowEngine）
├── SequenceRulesConfigureField.tsx  # 自定义配置组件
├── interface.tsx                    # SequenceFieldInterface (V2) + ruleTypes
├── plugin.tsx
├── index.tsx
└── locale.ts
```

### 数据库

`sequences` 表（系统级共享表）：

| 列 | 类型 | 说明 |
|----|------|------|
| `collection` | string | 集合名称 |
| `field` | string | 序列字段名 |
| `key` | integer | 随机 key，区分同字段的多个 integer 规则 |
| `current` | bigInt | 当前已分配的最大序号 |
| `lastGeneratedAt` | date | 最后生成时间（周期重置用） |
| **🆕 `dimensionKey`** | string | 维度隔离标识，`NULL` 为默认计数器 |

**唯一索引**：`UNIQUE (collection, field, key, dimensionKey)`

### 并发安全

所有 integer 计数器操作在同一个数据库事务内完成：

```
SELECT current FROM sequences WHERE (collection, field, key, dimensionKey) — 行锁
  → current + 1
  → UPDATE sequences SET current = next
  → COMMIT
```

PostgreSQL/MariaDB 的行级锁保证同一维度下不会产生重复编号。

### 降级安全

| 场景 | 行为 |
|------|------|
| Pro 启用，字段含 variable | Pro SequenceField 处理，正常生成编码 |
| Pro 禁用，字段含 variable | `beforeLoad` 已将 no-op variable 注入官方 registry → 官方 SequenceField 不崩溃，变量段输出空字符串 |
| Pro 卸载，字段仅含官方规则 | 官方 SequenceField 接管，完全正常 |
| 数据库不含任何 sequence 字段 | 不受任何影响 |

## 安装

```bash
yarn pm enable @nocobase/plugin-field-sequence-pro
```

官方 `@nocobase/plugin-field-sequence` 为内置插件，无需手动禁用。Pro 通过 `registerFieldTypes` 覆盖官方的 `sequence` 字段类型注册。

## 开发

```bash
# 构建
yarn build @nocobase/plugin-field-sequence-pro

# 测试（需要 PostgreSQL）
DB_DIALECT=postgres DB_HOST=localhost DB_PORT=5432 DB_DATABASE=myproject DB_USER=postgres DB_PASSWORD=admin \
  npx vitest run packages/plugins/@nocobase/plugin-field-sequence-pro/src/server/__tests__/sequence-field-pro.test.ts
```

## License

Apache-2.0
"# nocobase-plugin-field-sequence-pro" 
"# nocobase-plugin-field-sequence-pro" 
