import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { filterEntryGlossaryTerms } from '../src/lib/glossaryHighlight.ts'
import type { ContentBlock, LibGlossary } from '../src/types/cms.ts'

const makeGlossaryTerm = (overrides: Partial<LibGlossary>): LibGlossary => ({
  id: '1',
  enTerm: 'uniform',
  zhTerm: '统一变量',
  domain: 'cs',
  shortDefinition: '着色器中跨调用共享的只读变量',
  keepOriginal: false,
  createdAt: '2026-06-15T00:00:00.000Z',
  updatedAt: '2026-06-15T00:00:00.000Z',
  ...overrides,
})

describe('filterEntryGlossaryTerms', () => {
  it('suppresses ambiguous single-word terms in translated entries when the Chinese term never appears', () => {
    const terms: LibGlossary[] = [
      makeGlossaryTerm({ id: '1', enTerm: 'uniform', zhTerm: '统一变量' }),
      makeGlossaryTerm({
        id: '2',
        enTerm: 'MCP',
        zhTerm: '模型上下文协议',
        keepOriginal: true,
      }),
      makeGlossaryTerm({
        id: '3',
        enTerm: 'Model Context Protocol',
        zhTerm: '模型上下文协议',
        keepOriginal: false,
      }),
    ]

    const blocks: ContentBlock[] = [
      {
        id: 'b1',
        blockType: 'biParagraph',
        en: 'MCP (Model Context Protocol) connects AI tools to documentation.',
        zh: 'MCP（Model Context Protocol）将 AI 工具连接到文档。',
      },
      {
        id: 'b2',
        blockType: 'biParagraph',
        en: 'Support is less uniform than the color variant.',
        zh: '支持情况不如颜色变体那样一致。',
      },
    ]

    const matched = filterEntryGlossaryTerms(terms, blocks)
    const matchedEn = matched.map((t) => t.enTerm)

    assert.equal(matchedEn.includes('uniform'), false)
    assert.equal(matchedEn.includes('MCP'), true)
    assert.equal(matchedEn.includes('Model Context Protocol'), true)
  })

  it('keeps single-word terms when the Chinese translation actually uses the technical term', () => {
    const terms: LibGlossary[] = [
      makeGlossaryTerm({ id: '1', enTerm: 'uniform', zhTerm: '统一变量', domain: 'graphics' }),
    ]

    const blocks: ContentBlock[] = [
      {
        id: 'b1',
        blockType: 'biParagraph',
        en: 'Pass the projection matrix through a uniform buffer.',
        zh: '通过统一变量缓冲区传递投影矩阵。',
      },
    ]

    const matched = filterEntryGlossaryTerms(terms, blocks)
    assert.deepEqual(
      matched.map((t) => t.enTerm),
      ['uniform'],
    )
  })

  it('keeps single-word terms for untranslated English-only entries', () => {
    const terms: LibGlossary[] = [
      makeGlossaryTerm({ id: '1', enTerm: 'uniform', zhTerm: '统一变量', domain: 'graphics' }),
    ]

    const blocks: ContentBlock[] = [
      {
        id: 'b1',
        blockType: 'biParagraph',
        en: 'Pass the projection matrix through a uniform buffer.',
        zh: '',
      },
    ]

    const matched = filterEntryGlossaryTerms(terms, blocks)
    assert.deepEqual(
      matched.map((t) => t.enTerm),
      ['uniform'],
    )
  })
})
