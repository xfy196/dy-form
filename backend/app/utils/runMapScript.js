'use strict';

/**
 * 将单行映射结果规范为 { label, value }；非法则返回 null
 * @param {unknown} raw
 * @returns {{ label: string, value: string|number|boolean } | null}
 */
function normalizeMappedOption(raw) {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!('label' in raw) || !('value' in raw)) return null;
  const value = raw.value;
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
    return null;
  }
  return {
    label: String(raw.label ?? ''),
    value,
  };
}

/**
 * 对数据集单行执行映射脚本（同步函数体，可用 item / ctx）
 * @param {string} code - 函数体，须 return { label, value }；return null 表示跳过
 * @param {unknown} item - 当前行
 * @param {{ formData?: Record<string, unknown>, field?: { name: string }, keyword?: string }} [ctx]
 * @returns {{ label: string, value: string|number|boolean } | null}
 */
function runMapScript(code, item, ctx = {}) {
  const source = String(code || '').trim();
  if (!source) return null;
  try {
    // eslint-disable-next-line no-new-func
    const runner = new Function(
      'item',
      'ctx',
      `"use strict"; return (function (item, ctx) { ${source}\n })(item, ctx);`
    );
    return normalizeMappedOption(runner(item, ctx || {}));
  } catch (err) {
    // 单行失败跳过，避免整表炸掉
    return null;
  }
}

/**
 * 批量映射列表
 * @param {unknown[]} list
 * @param {string} code
 * @param {object} [ctx]
 */
function mapListWithScript(list, code, ctx = {}) {
  if (!Array.isArray(list)) return [];
  const result = [];
  for (const item of list) {
    const mapped = runMapScript(code, item, ctx);
    if (mapped) result.push(mapped);
  }
  return result;
}

module.exports = {
  normalizeMappedOption,
  runMapScript,
  mapListWithScript,
};
