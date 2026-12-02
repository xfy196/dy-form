import type { FormItemRule } from 'element-plus'
import type { ComponentProps, FieldSchema, FormSchema, JsonSchemaType, SelectOption, WidgetType } from '@/schema/types'
import { createDefaultFieldSchema } from '@/schema/defaults'
import type { FieldPayload, FieldRecord, OptionsMode } from '@/api/fields'
import { getFieldOptions } from '@/api/fields'

export interface FieldDraft {
  name: string
  title: string
  component: WidgetType
  jsonType: JsonSchemaType
  required: boolean
  props: ComponentProps
  optionsMode: OptionsMode | null
  options: SelectOption[]
  datasetId: number | null
  valueKey: string
  labelKey: string
  labelTemplate: string
  /** 数据集行映射脚本 */
  mapScript: string
  /** 数据集内映射方式 */
  mapMode: 'fields' | 'script'
  rules: FormItemRule[]
}

const OPTION_WIDGETS: WidgetType[] = [ 'Select', 'Radio', 'Checkbox' ]

export function isOptionWidget(component: WidgetType) {
  return OPTION_WIDGETS.includes(component)
}

export function createDraftFromWidget(widget: WidgetType): FieldDraft {
  const schema = createDefaultFieldSchema(widget)
  const options = schema.componentProps?.options || []
  const { options: _omit, ...restProps } = schema.componentProps || {}
  return {
    name: `${widget.toLowerCase()}_${Date.now().toString().slice(-4)}`,
    title: schema.title || '',
    component: widget,
    jsonType: schema.type,
    required: false,
    props: { ...restProps },
    optionsMode: isOptionWidget(widget) ? 'static' : null,
    options: [ ...options ],
    datasetId: null,
    valueKey: '',
    labelKey: '',
    labelTemplate: '',
    mapScript: '',
    mapMode: 'fields',
    rules: [],
  }
}

/**
 * 数据集模式下补齐分页默认值（仅填充 undefined，空字符串表示明确不传）
 * @param props - 控件 props
 */
export function ensureDatasetPaginationProps(props: ComponentProps): ComponentProps {
  const next = { ...props }
  if (next.pageKey === undefined) next.pageKey = 'page'
  if (next.page === undefined) next.page = 1
  if (next.pageSizeKey === undefined) next.pageSizeKey = 'pageSize'
  if (next.pageSize === undefined) next.pageSize = 50
  return next
}

export function draftFromRecord(row: FieldRecord): FieldDraft {
  const baseProps = { ...(row.props || {}) }
  const mapScript = row.mapScript || ''
  return {
    name: row.name,
    title: row.title || '',
    component: row.component,
    jsonType: row.jsonType,
    required: row.required,
    props:
      row.optionsMode === 'dataset'
        ? ensureDatasetPaginationProps(baseProps)
        : baseProps,
    optionsMode: row.optionsMode,
    options: row.options ? [ ...row.options ] : [],
    datasetId: row.datasetId,
    valueKey: row.valueKey || '',
    labelKey: row.labelKey || '',
    labelTemplate: row.labelTemplate || '',
    mapScript,
    mapMode: mapScript.trim() ? 'script' : 'fields',
    rules: row.rules ? [ ...row.rules ] : [],
  }
}

export function draftToPayload(draft: FieldDraft): FieldPayload {
  const optionWidget = isOptionWidget(draft.component)
  const rules = [ ...draft.rules ]
  if (draft.required && !rules.some(r => r.required)) {
    rules.unshift({
      required: true,
      message: `${draft.title || draft.name}不能为空`,
    })
  }

  // fieldId 仅运行时注入，不入库
  const { fieldId: _fieldId, ...rawProps } = draft.props || {}
  const persistProps =
    optionWidget && draft.optionsMode === 'dataset'
      ? ensureDatasetPaginationProps(rawProps)
      : rawProps

  const useScriptMap =
    optionWidget &&
    draft.optionsMode === 'dataset' &&
    draft.mapMode === 'script'

  return {
    name: draft.name.trim(),
    title: draft.title,
    component: draft.component,
    jsonType: draft.jsonType,
    required: draft.required,
    props: persistProps,
    optionsMode: optionWidget ? draft.optionsMode : null,
    options:
      optionWidget && draft.optionsMode === 'static'
        ? draft.options.filter((o) => String(o.label).trim() || String(o.value).trim())
        : null,
    datasetId: optionWidget && draft.optionsMode === 'dataset' ? draft.datasetId : null,
    valueKey:
      optionWidget && draft.optionsMode === 'dataset' && !useScriptMap
        ? draft.valueKey
        : null,
    labelKey:
      optionWidget &&
      draft.optionsMode === 'dataset' &&
      !useScriptMap &&
      !draft.labelTemplate
        ? draft.labelKey || null
        : null,
    labelTemplate:
      optionWidget &&
      draft.optionsMode === 'dataset' &&
      !useScriptMap &&
      draft.labelTemplate
        ? draft.labelTemplate
        : null,
    mapScript: useScriptMap ? draft.mapScript : null,
    rules: rules.length ? rules : null,
  }
}

export function recordToFieldSchema(row: FieldRecord, resolvedOptions?: SelectOption[]): FieldSchema {
  const props: ComponentProps = { ...(row.props || {}) }
  if (isOptionWidget(row.component)) {
    if (row.optionsMode === 'dataset') {
      props.optionsMode = 'dataset'
      props.datasetId = row.datasetId
      const mapScript = row.mapScript || ''
      if (mapScript.trim()) {
        props.mapScript = mapScript
        props.valueKey = undefined
        props.labelKey = undefined
        props.labelTemplate = undefined
        props.options = undefined
      } else {
        props.mapScript = undefined
        props.valueKey = row.valueKey || undefined
        props.labelKey = row.labelKey || undefined
        props.labelTemplate = row.labelTemplate || undefined
        if (resolvedOptions) props.options = resolvedOptions
      }
    } else if (resolvedOptions) {
      props.options = resolvedOptions
    } else if (row.optionsMode === 'static' && row.options) {
      props.options = row.options
    }
  }
  // 远程搜索：字段映射可走 field options；脚本映射走 datasetId 本地解析
  if (
    row.component === 'Select' &&
    props.remote &&
    row.optionsMode === 'dataset' &&
    !(row.mapScript && String(row.mapScript).trim())
  ) {
    props.fieldId = row.id
    if (!props.searchKey) props.searchKey = 'keyword'
  }

  return {
    type: row.jsonType,
    title: row.title,
    component: row.component,
    componentProps: props,
    rules: row.rules || undefined,
    'hidden-value': row.component === 'Divider' || row.jsonType === 'void' ? true : undefined,
    default: row.jsonType === 'array' ? [] : row.jsonType === 'boolean' ? false : undefined,
  }
}

/**
 * 从字段 props 组装 options 请求的分页参数
 * @param props - 字段 props
 */
function buildOptionsPaginationQuery(props?: ComponentProps | null) {
  if (!props) return undefined
  const ensured = ensureDatasetPaginationProps({ ...props })
  const pageKey = ensured.pageKey != null ? String(ensured.pageKey).trim() : ''
  const pageSizeKey = ensured.pageSizeKey != null ? String(ensured.pageSizeKey).trim() : ''
  const query: {
    pageKey?: string
    page?: number
    pageSizeKey?: string
    pageSize?: number
  } = {}
  if (pageKey) {
    query.pageKey = pageKey
    query.page = ensured.page != null ? Number(ensured.page) : 1
  }
  if (pageSizeKey) {
    query.pageSizeKey = pageSizeKey
    query.pageSize = ensured.pageSize != null ? Number(ensured.pageSize) : 50
  }
  return Object.keys(query).length ? query : undefined
}

export async function buildPreviewSchema(rows: FieldRecord[]): Promise<FormSchema> {
  const fields = []
  for (const row of rows) {
    let options: SelectOption[] | undefined
    const isRemoteSelect = row.component === 'Select' && !!row.props?.remote
    const hasMapScript = !!(row.mapScript && String(row.mapScript).trim())
    // 远程 / 脚本映射：不预拉，由控件运行时解析（脚本需 formData）
    if (
      isOptionWidget(row.component) &&
      row.optionsMode === 'dataset' &&
      !isRemoteSelect &&
      !hasMapScript
    ) {
      options = await getFieldOptions(row.id, buildOptionsPaginationQuery(row.props))
    } else if (isOptionWidget(row.component) && row.optionsMode === 'static') {
      options = row.options || []
    }
    fields.push({
      name: row.name,
      ...recordToFieldSchema(row, options),
      required: row.required,
    })
  }
  return {
    type: 'object',
    title: '字段库预览',
    fields,
  }
}
