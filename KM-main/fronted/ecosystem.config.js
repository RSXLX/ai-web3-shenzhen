/**
 * PM2 生态系统配置文件
 * 用于管理 KMarket 前端应用
 *
 * 使用方式:
 *   pm2 start ecosystem.config.js --env production
 *   pm2 start ecosystem.config.js --env development
 */

module.exports = {
  apps: [
    {
      // 应用基本信息
      name: 'kmarket-frontend',
      script: 'npm',
      args: 'start',

      // 实例配置
      instances: 'max',  // 使用所有 CPU 核心（生产环境）
      exec_mode: 'cluster',  // 集群模式

      // 自动重启配置
      autorestart: true,
      watch: false,  // 生产环境不监听文件变化
      max_memory_restart: '1G',  // 内存超过 1GB 自动重启

      // 环境变量 - 生产环境
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
        NEXT_PUBLIC_API_BASE_URL: 'http://a.kmarket.xyz/api/v1',
      },

      // 环境变量 - 开发环境
      env_development: {
        NODE_ENV: 'development',
        PORT: 3000,
        NEXT_PUBLIC_API_BASE_URL: 'http://localhost:8080/api/v1',
        instances: 1,  // 开发环境只用单实例
        exec_mode: 'fork',
      },

      // 日志配置
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_file: './logs/pm2-combined.log',
      time: true,  // 日志添加时间戳
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',

      // 合并日志
      merge_logs: true,

      // 日志轮转
      max_restarts: 10,  // 最大重启次数
      min_uptime: '10s',  // 最小运行时间

      // 进程间通信
      listen_timeout: 10000,
      kill_timeout: 5000,

      // 优雅关闭
      wait_ready: true,

      // 其他配置
      cwd: './',  // 当前工作目录
      ignore_watch: [
        'node_modules',
        '.next',
        'logs',
        '.git'
      ],
    },

    // Event Listener（如果需要）
    {
      name: 'kmarket-event-listener',
      script: 'npm',
      args: 'run event-listener',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',

      env_production: {
        NODE_ENV: 'production',
        EVENT_LISTENER_ENABLED: true,
      },

      env_development: {
        NODE_ENV: 'development',
        EVENT_LISTENER_ENABLED: false,
      },

      error_file: './logs/event-listener-error.log',
      out_file: './logs/event-listener-out.log',
      time: true,
    }
  ],

  /**
   * 部署配置（可选）
   * 用于 pm2 deploy 命令
   */
  deploy: {
    production: {
      user: 'deploy',
      host: 'your-server.com',
      ref: 'origin/main',
      repo: 'git@github.com:username/kmarket.git',
      path: '/var/www/kmarket-frontend',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env production',
      'pre-setup': '',
    },

    staging: {
      user: 'deploy',
      host: 'staging-server.com',
      ref: 'origin/develop',
      repo: 'git@github.com:username/kmarket.git',
      path: '/var/www/kmarket-frontend-staging',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env production',
    }
  }
};
