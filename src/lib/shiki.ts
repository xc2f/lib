import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'

import langBash from 'shiki/langs/bash.mjs'
import langC from 'shiki/langs/c.mjs'
import langCpp from 'shiki/langs/cpp.mjs'
import langCss from 'shiki/langs/css.mjs'
import langDiff from 'shiki/langs/diff.mjs'
import langGlsl from 'shiki/langs/glsl.mjs'
import langGo from 'shiki/langs/go.mjs'
import langHtml from 'shiki/langs/html.mjs'
import langJavascript from 'shiki/langs/javascript.mjs'
import langJson from 'shiki/langs/json.mjs'
import langJsx from 'shiki/langs/jsx.mjs'
import langLatex from 'shiki/langs/latex.mjs'
import langMarkdown from 'shiki/langs/markdown.mjs'
import langPython from 'shiki/langs/python.mjs'
import langRust from 'shiki/langs/rust.mjs'
import langSql from 'shiki/langs/sql.mjs'
import langTsx from 'shiki/langs/tsx.mjs'
import langTypescript from 'shiki/langs/typescript.mjs'
import langWgsl from 'shiki/langs/wgsl.mjs'
import langYaml from 'shiki/langs/yaml.mjs'
import themeGithubDark from 'shiki/themes/github-dark.mjs'
import themeGithubLight from 'shiki/themes/github-light.mjs'

const SUPPORTED_LANGS = new Set([
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'python',
  'cpp',
  'c',
  'rust',
  'go',
  'glsl',
  'wgsl',
  'bash',
  'json',
  'yaml',
  'sql',
  'html',
  'css',
  'markdown',
  'latex',
  'diff',
  'plaintext',
])

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: 'typescript',
  js: 'javascript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  'c++': 'cpp',
  cc: 'cpp',
  cuda: 'cpp',
  tex: 'latex',
  md: 'markdown',
  text: 'plaintext',
  txt: 'plaintext',
  plain: 'plaintext',
}

let highlighterPromise: Promise<HighlighterCore> | null = null

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [themeGithubLight, themeGithubDark],
      langs: [
        langTypescript,
        langTsx,
        langJavascript,
        langJsx,
        langPython,
        langCpp,
        langC,
        langRust,
        langGo,
        langGlsl,
        langWgsl,
        langBash,
        langJson,
        langYaml,
        langSql,
        langHtml,
        langCss,
        langMarkdown,
        langLatex,
        langDiff,
      ],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    })
  }
  return highlighterPromise
}

export function normalizeLanguage(language?: string | null): string {
  if (!language) return 'plaintext'
  const lower = language.trim().toLowerCase()
  const mapped = LANGUAGE_ALIASES[lower] ?? lower
  return SUPPORTED_LANGS.has(mapped) ? mapped : 'plaintext'
}

export async function highlightCode(
  code: string,
  language?: string | null,
): Promise<string> {
  const lang = normalizeLanguage(language)
  const highlighter = await getHighlighter()

  try {
    return highlighter.codeToHtml(code, {
      lang,
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: 'light',
    })
  } catch {
    return highlighter.codeToHtml(code, {
      lang: 'plaintext',
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: 'light',
    })
  }
}
