import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login as loginApi } from '@/api/auth'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem('admin_token'))
  const user = ref<{ email: string } | null>(null)

  const isAuthenticated = computed(() => !!token.value)

  async function login(email: string, password: string) {
    const res = await loginApi(email, password)
    if (res.data?.token) {
      token.value = res.data.token
      user.value = { email }
      localStorage.setItem('admin_token', res.data.token)
      return true
    }
    throw new Error(res.error?.message || '登录失败')
  }

  function logout() {
    token.value = null
    user.value = null
    localStorage.removeItem('admin_token')
  }

  return {
    token,
    user,
    isAuthenticated,
    login,
    logout,
  }
})
