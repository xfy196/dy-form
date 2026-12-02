import type { SelectOption } from './types'

/** 行映射脚本上下文 */
export interface MapScriptContext {
  formData: Record<string, unknown>
  field: { name: string }
  keyword: string
}

/**
 * 将单行脚本返回值规范为 SelectOption；非法返回 null
 * @param raw - 脚本返回值
 */
export function normalizeMappedOption(raw: unknown): SelectOption | null {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const row = raw as Record<string, unknown>
  if (!('label' in row) || !('value' in row)) return null
  const value = row.value
  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    typeof value !== 'boolean'
  ) {
    return null
  }
  return {
    label: String(row.label ?? ''),
    value,
  }
}

/**
 * 对数据集单行执行映射脚本（应用侧 IIFE）
 * 函数体可用 item / ctx，须 return { label, value }；return null 跳过该行
 * @param code - 脚本函数体
 * @param item - 当前行数据
 * @param ctx - 表单上下文
 */
export function runMapScript(
  code: string,
  item: unknown,
  ctx: MapScriptContext,
): SelectOption | null {
  const source = String(code ?? '').trim()
  if (!source) return null
  try {
    // eslint-disable-next-line no-new-func -- 配置侧映射脚本，约定由应用侧执行
    const runner = new Function(
      'item',
      'ctx',
      `"use strict"; return (function (item, ctx) { ${source}\n })(item, ctx);`,
    ) as (item: unknown, ctx: MapScriptContext) => unknown
    return normalizeMappedOption(runner(item, ctx))
  } catch (err) {
    console.warn('[runMapScript] 单行执行失败', err)
    return null
  }
}

/**
 * 批量将数据集行映射为 options
 * @param list - 原始行数组
 * @param code - 映射脚本
 * @param ctx - 上下文
 */
export function mapListWithScript(
  list: unknown[],
  code: string,
  ctx: MapScriptContext,
): SelectOption[] {
  if (!Array.isArray(list)) return []
  const result: SelectOption[] = []
  for (const item of list) {
    const mapped = runMapScript(code, item, ctx)
    if (mapped) result.push(mapped)
  }
  if (list.length > 0 && result.length === 0) {
    const sample =
      list[0] != null && typeof list[0] === 'object' && !Array.isArray(list[0])
        ? Object.keys(list[0] as object).slice(0, 8).join(', ')
        : typeof list[0]
    console.warn(
      `[runMapScript] 拉到 ${list.length} 行但映射结果为空。请确认 return 的 value/label 字段存在。示例行字段: ${sample || '(无)'}`,
    )
  }
  return result
}
