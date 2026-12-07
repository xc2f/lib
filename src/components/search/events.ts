export const OPEN_SEARCH_EVENT = 'lib:open-search'

export function openGlobalSearch(query = '') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<{ query?: string }>(OPEN_SEARCH_EVENT, {
      detail: { query },
    }),
  )
}
