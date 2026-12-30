import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { isMarkdownExportDisabled } from '../src/lib/markdownExport.ts'

describe('isMarkdownExportDisabled', () => {
  it('returns false by default when neither entry nor series restricts export', () => {
    assert.equal(isMarkdownExportDisabled({ sourceMeta: {}, series: null }), false)
    assert.equal(
      isMarkdownExportDisabled(
        { sourceMeta: { disableMarkdownExport: false }, series: null },
        { disableMarkdownExport: false },
      ),
      false,
    )
  })

  it('returns true when the entry itself disables markdown export', () => {
    assert.equal(
      isMarkdownExportDisabled({
        sourceMeta: { disableMarkdownExport: true },
        series: null,
      }),
      true,
    )
  })

  it('returns true when the passed series disables markdown export', () => {
    assert.equal(
      isMarkdownExportDisabled(
        { sourceMeta: { disableMarkdownExport: false }, series: null },
        { disableMarkdownExport: true },
      ),
      true,
    )
  })

  it('returns true when the populated entry.series object disables markdown export', () => {
    assert.equal(
      isMarkdownExportDisabled({
        sourceMeta: {},
        series: {
          id: 1,
          title: 'Protected Series',
          slug: 'protected-series',
          domain: 'cs',
          seriesType: 'tutorial',
          status: 'ongoing',
          disableMarkdownExport: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
      true,
    )
  })
})
