/**
 * 通用搜索 Composable
 */
import { reactive } from 'vue'

export interface UseSearchOptions<T> {
  defaultValue: T
  onSearch?: (value: T) => void
  debounceMs?: number
}

export function useSearch<T extends Record<string, unknown>>(options: UseSearchOptions<T>) {
  const { defaultValue, onSearch, debounceMs = 300 } = options

  const searchForm = reactive({ ...defaultValue }) as T

  let debounceTimer: ReturnType<typeof setTimeout> | null = null

  function handleSearch() {
    if (debounceTimer) {
      clearTimeout(debounceTimer)
    }
    debounceTimer = setTimeout(() => {
      onSearch?.(searchForm)
    }, debounceMs)
  }

  function handleSearchImmediate() {
    if (debounceTimer) {
      clearTimeout(debounceTimer)
    }
    onSearch?.(searchForm)
  }

  function reset() {
    Object.assign(searchForm, defaultValue)
    handleSearchImmediate()
  }

  return {
    searchForm,
    handleSearch,
    handleSearchImmediate,
    reset,
  }
}
