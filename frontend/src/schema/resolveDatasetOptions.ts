import type { ComponentProps, FormSchema, SelectOption } from '@/schema/types'
import {
  fetchDatasetRows,
  resolveDatasetOptions,
  type DatasetOptionsQuery,
  type DatasetPreviewQuery,
} from '@/api/datasets'
import { mapListWithScript } from '@/schema/runMapScript'

/**
 * 从 componentProps 组装分页/搜索参数
 * @param props - 控件 props
 */
function buildPagingQuery(props: ComponentProps): DatasetPreviewQuery {
  const pageKey = props.pageKey != null ? String(props.pageKey).trim() : ''
  const pageSizeKey = props.pageSizeKey != null ? String(props.pageSizeKey).trim() : ''
  const query: DatasetPreviewQuery = {
    searchKey: (props.searchKey as string) || 'keyword',
  }
  if (pageKey) {
    query.pageKey = pageKey
    query.page = props.page != null ? Number(props.page) : 1
  }
  if (pageSizeKey) {
    query.pageSizeKey = pageSizeKey
    query.pageSize = props.pageSize != null ? Number(props.pageSize) : 50
  }
  return query
}

/**
 * 从 componentProps 组装数据集 options 查询参数（字段映射）
 * @param props - 控件 props
 */
export function buildDatasetOptionsQuery(
  props: ComponentProps,
): DatasetOptionsQuery | null {
  const datasetId = props.datasetId
  if (!datasetId) return null

  const mapScript =
    props.mapScript != null ? String(props.mapScript).trim() : ''
  // 脚本映射不走服务端 options 组装
  if (mapScript) return null

  const valueKey = props.valueKey != null ? String(props.valueKey).trim() : ''
  const labelKey = props.labelKey != null ? String(props.labelKey).trim() : ''
  const labelTemplate =
    props.labelTemplate != null ? String(props.labelTemplate).trim() : ''
  if (!valueKey || (!labelKey && !labelTemplate)) return null

  const query: DatasetOptionsQuery = {
    ...buildPagingQuery(props),
    valueKey,
  }
  if (labelTemplate) query.labelTemplate = labelTemplate
  else query.labelKey = labelKey
  return query
}

/**
 * 拉取单个字段的数据集 options
 * 脚本映射：拉原始行后在应用侧 IIFE 执行 mapScript
 * @param props - 控件 props（可含 formData / fieldName）
 * @param keyword - 搜索词
 */
export async function fetchOptionsFromDatasetProps(
  props: ComponentProps & {
    formData?: Record<string, unknown>
    fieldName?: string
  },
  keyword?: string,
): Promise<SelectOption[]> {
  if (props.optionsMode !== 'dataset') return props.options || []
  if (!props.datasetId) return []

  const mapScript =
    props.mapScript != null ? String(props.mapScript).trim() : ''
  const paging = buildPagingQuery(props)
  const withKeyword: DatasetPreviewQuery = {
    ...paging,
    ...(keyword != null && keyword !== '' ? { keyword } : {}),
  }

  if (mapScript) {
    const rows = await fetchDatasetRows(props.datasetId, withKeyword)
    return mapListWithScript(rows, mapScript, {
      formData: props.formData || {},
      field: { name: props.fieldName || '' },
      keyword: keyword != null ? String(keyword) : '',
    })
  }

  const query = buildDatasetOptionsQuery(props)
  if (!query) return []
  return resolveDatasetOptions(props.datasetId, {
    ...query,
    ...(keyword != null && keyword !== '' ? { keyword } : {}),
  })
}

/**
 * 为表单 schema 中关联数据集的字段刷新 options（预览前调用）
 * @param schema - 表单 schema
 */
export async function hydrateSchemaDatasetOptions(
  schema: FormSchema,
): Promise<FormSchema> {
  const fields = await Promise.all(
    (schema.fields || []).map(async (field) => {
      const props = field.componentProps || {}
      if (props.optionsMode !== 'dataset' || !props.datasetId) return field
      // 远程搜索由控件运行时拉取，这里不预拉全量
      if (props.remote && field.component === 'Select') return field
      try {
        const options = await fetchOptionsFromDatasetProps({
          ...props,
          fieldName: field.name,
        })
        return {
          ...field,
          componentProps: { ...props, options },
          ...(field.component !== 'Checkbox'
            ? { enum: options.map((o) => o.value as string | number | boolean) }
            : {}),
        }
      } catch {
        return field
      }
    }),
  )
  return { ...schema, fields }
}
