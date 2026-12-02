<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as monaco from 'monaco-editor'
/** monaco@0.58 exports 映射：monaco-editor/X → esm/vs/X */
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import tsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker'

/** Vite 原生 worker，避免 vite-plugin-monaco-editor 依赖 esbuild */
;(globalThis as typeof globalThis & { MonacoEnvironment?: monaco.Environment }).MonacoEnvironment = {
  getWorker(_workerId: string, label: string) {
    if (label === 'typescript' || label === 'javascript') {
      return new tsWorker()
    }
    return new editorWorker()
  },
}

const props = withDefaults(
  defineProps<{
    /** 编辑器内容 */
    modelValue?: string
    /** 语言，默认 javascript */
    language?: string
    /** 高度，默认 240px */
    height?: string
    /** 只读 */
    readonly?: boolean
  }>(),
  {
    modelValue: '',
    language: 'javascript',
    height: '240px',
    readonly: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const containerRef = ref<HTMLDivElement | null>(null)
let editor: monaco.editor.IStandaloneCodeEditor | null = null
let updatingFromProp = false

/**
 * 创建 Monaco 实例
 */
function createEditor() {
  if (!containerRef.value || editor) return

  editor = monaco.editor.create(containerRef.value, {
    value: props.modelValue || '',
    language: props.language,
    theme: 'vs',
    readOnly: props.readonly,
    automaticLayout: true,
    minimap: { enabled: false },
    lineNumbers: 'on',
    scrollBeyondLastLine: false,
    fontSize: 13,
    tabSize: 2,
    wordWrap: 'on',
    padding: { top: 8, bottom: 8 },
    overviewRulerLanes: 0,
    renderLineHighlight: 'line',
    contextmenu: true,
  })

  editor.onDidChangeModelContent(() => {
    if (!editor || updatingFromProp) return
    emit('update:modelValue', editor.getValue())
  })
}

watch(
  () => props.modelValue,
  (value) => {
    if (!editor) return
    const next = value || ''
    if (editor.getValue() === next) return
    updatingFromProp = true
    editor.setValue(next)
    updatingFromProp = false
  },
)

watch(
  () => props.language,
  (language) => {
    if (!editor) return
    const model = editor.getModel()
    if (model) monaco.editor.setModelLanguage(model, language)
  },
)

watch(
  () => props.readonly,
  (readonly) => {
    editor?.updateOptions({ readOnly: readonly })
  },
)

/**
 * 在光标处插入文本（供字段芯片点击插入 item.xxx）
 * @param text - 要插入的文本
 */
function insertText(text: string) {
  if (!editor || props.readonly) return
  const selection = editor.getSelection()
  if (!selection) {
    const model = editor.getModel()
    if (!model) return
    const end = model.getFullModelRange().getEndPosition()
    editor.executeEdits('insert-text', [
      { range: new monaco.Range(end.lineNumber, end.column, end.lineNumber, end.column), text },
    ])
  } else {
    editor.executeEdits('insert-text', [{ range: selection, text }])
  }
  editor.focus()
  emit('update:modelValue', editor.getValue())
}

onMounted(() => {
  createEditor()
})

onBeforeUnmount(() => {
  editor?.dispose()
  editor = null
})

defineExpose({ insertText })
</script>

<template>
  <div
    ref="containerRef"
    class="code-editor"
    :style="{ height }"
  />
</template>

<style scoped>
.code-editor {
  width: 100%;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
  overflow: hidden;
  background: #fff;
}

.code-editor:hover {
  border-color: var(--el-border-color-hover, #c0c4cc);
}
</style>
