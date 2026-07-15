import { DeleteOutlined, MenuOutlined, PlusOutlined } from '@ant-design/icons';
import type { FieldConfigurePropertyComponentProps } from '@nocobase/client-v2';
import { Button, Drawer, Form, Input, InputNumber, Select, Space, Switch, Table, theme } from 'antd';
import type { FormListFieldData, Rule } from 'antd/es/form';
import { cloneDeep, get } from 'lodash';
import React, { useMemo, useState } from 'react';
import { useT } from './locale';

// ===== Pro: CollectionFieldSelect — current collection field picker =====
function CollectionFieldSelect({ value, onChange, collection, disabled }: {
  value?: string; onChange?: (v: string) => void;
  collection?: Record<string, any>; disabled?: boolean;
}) {
  const t = useT();
  const options = useMemo(() => {
    const fields: any[] = collection?.fields || [];
    return fields
      .filter((f: any) => f.interface)
      .map((f: any) => ({ value: f.name, label: f.uiSchema?.title || f.name, uiSchema: f.uiSchema }));
  }, [collection]);
  return <Select value={value || undefined} onChange={onChange} options={options} allowClear showSearch disabled={disabled} placeholder={t('Select field')} style={{ width: '100%' }} />;
}

// ===== Pro: MappingKeySelect — smart key input, relative path to sibling "path" field =====
// Uses the collection fields metadata to detect enum/choices on the target field.
// In V2 the Form.Item is at "path" level; from inside KeyValueList entries the "path"
// value lives at the parent Form (configForm) which was passed as form prop.
function MappingKeySelect({ value, onChange, disabled, form, collection }: {
  value?: string; onChange?: (v: string) => void;
  disabled?: boolean; form?: any; collection?: Record<string, any>;
}) {
  const t = useT();

  // Use the configForm to watch the sibling "path" field at its root level
  const pathValue = form ? Form.useWatch('path', form) : undefined;
  const selectedField = useMemo(() => {
    const fields: any[] = collection?.fields || [];
    if (!pathValue || !fields.length) return null;
    return fields.find((f: any) => f.name === pathValue) || null;
  }, [pathValue, collection]);

  const enumOpts = useMemo(() => {
    if (!selectedField) return null;
    const s = selectedField.uiSchema || selectedField.schema || {};
    if (Array.isArray(s.enum)) return s.enum;
    const cps = s['x-component-props'] || {};
    if (Array.isArray(cps.options)) return cps.options;
    if (Array.isArray(cps.choices)) return cps.choices;
    return null;
  }, [selectedField]);

  if (enumOpts) {
    const opts = enumOpts.map((o: any) => {
      if (typeof o === 'string') return { value: o, label: o };
      return { value: o.value ?? o.label, label: o.label ?? o.value };
    });
    return <Select value={value || undefined} onChange={onChange} options={opts} allowClear showSearch disabled={disabled} style={{ width: '100%' }} />;
  }

  return <Input disabled={disabled} value={value} onChange={(e) => onChange?.(e.target.value)} placeholder={t('Original value')} />;
}

const cronCycleOptions = [
  { label: '{{t("No reset")}}', value: '__none__', cron: null },
  { label: '{{t("Daily")}}', value: '0 0 * * *', cron: '0 0 * * *' },
  { label: '{{t("Every Monday")}}', value: '0 0 * * 1', cron: '0 0 * * 1' },
  { label: '{{t("Monthly")}}', value: '0 0 1 * *', cron: '0 0 1 * *' },
  { label: '{{t("Yearly")}}', value: '0 0 1 1 *', cron: '0 0 1 1 *' },
  { label: '{{t("Customize")}}', value: '__custom__', cron: '* * * * *' },
];

function compileLegacyTemplate(value: React.ReactNode, t: (key: string) => string) {
  if (typeof value !== 'string') return value;
  const matched = value.match(/^\s*\{\{\s*t\s*\(\s*(['"])(.*?)\1(?:\s*,[\s\S]*?)?\)\s*\}\}\s*$/);
  return matched?.[2] ? t(matched[2]) : value;
}

function normalizeSchemaEnum(schemaEnum: unknown, t: (key: string) => string) {
  if (!Array.isArray(schemaEnum)) return [];
  return schemaEnum.map((item) => {
    if (typeof item === 'object' && item !== null) {
      const option = item as { label?: React.ReactNode; value?: string | number | boolean };
      return { value: option.value, label: compileLegacyTemplate(option.label ?? option.value, t) };
    }
    return { value: item, label: String(item) };
  });
}

function getRuleTypeDefaults(ruleType?: Record<string, any>) {
  if (ruleType?.defaults) return cloneDeep(ruleType.defaults);
  return (ruleType?.fields || []).reduce((memo: Record<string, any>, field: Record<string, any>) => {
    if (field.default !== undefined) memo[field.name] = cloneDeep(field.default);
    return memo;
  }, {});
}

function getRuleTypeFieldValue(ruleType: Record<string, any>, options: Record<string, any>, fieldName: string) {
  if (Object.prototype.hasOwnProperty.call(options, fieldName)) return options[fieldName];
  const field = (ruleType?.fields || []).find((item: Record<string, any>) => item.name === fieldName);
  return field?.default;
}

function CronCycleEditor(props: { value?: string | null; onChange?: (value?: string | null) => void; disabled?: boolean }) {
  const t = useT();
  const value = props.value ?? null;
  const matchedOption = cronCycleOptions.find((option) => option.cron === value);
  const selectedValue = matchedOption?.value || (value ? '__custom__' : '__none__');
  const customValue = selectedValue === '__custom__' ? value || '* * * * *' : undefined;
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Select
        disabled={props.disabled}
        value={selectedValue}
        options={cronCycleOptions.map((option) => ({ value: option.value, label: compileLegacyTemplate(option.label, t) }))}
        onChange={(nextValue) => {
          const option = cronCycleOptions.find((item) => item.value === nextValue);
          props.onChange?.(option?.cron);
        }}
      />
      {selectedValue === '__custom__' ? (
        <Input disabled={props.disabled} value={customValue} onChange={(event) => props.onChange?.(event.target.value)} />
      ) : null}
    </Space>
  );
}

// Pro: Key-Value list component for mapping
function KeyValueListEditor(props: { value?: Record<string, string>; onChange?: (value: Record<string, string>) => void; disabled?: boolean; form?: any; collection?: Record<string, any> }) {
  const t = useT();
  const entries = useMemo<[string, string][]>(() => {
    if (!props.value || typeof props.value !== 'object') return [];
    return Object.entries(props.value);
  }, [props.value]);

  const updateEntry = (index: number, key: string, val: string) => {
    const newEntries = [...entries];
    newEntries[index] = [key, val];
    const obj: Record<string, string> = {};
    for (const [k, v] of newEntries) {
      if (k !== '') obj[k] = v;
    }
    props.onChange?.(obj);
  };

  const removeEntry = (index: number) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < entries.length; i++) {
      if (i !== index && entries[i][0] !== '') obj[entries[i][0]] = entries[i][1];
    }
    props.onChange?.(obj);
  };

  const addEntry = () => {
    props.onChange?.({ ...(props.value || {}), '': '' });
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      {entries.map(([key, val], index) => (
        <Space key={index} style={{ display: 'flex' }}>
          <MappingKeySelect
            disabled={props.disabled}
            value={key}
            onChange={(v: string) => updateEntry(index, v, val)}
            form={props.form}
            collection={props.collection}
          />
          <Input
            disabled={props.disabled}
            placeholder={t('Mapped value')}
            value={val}
            onChange={(e) => updateEntry(index, key, e.target.value)}
            style={{ width: 160 }}
          />
          <Button
            aria-label={t('Delete')}
            disabled={props.disabled}
            icon={<DeleteOutlined />}
            size="small"
            type="text"
            onClick={() => removeEntry(index)}
          />
        </Space>
      ))}
      <Button block disabled={props.disabled} icon={<PlusOutlined />} type="dashed" onClick={addEntry}>
        {t('Add mapping')}
      </Button>
    </Space>
  );
}

function SequenceRuleOptionControl(
  { field, ruleType, disabled, collection, value, onChange, form, ...absorbed }:
  { field: Record<string, any>; ruleType?: Record<string, any>; disabled?: boolean; collection?: Record<string, any>; value?: any; onChange?: (value: any) => void; form?: any },
) {
  void absorbed; // absorb Form.Item-injected DOM props (validateFirst, etc.)
  const t = useT();
  const componentProps = { ...(field.componentProps || {}) };

  if (field.component === 'InputNumber') {
    return <InputNumber style={{ width: '100%' }} disabled={disabled} value={value} onChange={onChange} {...componentProps} />;
  }
  if (field.component === 'Select') {
    return <Select disabled={disabled} value={value} onChange={onChange} options={normalizeSchemaEnum(field.enum, t)} {...componentProps} />;
  }
  if (field.component === 'CronCycle') {
    return <CronCycleEditor value={value} onChange={onChange} disabled={disabled} />;
  }
  if (field.component === 'Switch') {
    return <Switch disabled={disabled} checked={value} onChange={onChange} />;
  }
  // Pro: KeyValueList — forward form/collection for MappingKeySelect
  if (field.component === 'KeyValueList') {
    return <KeyValueListEditor value={value} onChange={onChange} disabled={disabled} form={form} collection={collection} />;
  }
  // Pro: CollectionFieldSelect
  if (field.component === 'CollectionFieldSelect') {
    return <CollectionFieldSelect value={value} onChange={onChange} disabled={disabled} collection={collection} />;
  }
  return <Input disabled={disabled} value={value} onChange={(e) => onChange?.(e.target.value)} />;
}

function SequenceRuleOptionsForm(props: { ruleType?: Record<string, any>; disabled?: boolean; collection?: Record<string, any>; form?: any }) {
  const t = useT();
  const fields = props.ruleType?.fields || [];

  return (
    <>
      {fields.map((field: Record<string, any>) => {
        const label = compileLegacyTemplate(field.label || field.name, t);
        const rules: Rule[] = [];
        if (field.required) rules.push({ required: true, message: t('Required') });
        if (field.componentProps?.mode === 'multiple') {
          rules.push({
            validator: async (_: unknown, val: unknown[]) => {
              if (field.required && (!Array.isArray(val) || val.length === 0)) {
                throw new Error(t('Required'));
              }
            },
          });
        }
        return (
          <Form.Item key={field.name} name={field.name} label={label} tooltip={field.tooltip ? compileLegacyTemplate(field.tooltip, t) : undefined} rules={rules.length ? rules : undefined}>
            <SequenceRuleOptionControl field={field} ruleType={props.ruleType} disabled={props.disabled} collection={props.collection} form={props.form} />
          </Form.Item>
        );
      })}
    </>
  );
}

function SequenceRuleOptionsSummary(props: { ruleType?: Record<string, any>; options?: Record<string, any> }) {
  const t = useT();
  const fields = props.ruleType?.fields || [];
  const options = props.options || {};
  const visibleFields = fields.filter((field: Record<string, any>) => {
    return getRuleTypeFieldValue(props.ruleType || {}, options, field.name) !== undefined;
  });

  if (!props.ruleType || !visibleFields.length) return null;

  const renderValue = (field: Record<string, any>) => {
    const val = getRuleTypeFieldValue(props.ruleType || {}, options, field.name);
    if (field.component === 'Select' && Array.isArray(val)) {
      const labels = normalizeSchemaEnum(field.enum, t)
        .filter((option) => val.includes(option.value))
        .map((option) => option.label);
      return labels.join(', ');
    }
    if (field.component === 'CronCycle') {
      const option = cronCycleOptions.find((item) => item.cron === val);
      return compileLegacyTemplate(option?.label || (val ? 'Customize' : 'No reset'), t);
    }
    if (field.component === 'KeyValueList' && typeof val === 'object' && val !== null) {
      const pairs = Object.entries(val as Record<string, string>);
      if (!pairs.length) return '—';
      return pairs.map(([k, v]) => `${k}→${v}`).join(', ');
    }
    if (field.component === 'Switch') {
      return val ? '✓' : '✗';
    }
    return val;
  };

  return (
    <Space size="large" wrap>
      {visibleFields.map((field: Record<string, any>) => (
        <dl key={field.name} style={{ margin: 0, padding: 0 }}>
          <dt>{compileLegacyTemplate(field.label || field.name, t)}</dt>
          <dd style={{ marginBottom: 0 }}>
            <code>{renderValue(field)}</code>
          </dd>
        </dl>
      ))}
    </Space>
  );
}

export function SequenceRulesConfigureField(props: FieldConfigurePropertyComponentProps) {
  const t = useT();
  const { token } = theme.useToken();
  const [configForm] = Form.useForm();
  const [draggingIndex, setDraggingIndex] = useState<number>();
  const [editingRule, setEditingRule] = useState<{
    fieldName: number;
    initialValues: Record<string, any>;
    title: React.ReactNode;
    ruleType?: Record<string, any>;
  }>();
  const ruleTypes = useMemo(() => props.schema?.['x-component-props']?.ruleTypes || [], [props.schema]);
  const defaultType = ruleTypes.find((item: Record<string, any>) => item.value === 'integer') || ruleTypes[0];
  const defaultValue = { type: defaultType?.value, options: getRuleTypeDefaults(defaultType) };
  const ruleTypeOptions = useMemo(
    () => ruleTypes.map((item: Record<string, any>) => ({
      value: item.value,
      label: compileLegacyTemplate(item.label, t),
    })),
    [ruleTypes, t],
  );
  const [formKey, setFormKey] = useState(0);

  const openConfigure = (field: FormListFieldData) => {
    const row = get(props.form?.getFieldValue(props.namePath), field.name);
    const ruleType = ruleTypes.find((item: Record<string, any>) => item.value === row?.type) || defaultType;
    const iv = { ...getRuleTypeDefaults(ruleType), ...(row?.options || {}) };
    setEditingRule({ fieldName: field.name, initialValues: iv, title: compileLegacyTemplate(ruleType?.label || ruleType?.value, t), ruleType });
    setFormKey((k) => k + 1);
  };

  const closeConfigure = () => {
    setEditingRule(undefined);
    configForm.resetFields();
  };

  const submitConfigure = async () => {
    const values = await configForm.validateFields();
    if (!editingRule || !values) return;
    const previousOptions = get(props.form?.getFieldValue(props.namePath), [editingRule.fieldName, 'options']) || {};
    const preservedOptions =
      editingRule.ruleType?.value === 'integer' && previousOptions.key != null ? { key: previousOptions.key } : {};
    props.form?.setFieldValue([...props.namePath, editingRule.fieldName, 'options'], {
      ...preservedOptions,
      ...values,
    });
    closeConfigure();
  };

  return (
    <Form.Item label={props.title} tooltip={props.tooltip} required={props.schema?.required}>
      <Form.List
        name={props.namePath}
        rules={
          props.schema?.required
            ? [{
                async validator(_, value) {
                  if (!value?.length) throw new Error(t('Please add at least one rule'));
                },
              }]
            : undefined
        }
      >
        {(fields, { add, move, remove }, { errors }) => (
          <>
            <Table
              rowKey="key"
              pagination={false}
              dataSource={fields}
              size="small"
              footer={() => (
                <Button
                  block
                  icon={<PlusOutlined />}
                  disabled={props.disabled}
                  type="dashed"
                  onClick={() => add(cloneDeep(defaultValue))}
                >
                  {t('Add rule')}
                </Button>
              )}
              onRow={(field) => {
                const dropIndex = fields.findIndex((item) => item.key === field.key);
                return {
                  onDragOver: (event) => event.preventDefault(),
                  onDrop: () => {
                    if (draggingIndex === undefined || draggingIndex === dropIndex) return;
                    move(draggingIndex, dropIndex);
                    setDraggingIndex(undefined);
                  },
                  onDragEnd: () => setDraggingIndex(undefined),
                };
              }}
              columns={[
                {
                  title: '', width: 50, align: 'center',
                  render: (_, field, index) => (
                    <span
                      aria-label={t('Drag sort')}
                      draggable={!props.disabled}
                      onDragStart={() => setDraggingIndex(index)}
                      style={{
                        color: 'var(--ant-color-text-tertiary)',
                        cursor: props.disabled ? 'not-allowed' : 'grab',
                        display: 'inline-flex',
                      }}
                    >
                      <MenuOutlined />
                    </span>
                  ),
                },
                {
                  title: t('Type'), width: 260,
                  render: (_, field) => (
                    <Form.Item name={[field.name, 'type']} rules={[{ required: true }]} style={{ marginBottom: 0 }}>
                      <Select
                        disabled={props.disabled}
                        options={ruleTypeOptions}
                        onChange={(nextType) => {
                          const nextRuleType = ruleTypes.find((item: Record<string, any>) => item.value === nextType);
                          props.form?.setFieldValue(
                            [...props.namePath, field.name, 'options'],
                            getRuleTypeDefaults(nextRuleType),
                          );
                        }}
                      />
                    </Form.Item>
                  ),
                },
                {
                  title: t('Rule content'),
                  render: (_, field) => (
                    <Form.Item shouldUpdate noStyle>
                      {() => {
                        const row = get(props.form?.getFieldValue(props.namePath), field.name);
                        const rt = ruleTypes.find((item: Record<string, any>) => item.value === row?.type) || defaultType;
                        return <SequenceRuleOptionsSummary ruleType={rt} options={row?.options} />;
                      }}
                    </Form.Item>
                  ),
                },
                {
                  title: t('Operations'), width: 180,
                  render: (_, field) => (
                    <Space>
                      <Button disabled={props.disabled} size="small" type="link" onClick={() => openConfigure(field)}>
                        {t('Configure')}
                      </Button>
                      <Button
                        aria-label={t('Delete')}
                        disabled={props.disabled}
                        icon={<DeleteOutlined />}
                        size="small"
                        type="text"
                        onClick={() => remove(field.name)}
                      />
                    </Space>
                  ),
                },
              ]}
            />
            <Form.ErrorList errors={errors} />
            <Drawer
              destroyOnClose
              title={editingRule?.title}
              open={!!editingRule}
              width={640}
              zIndex={token.zIndexPopupBase + 1000}
              onClose={closeConfigure}
              footer={
                <Button type="primary" onClick={submitConfigure}>
                  {t('Submit')}
                </Button>
              }
            >
              {editingRule && (
                <Form
                  key={formKey}
                  form={configForm}
                  initialValues={editingRule.initialValues}
                  layout="vertical"
                  preserve={false}
                >
                  <SequenceRuleOptionsForm form={configForm} ruleType={editingRule.ruleType} disabled={props.disabled} collection={props.collection} />
                </Form>
              )}
            </Drawer>
          </>
        )}
      </Form.List>
    </Form.Item>
  );
}
