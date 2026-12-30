import type { LibEntry, LibSeries } from '@/types/cms'

export function isMarkdownExportDisabled(
  entry: Pick<LibEntry, 'sourceMeta' | 'series'>,
  series?: Pick<LibSeries, 'disableMarkdownExport'> | null,
): boolean {
  if (entry.sourceMeta?.disableMarkdownExport) return true
  if (series?.disableMarkdownExport) return true
  if (
    entry.series &&
    typeof entry.series === 'object' &&
    entry.series.disableMarkdownExport
  ) {
    return true
  }
  return false
}
