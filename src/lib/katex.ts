import 'katex/dist/katex.min.css'

import katex from 'katex'

export function renderMathBlock(latex: string): string {
  try {
    return katex.renderToString(latex.trim(), {
      displayMode: true,
      throwOnError: false,
      strict: false,
      trust: false,
    })
  } catch {
    return `<pre class="text-sm font-mono">${latex}</pre>`
  }
}
