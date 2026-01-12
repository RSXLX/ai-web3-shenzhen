/**
 * 通用分页 Composable
 */
import { reactive, computed } from 'vue'

export interface PaginationState {
  page: number
  limit: number
  total: number
}

export interface UsePaginationOptions {
  defaultPage?: number
  defaultLimit?: number
}

export function usePagination(options: UsePaginationOptions = {}) {
  const { defaultPage = 1, defaultLimit = 20 } = options

  const pagination = reactive<PaginationState>({
    page: defaultPage,
    limit: defaultLimit,
    total: 0,
  })

  const totalPages = computed(() => 
    Math.ceil(pagination.total / pagination.limit) || 1
  )

  const hasNextPage = computed(() => pagination.page < totalPages.value)
  const hasPrevPage = computed(() => pagination.page > 1)

  function setPage(page: number) {
    pagination.page = Math.max(1, Math.min(page, totalPages.value))
  }

  function setLimit(limit: number) {
    pagination.limit = limit
    pagination.page = 1 // 重置到第一页
  }

  function setTotal(total: number) {
    pagination.total = total
  }

  function reset() {
    pagination.page = defaultPage
    pagination.total = 0
  }

  function nextPage() {
    if (hasNextPage.value) {
      pagination.page++
    }
  }

  function prevPage() {
    if (hasPrevPage.value) {
      pagination.page--
    }
  }

  return {
    pagination,
    totalPages,
    hasNextPage,
    hasPrevPage,
    setPage,
    setLimit,
    setTotal,
    reset,
    nextPage,
    prevPage,
  }
}
