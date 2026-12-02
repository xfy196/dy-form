import { onMounted, ref, watch, type Ref } from 'vue'
import type { ComponentProps, SelectOption } from '@/schema/types'
import { fetchOptionsFromDatasetProps } from '@/schema/resolveDatasetOptions'

type DynamicOptionProps = Pick<
  ComponentProps,
  | 'optionsMode'
  | 'datasetId'
  | 'valueKey'
  | 'labelKey'
  | 'labelTemplate'
  | 'mapScript'
  | 'searchKey'
  | 'pageKey'
  | 'page'
  | 'pageSizeKey'
  | 'pageSize'
  | 'remote'
  | 'options'
>

export type DynamicOptionsInput = DynamicOptionProps & {
  /** 当前字段名，供 mapScript ctx.field */
  fieldName?: string
  /** 整表 model，供 mapScript ctx.formData */
  formData?: Record<string, unknown>
}

/**
 * 数据集模式下运行时解析 options（含字段映射 / 行映射脚本）
 * @param getProps - 返回当前控件 props
 * @param enabled - 是否启用
 */
export function useDynamicOptions(
  getProps: () => DynamicOptionsInput,
  enabled: Ref<boolean> | (() => boolean),
) {
  const options = ref<SelectOption[]>([])
  const loading = ref(false)
  let seq = 0

  /**
   * 重新解析选项
   * @param keyword - remote 搜索词
   */
  async function reload(keyword?: string) {
    const props = getProps()
    const isEnabled = typeof enabled === 'function' ? enabled() : enabled.value

    if (!isEnabled || props.optionsMode !== 'dataset') {
      options.value = props.options ? [...props.options] : []
      return
    }

    const ticket = ++seq
    loading.value = true
    try {
      const next = await fetchOptionsFromDatasetProps(props, keyword)
      if (ticket === seq) options.value = next
    } catch {
      if (ticket === seq) options.value = []
    } finally {
      if (ticket === seq) loading.value = false
    }
  }

  onMounted(() => {
    void reload()
  })

  watch(
    () => {
      const p = getProps()
      return [
        p.optionsMode,
        p.datasetId,
        p.valueKey,
        p.labelKey,
        p.labelTemplate,
        p.mapScript,
        p.pageKey,
        p.page,
        p.pageSizeKey,
        p.pageSize,
        p.searchKey,
        p.fieldName,
        p.mapScript ? p.formData : null,
        p.optionsMode === 'dataset' ? null : p.options,
      ]
    },
    () => {
      void reload()
    },
    { deep: true },
  )

  return { options, loading, reload }
}

/** @deprecated 使用 useDynamicOptions */
export const useDatasetOptions = useDynamicOptions
