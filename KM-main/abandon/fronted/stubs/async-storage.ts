const storage = {
  async getItem(key: string): Promise<string | null> {
    if (typeof window === 'undefined') return null
    try {
      return window.localStorage.getItem(key)
    } catch {
      return null
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(key, value)
    } catch {}
  },
  async removeItem(key: string): Promise<void> {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.removeItem(key)
    } catch {}
  },
}

export default storage