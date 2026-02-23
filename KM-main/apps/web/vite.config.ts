import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],

  // 解决 @web3modal/ethers5 模块解析问题
  resolve: {
    alias: {
      ethers5: "ethers",
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  server: {
    // **1. 允许外部网络访问**
    // 必须设置 host 为 true 或 '0.0.0.0'
    host: true,

    // **2. 解决 Ngrok 问题的关键：允许该主机名**
    allowedHosts: [
      "69c0f902873b.ngrok-free.app", // 旧的 Ngrok 域名
      "sandlike-mila-uncreditably.ngrok-free.dev", // 新的 Ngrok 域名
      // 如果还有其他需要允许的 IP 或域名，也请在此添加
    ],
    // 🎯 添加代理配置
    proxy: {
      // 当请求以 /api 开头时
      "/api": {
        // 目标服务器是您的后端 API
        target: "http://localhost:8080",
        // 必须设置，允许代理 host 成为目标 host
        changeOrigin: true,
        // 🎯 启用 WebSocket 代理
        ws: true,
        // (可选) 重写路径：将 /api/v1/sports/... 转发为 /v1/sports/...
        // rewrite: (path) => path.replace(/^\/api/, ''),
      },
      "/nba": {
        // 目标服务器是您的后端 API
        target: "http://localhost:5005",
        // 必须设置，允许代理 host 成为目标 host
        changeOrigin: true,
        // (可选) 重写路径：将 /api/v1/sports/... 转发为 /v1/sports/...
        // rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});
