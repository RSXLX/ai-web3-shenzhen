import { post } from './index'

interface LoginResponse {
  token: string
}

export function login(email: string, password: string) {
  return post<LoginResponse>('/admin/auth/login', { email, password })
}
