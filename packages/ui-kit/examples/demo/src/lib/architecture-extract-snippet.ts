import type { FeedbackComment } from '../schemas/architecture.schema.ts'

export interface ExtractedSnippet {
    readonly code: string
    readonly startLine: number
}

/**
 * Slices a clean focused excerpt from a real `?raw` source file while keeping
 * accurate 1-based line numbers from the original file.
 */
export function extractSnippet(
    source: string,
    options: {
        readonly start?: string
        readonly end?: string
        readonly maxLines?: number
    } = {}
): ExtractedSnippet {
    const lines = source.replace(/\r\n/g, '\n').split('\n')
    let startIdx = 0

    if (options.start) {
        const found = lines.findIndex((line) => line.includes(options.start!))
        if (found >= 0) startIdx = found
    }

    let endIdx = lines.length - 1
    if (options.end) {
        const foundEnd = lines.findIndex(
            (line, idx) => idx >= startIdx && line.includes(options.end!)
        )
        if (foundEnd >= 0) endIdx = foundEnd
    }

    if (options.maxLines !== undefined) {
        endIdx = Math.min(endIdx, startIdx + options.maxLines - 1)
    }

    // Trim trailing empty lines for crisp presentation
    while (endIdx > startIdx && lines[endIdx]?.trim() === '') {
        endIdx -= 1
    }

    return {
        code: lines.slice(startIdx, endIdx + 1).join('\n'),
        startLine: startIdx + 1,
    }
}

const SLASH_FEEDBACK_RE = /\/\/\s*FEEDBACK:\s*(.*)$/
const JSX_FEEDBACK_RE = /\{\/\*\s*FEEDBACK:\s*(.*?)\s*\*\/\}/

/**
 * Extracts all `// FEEDBACK:` and `{/* FEEDBACK: ... *\/}` comments from a
 * code snippet, preserving original line numbers.
 */
export function extractFeedbackComments(
    code: string,
    snippetId: string,
    filename: string,
    startLine: number
): readonly FeedbackComment[] {
    const comments: FeedbackComment[] = []
    const lines = code.replace(/\r\n/g, '\n').split('\n')

    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i] ?? ''
        const slashMatch = line.match(SLASH_FEEDBACK_RE)
        if (slashMatch) {
            const text = (slashMatch[1] ?? '').trim()
            comments.push({
                snippet_id: snippetId,
                filename,
                line: startLine + i,
                text: text.length > 0 ? text : '(empty feedback comment)',
            })
            continue
        }

        const jsxMatch = line.match(JSX_FEEDBACK_RE)
        if (jsxMatch) {
            const text = (jsxMatch[1] ?? '').trim()
            comments.push({
                snippet_id: snippetId,
                filename,
                line: startLine + i,
                text: text.length > 0 ? text : '(empty feedback comment)',
            })
        }
    }

    return comments
}
