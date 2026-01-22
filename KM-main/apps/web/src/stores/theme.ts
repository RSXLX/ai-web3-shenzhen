import { defineStore } from 'pinia';
import { ref } from 'vue';

export type Theme = 'light' | 'dark';

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<Theme>('dark');

  /**
   * 设置主题并持久化
   */
  const setTheme = (newTheme: Theme) => {
    theme.value = newTheme;
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('kmarket-theme', newTheme);
  };

  /**
   * 切换主题
   */
  const toggleTheme = () => {
    const newTheme = theme.value === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
  };

  /**
   * 初始化主题
   * 优先级: localStorage > 系统偏好 > 默认暗色
   */
  const initTheme = () => {
    const saved = localStorage.getItem('kmarket-theme') as Theme | null;
    
    if (saved && (saved === 'light' || saved === 'dark')) {
      setTheme(saved);
    } else if (window.matchMedia('(prefers-color-scheme: light)').matches) {
      setTheme('light');
    } else {
      setTheme('dark');
    }
  };

  /**
   * 是否为暗色主题
   */
  const isDark = () => theme.value === 'dark';

  return {
    theme,
    setTheme,
    toggleTheme,
    initTheme,
    isDark
  };
});
