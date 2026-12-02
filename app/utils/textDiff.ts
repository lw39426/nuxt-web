import { diffArrays, diffChars } from 'diff'

export const MAX_TEXT_LENGTH = 100_000
export const MAX_TEXT_LINES = 2_000

interface TextDiffSegment {
  text: string
  changed: boolean
}

export interface TextDiffRow {
  kind: 'added' | 'removed' | 'unchanged'
  oldLine?: number
  newLine?: number
  text: string
  segments?: TextDiffSegment[]
}

function splitLines(text: string) {
  return text === '' ? [] : text.split(/\r\n|\r|\n/)
}

export function compareText(original: string, revised: string) {
  if (original.length > MAX_TEXT_LENGTH || revised.length > MAX_TEXT_LENGTH) {
    throw new Error('单篇文本最多支持 10 万字符，请分段对比。')
  }
  const oldLines = splitLines(original)
  const newLines = splitLines(revised)
  if (oldLines.length > MAX_TEXT_LINES || newLines.length > MAX_TEXT_LINES) {
    throw new Error('单篇文本最多支持 2,000 行，请分段对比。')
  }

  const changes = diffArrays(oldLines, newLines, { timeout: 250 })
  if (!changes) throw new Error('这两篇文本的差异较大，请分段对比。')

  const rows: TextDiffRow[] = []
  const inlineDeadline = performance.now() + 100
  let oldLine = 1
  let newLine = 1
  let added = 0
  let removed = 0

  for (let i = 0; i < changes.length; i++) {
    const change = changes[i]!
    const next = changes[i + 1]
    // 等长增删块可以逐行对应，其余块保留 Git 风格的整行增删。
    if (change.removed && next?.added && change.value.length === next.value.length) {
      const removedRows: TextDiffRow[] = []
      const addedRows: TextDiffRow[] = []
      for (const [index, before] of change.value.entries()) {
        const after = next.value[index]!
        const remaining = inlineDeadline - performance.now()
        const parts =
          remaining > 0 && before.length + after.length <= 4_000
            ? diffChars(before, after, { timeout: Math.min(remaining, 20) })
            : undefined
        removedRows.push({
          kind: 'removed',
          oldLine: oldLine++,
          text: before,
          segments: parts
            ?.filter((part) => !part.added)
            .map((part) => ({ text: part.value, changed: part.removed }))
        })
        addedRows.push({
          kind: 'added',
          newLine: newLine++,
          text: after,
          segments: parts
            ?.filter((part) => !part.removed)
            .map((part) => ({ text: part.value, changed: part.added }))
        })
      }
      removed += removedRows.length
      added += addedRows.length
      rows.push(...removedRows, ...addedRows)
      i++
    } else if (change.removed) {
      removed += change.value.length
      for (const text of change.value) rows.push({ kind: 'removed', oldLine: oldLine++, text })
    } else if (change.added) {
      added += change.value.length
      for (const text of change.value) rows.push({ kind: 'added', newLine: newLine++, text })
    } else {
      for (const text of change.value) {
        rows.push({ kind: 'unchanged', oldLine: oldLine++, newLine: newLine++, text })
      }
    }
  }

  return { rows, added, removed }
}
