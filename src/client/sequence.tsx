import { ArrayItems, ArrayTable, FormButtonGroup, FormDrawer, FormLayout, Submit } from '@formily/antd-v5';
import { onFieldValueChange } from '@formily/core';
import { ISchema, SchemaOptionsContext, useExpressionScope, useField, useForm, useFormEffects } from '@formily/react';
import {
  CollectionFieldInterface,
  Cron,
  SchemaComponent,
  SchemaComponentOptions,
  css,
  interfacesProperties,
  useCompile,
  useToken,
} from '@nocobase/client';
import { error } from '@nocobase/utils/client';
import { Button, Input, Select, Switch } from 'antd';
import React, { useContext, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { NAMESPACE, lang } from './locale';

// ===== Pro: fields handoff from getConfigureFormProperties =====
// EditFieldAction.getSchema() calls getConfigureFormProperties(collectionInfo)
// where collectionInfo IS the parent collection with .fields[].
// This runs SYNCHRONOUSLY before React renders the config form.
// The Portal (FormDrawer) opens later — React Context may not reach it,
// so we bridge the gap with a module-level handoff (overwritten each time,
// no TTL needed, no stale data).
let _handoffFields: any[] = [];

function useScopeTargetFields() {
  const scope = useExpressionScope();
  // AddFieldAction: scope.record = parent collection with full fields
  if (scope?.record?.fields?.length) return scope.record.fields;
  // EditFieldAction: synchronous handoff from getConfigureFormProperties
  return _handoffFields;
}

// ===== Pro: field path selector =====
function VariableFieldPathSelect(props: any) {
  const compile = useCompile();
  const fields = useScopeTargetFields();
  const options = fields.map((f: any) => ({
    value: f.name,
    label: compile(f.uiSchema?.title || f.name) || f.name,
  }));
  return (
    <Select
      popupMatchSelectWidth={false}
      showSearch
      allowClear
      virtual
      optionFilterProp="label"
      {...props}
      options={options}
    />
  );
}

// ===== Pro: smart mapping key input — auto-detects enum from target field =====
function MappingKeySelect(props: any) {
  const compile = useCompile();
  const form = useForm();
  const field = useField();
  const fieldOptions = useScopeTargetFields();
  const pathValue = useMemo(() => {
    try {
      const optionsPath = field.path.parent().parent().parent().parent();
      return form.query(optionsPath.concat('path')).value();
    } catch { return null; }
  }, [form, field.path]);
  const selectedField = useMemo(() => {
    if (!pathValue || !fieldOptions.length) return null;
    return fieldOptions.find((f: any) => f.name === pathValue) || null;
  }, [pathValue, fieldOptions]);
  const enumOptions = useMemo(() => {
    if (!selectedField) return null;
    const s = selectedField.uiSchema || selectedField.schema || {};
    if (Array.isArray(s.enum)) return s.enum;
    const cps = s['x-component-props'] || {};
    if (Array.isArray(cps.options)) return cps.options;
    if (Array.isArray(cps.choices)) return cps.choices;
    return null;
  }, [selectedField]);
  if (enumOptions && enumOptions.length > 0) {
    const opts = enumOptions.map((o: any) => {
      if (typeof o === 'string') return { value: o, label: compile(o) };
      return { value: o.value ?? o.label, label: compile(o.label) || o.value };
    });
    return <Select {...props} options={opts} allowClear showSearch style={{ width: '100%' }} />;
  }
  return <Input {...props} />;
}

// ===== Pro: mapping object ↔ array conversion for ArrayItems =====
function mappingToArray(obj: Record<string, string>): Array<{ key: string; value: string }> {
  return Object.entries(obj || {}).map(([key, value]) => ({ key, value }));
}
function mappingFromArray(arr: Array<{ key?: string; value?: string }>): Record<string, string> {
  const result: Record<string, string> = {};
  (arr || []).forEach((item) => { if (item.key) result[item.key] = item.value || ''; });
  return result;
}

// ===== RuleTypeSelect — from official plugin-field-sequence =====
function RuleTypeSelect(props) {
  const compile = useCompile();
  const { setValuesIn } = useForm();
  const index = ArrayTable.useIndex();

  useFormEffects(() => {
    onFieldValueChange(`patterns.${index}.type`, (field) => {
      const type = RuleTypes[field.value];
      setValuesIn(`patterns.${index}.options`, type.defaults ? { ...type.defaults } : {});
    });
  });

  return (
    <Select popupMatchSelectWidth={false} {...props}>
      {Object.keys(RuleTypes).map((key) => (
        <Select.Option key={key} value={key}>
          {compile(RuleTypes[key].title)}
        </Select.Option>
      ))}
    </Select>
  );
}

// ===== RuleOptions — from official plugin-field-sequence =====
function RuleOptions() {
  const compile = useCompile();
  const { values } = useForm();
  const index = ArrayTable.useIndex();
  const pattern = values.patterns?.[index];
  if (!pattern) return null;
  const { type, options = {} } = pattern;
  const ruleType = RuleTypes[type];
  return (
    <div className={css`display: flex; gap: 1em; flex-wrap: wrap;`}>
      {Object.keys(options)
        .filter((key) => typeof options[key] !== 'undefined' && ruleType.optionRenders[key])
        .map((key) => {
          const Component = ruleType.optionRenders[key];
          const { title } = ruleType.fieldset[key];
          return Component ? (
            <dl key={key} className={css`margin: 0; padding: 0;`}>
              <dt>{compile(title)}</dt>
              <dd className={css`margin-bottom: 0;`}>
                <Component key={key} value={options[key]} />
              </dd>
            </dl>
          ) : null;
        })}
    </div>
  );
}

// ===== RuleTypes — official + Pro variable =====
const RuleTypes = {
  // === official: string ===
  string: {
    title: `{{t("Fixed text", { ns: "${NAMESPACE}" })}}`,
    optionRenders: {
      value(options = { value: '' }) {
        return <code>{options.value}</code>;
      },
    },
    fieldset: {
      value: {
        type: 'string',
        title: `{{t("Text content", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': 'Input',
      },
    },
  },
  // === official: randomChar ===
  randomChar: {
    title: `{{t("Random character", { ns: "${NAMESPACE}" })}}`,
    optionRenders: {
      length: function Length({ value }) {
        return <code>{value}</code>;
      },
      charsets: function Charsets({ value }) {
        const { t } = useTranslation();
        const charsetLabels = {
          number: t('Number', { ns: NAMESPACE }),
          lowercase: t('Lowercase letters', { ns: NAMESPACE }),
          uppercase: t('Uppercase letters', { ns: NAMESPACE }),
          symbol: t('Symbols', { ns: NAMESPACE }),
        };
        return (
          <code>{value?.map((charset) => charsetLabels[charset]).join(', ') || t('Number', { ns: NAMESPACE })}</code>
        );
      },
    },
    fieldset: {
      length: {
        type: 'number',
        title: `{{t("Length", { ns: "${NAMESPACE}" })}}`,
        description: `{{t("Will generate random characters with specified length.", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': 'InputNumber',
        'x-component-props': {
          min: 1,
          max: 32,
        },
        required: true,
        default: 6,
      },
      charsets: {
        type: 'array',
        title: `{{t("Character sets", { ns: "${NAMESPACE}" })}}`,
        description: `{{t("Select character sets to generate random characters.", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': 'Select',
        'x-component-props': {
          mode: 'multiple',
          allowClear: false,
        },
        enum: [
          { value: 'number', label: `{{t("Number", { ns: "${NAMESPACE}" })}}` },
          { value: 'lowercase', label: `{{t("Lowercase letters", { ns: "${NAMESPACE}" })}}` },
          { value: 'uppercase', label: `{{t("Uppercase letters", { ns: "${NAMESPACE}" })}}` },
          { value: 'symbol', label: `{{t("Symbols", { ns: "${NAMESPACE}" })}}` },
        ],
        required: true,
        default: ['number'],
        'x-validator': {
          minItems: 1,
          message: `{{t("At least one character set should be selected", { ns: "${NAMESPACE}" })}}`,
        },
      },
    },
    defaults: {
      length: 6,
      charsets: ['number'],
    },
  },
  // === official: integer ===
  integer: {
    title: `{{t("Autoincrement", { ns: "${NAMESPACE}" })}}`,
    optionRenders: {
      digits: function Digits({ value }) {
        return <code>{value}</code>;
      },
      start: function Start({ value }) {
        return <code>{value}</code>;
      },
      cycle: Cron.ReadPretty,
    },
    fieldset: {
      digits: {
        type: 'number',
        title: `{{t("Digits", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': 'InputNumber',
        'x-component-props': {
          min: 1,
          max: 10,
        },
        required: true,
        default: 1,
        'x-reactions': {
          target: 'start',
          fulfill: {
            schema: {
              'x-component-props.max': '{{ 10 ** $self.value - 1 }}',
            },
          },
        },
      },
      start: {
        type: 'number',
        title: `{{t("Start from", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': 'InputNumber',
        'x-component-props': {
          min: 0,
        },
        required: true,
        default: 0,
      },
      cycle: {
        type: 'string',
        title: `{{t("Reset cycle", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        ['x-component']({ value, onChange }) {
          const shortValues = [
            { label: 'No reset', value: 0 },
            { label: 'Daily', value: 1, cron: '0 0 * * *' },
            { label: 'Every Monday', value: 2, cron: '0 0 * * 1' },
            { label: 'Monthly', value: 3, cron: '0 0 1 * *' },
            { label: 'Yearly', value: 4, cron: '0 0 1 1 *' },
            { label: 'Customize', value: 5, cron: '* * * * *' },
          ];
          const option =
            typeof value === 'undefined'
              ? shortValues[0]
              : shortValues.find((item) => {
                  return item.cron == value;
                }) || shortValues[5];
          return (
            <fieldset>
              <Select value={option.value} onChange={(v) => onChange(shortValues[v].cron)}>
                {shortValues.map((item) => (
                  <Select.Option key={item.value} value={item.value}>
                    {lang(item.label)}
                  </Select.Option>
                ))}
              </Select>
              {option.value === 5 ? <Cron value={value} onChange={onChange} clearButton={false} /> : null}
            </fieldset>
          );
        },
        default: null,
      },
    },
    defaults: {
      digits: 4,
      start: 1,
    },
  },
  // === official: date ===
  date: {
    title: `{{t("Date", { ns: "${NAMESPACE}" })}}`,
    optionRenders: {
      format(options = { value: 'YYYYMMDD' }) {
        return <code>{options.value}</code>;
      },
    },
    fieldset: {
      format: {
        type: 'string',
        title: `{{t("Date format", { ns: "${NAMESPACE}" })}}`,
        description: `{{t('Supports all formats of the Day.js library, such as "YYYYMMDD", "YYYY-MM-DD", etc.', { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': 'Input',
        default: 'YYYYMMDD',
      },
    },
    defaults: {
      format: 'YYYYMMDD',
    },
  },
  // === Pro: variable ===
  variable: {
    title: `{{t("Field variable", { ns: "${NAMESPACE}" })}}`,
    optionRenders: {
      path({ value } = { value: '' }) { return <code>{value || '—'}</code>; },
      mapping({ value } = {} as any) {
        if (!value || (typeof value === 'object' && !Object.keys(value).length)) return null;
        if (Array.isArray(value)) return <code>{value.filter((e: any) => e.key).map((e: any) => `${e.key}->${e.value}`).join(', ')}</code>;
        return <code>{Object.entries(value as Record<string, string>).map(([k, v]) => `${k}->${v}`).join(', ')}</code>;
      },
      isDimension({ value } = {} as any) { return value ? <code>✓</code> : null; },
    },
    fieldset: {
      path: {
        type: 'string',
        title: `{{t("Field path", { ns: "${NAMESPACE}" })}}`,
        description: `{{t("Select the field to extract value from, e.g. 'business_type'.", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': VariableFieldPathSelect,
        required: true,
        default: '',
      },
      mapping: {
        type: 'array',
        title: `{{t("Value mapping", { ns: "${NAMESPACE}" })}}`,
        description: `{{t("Map original values to codes, e.g. Chinese → abbreviation.", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem',
        'x-component': 'ArrayItems',
        items: {
          type: 'object',
          properties: {
            space: {
              type: 'void', 'x-component': 'Space',
              properties: {
                key: { type: 'string', 'x-decorator': 'FormItem', 'x-component': MappingKeySelect, 'x-component-props': { placeholder: `{{t("Original value", { ns: "${NAMESPACE}" })}}` } },
                value: { type: 'string', 'x-decorator': 'FormItem', 'x-component': 'Input', 'x-component-props': { placeholder: `{{t("Mapped value", { ns: "${NAMESPACE}" })}}` } },
                remove: { type: 'void', 'x-decorator': 'FormItem', 'x-component': 'ArrayItems.Remove' },
              },
            },
          },
        },
        properties: {
          add: { type: 'void', title: `{{t("Add mapping", { ns: "${NAMESPACE}" })}}`, 'x-component': 'ArrayItems.Addition' },
        },
      },
      isDimension: {
        type: 'boolean',
        title: `{{t("As independent dimension for counter reset", { ns: "${NAMESPACE}" })}}`,
        description: `{{t("When enabled, different values of this variable will maintain independent counters.", { ns: "${NAMESPACE}" })}}`,
        'x-decorator': 'FormItem', 'x-component': 'Switch', default: false,
      },
    },
    defaults: { path: '', mapping: {}, isDimension: false },
  },
};

// ===== RuleConfigForm — official + Pro ArrayItems/Switch merge + mapping conversion =====
export function RuleConfigForm() {
  const { t } = useTranslation();
  const compile = useCompile();
  const schemaOptions = useContext(SchemaOptionsContext);
  const { values, setValuesIn } = useForm();
  const index = ArrayTable.useIndex();
  const { type, options } = values.patterns[index];
  const ruleType = RuleTypes[type];
  const { token } = useToken();
  const mergedComponents = useMemo(() => ({ ...schemaOptions.components, ArrayItems, Switch }), [schemaOptions.components]);
  return ruleType?.fieldset ? (
    <Button
      type="link"
      onClick={() => {
        // fix https://nocobase.height.app/T-2868
        FormDrawer({ title: compile(ruleType.title), zIndex: token.zIndexPopupBase + 1000 }, () => {
          return (
            <FormLayout layout="vertical">
              <SchemaComponentOptions scope={schemaOptions.scope} components={mergedComponents}>
                <SchemaComponent
                  schema={{
                    type: 'object',
                    'x-component': 'fieldset',
                    properties: ruleType.fieldset,
                  }}
                />
              </SchemaComponentOptions>
              <FormDrawer.Footer>
                <FormButtonGroup className={css`justify-content: flex-end;`}>
                  <Submit
                    onSubmit={(values) => {
                      return values;
                    }}
                  >
                    {t('Submit')}
                  </Submit>
                </FormButtonGroup>
              </FormDrawer.Footer>
            </FormLayout>
          );
        })
          .open({
            initialValues: {
              ...(options || {}),
              mapping: type === 'variable' ? mappingToArray(options?.mapping || {}) : options?.mapping,
            },
          })
          .then((savedValues) => {
            setValuesIn(`patterns.${index}`, {
              type,
              options: {
                ...savedValues,
                // Pro: convert array back to object for server
                mapping: type === 'variable' ? mappingFromArray(savedValues.mapping) : savedValues.mapping,
              },
            });
          })
          .catch((err) => {
            error(err);
          });
      }}
    >
      {t('Configure')}
    </Button>
  ) : null;
}

// ===== SequenceFieldInterface — official + Pro variable =====
export class SequenceFieldInterface extends CollectionFieldInterface {
  name = 'sequence';
  type = 'object';
  group = 'advanced';
  order = 3;
  title = `{{t("Sequence", { ns: "${NAMESPACE}" })}}`;
  description = `{{t("Automatically generate codes based on configured rules, supporting combinations of dates, numbers, text, and field variables.", { ns: "${NAMESPACE}" })}}`;
  sortable = true;
  default = {
    type: 'sequence',
    uiSchema: {
      type: 'string',
      'x-component': 'Input',
      'x-component-props': {},
    },
  };
  availableTypes = ['sequence'];
  hasDefaultValue = false;
  filterable = {
    operators: interfacesProperties.operators.string,
  };
  titleUsable = true;
  properties = {
    ...interfacesProperties.defaultProps,
    unique: interfacesProperties.unique,
    patterns: {
      type: 'array',
      title: `{{t("Sequence rules", { ns: "${NAMESPACE}" })}}`,
      required: true,
      'x-decorator': 'FormItem',
      'x-component': 'ArrayTable',
      items: {
        type: 'object',
        properties: {
          sort: {
            type: 'void',
            'x-component': 'ArrayTable.Column',
            'x-component-props': { width: 50, title: '', align: 'center' },
            properties: {
              sort: {
                type: 'void',
                'x-component': 'ArrayTable.SortHandle',
              },
            },
          },
          type: {
            type: 'void',
            'x-component': 'ArrayTable.Column',
            'x-component-props': { title: `{{t("Type", { ns: "${NAMESPACE}" })}}` },
            properties: {
              type: {
                type: 'string',
                name: 'type',
                required: true,
                'x-decorator': 'FormItem',
                'x-component': RuleTypeSelect,
              },
            },
          },
          options: {
            type: 'void',
            'x-component': 'ArrayTable.Column',
            'x-component-props': { title: `{{t("Rule content", { ns: "${NAMESPACE}" })}}` },
            properties: {
              options: {
                type: 'object',
                name: 'options',
                'x-component': RuleOptions,
              },
            },
          },
          operations: {
            type: 'void',
            'x-component': 'ArrayTable.Column',
            'x-component-props': {
              title: `{{t("Operations", { ns: "${NAMESPACE}" })}}`,
              dataIndex: 'operations',
              fixed: 'right',
              className: css`
                > *:not(:last-child) {
                  margin-right: 0.5em;
                }
                button {
                  padding: 0;
                }
              `,
            },
            properties: {
              config: {
                type: 'void',
                properties: {
                  options: {
                    type: 'object',
                    'x-component': RuleConfigForm,
                  },
                },
              },
              remove: {
                type: 'void',
                'x-component': 'ArrayTable.Remove',
              },
            },
          },
        },
      },
      properties: {
        add: {
          type: 'void',
          'x-component': 'ArrayTable.Addition',
          'x-component-props': {
            defaultValue: { type: 'integer', options: { ...RuleTypes.integer.defaults } },
          },
          title: `{{t("Add rule", { ns: "${NAMESPACE}" })}}`,
        },
      },
    },
    inputable: {
      type: 'boolean',
      title: `{{t("Inputable", { ns: "${NAMESPACE}" })}}`,
      'x-decorator': 'FormItem',
      'x-component': 'Checkbox',
    },
    match: {
      type: 'boolean',
      title: `{{t("Match rules", { ns: "${NAMESPACE}" })}}`,
      'x-decorator': 'FormItem',
      'x-component': 'Checkbox',
      'x-reactions': {
        dependencies: ['inputable'],
        fulfill: {
          state: {
            value: '{{$deps[0] && $self.value}}',
            visible: '{{$deps[0] === true}}',
          },
        },
      },
    },
  };

  // EditFieldAction calls getConfigureFormProperties(collectionInfo) where
  // collectionInfo IS the parent collection. Save fields synchronously so
  // the Portal can read them even though React Context doesn't reach it.
  getConfigureFormProperties(collectionInfo?: any) {
    if (collectionInfo?.fields?.length) {
      _handoffFields = collectionInfo.fields.filter((f: any) => f.interface);
    }
    return super.getConfigureFormProperties(collectionInfo);
  }

}
