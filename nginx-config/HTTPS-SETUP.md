# 🔐 Certbot HTTPS 自动配置指南

## 📋 前置条件

### 1. 域名要求
- ✅ 拥有一个已注册的域名（如 `kmarket.com`）
- ✅ 域名 DNS 已解析到服务器公网 IP
- ✅ 服务器 80 和 443 端口可从公网访问

### 2. 检查 DNS 解析
```bash
# 检查域名是否正确解析
dig kmarket.example.com +short
# 或者
nslookup kmarket.example.com

# 应该返回你的服务器 IP 地址
```

### 3. 检查防火墙
```bash
# 检查防火墙状态
sudo ufw status

# 确保开放 80 和 443 端口
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw reload
```

## 🚀 Certbot 安装和配置

### 步骤 1: 安装 Certbot

```bash
# 更新系统
sudo apt update

# 安装 Certbot 和 Nginx 插件
sudo apt install certbot python3-certbot-nginx -y

# 验证安装
certbot --version
```

### 步骤 2: 修改 Nginx 配置文件

```bash
# 编辑配置文件
sudo nano /etc/nginx/sites-available/kmarket

# ⚠️ 重要：修改 server_name 为你的实际域名
# 找到这一行：
# server_name kmarket.example.com www.kmarket.example.com;
#
# 修改为（假设你的域名是 kmarket.com）：
# server_name kmarket.com www.kmarket.com;
```

### 步骤 3: 测试 Nginx 配置

```bash
# 测试配置文件语法
sudo nginx -t

# 如果显示 "syntax is ok" 和 "test is successful"，则继续
# 重启 Nginx
sudo systemctl reload nginx

# 检查 Nginx 状态
sudo systemctl status nginx
```

### 步骤 4: 运行 Certbot 自动配置

**方法 1: 自动模式（推荐）**

```bash
# 替换为你的实际域名
sudo certbot --nginx -d kmarket.com -d www.kmarket.com
```

**交互式问题**：
1. **邮箱**: 输入你的邮箱（用于证书过期提醒）
2. **服务条款**: 输入 `Y` 同意
3. **共享邮箱**: 输入 `N`（可选）
4. **HTTP→HTTPS 重定向**: 选择 `2`（推荐，自动重定向到 HTTPS）

**Certbot 会自动完成以下操作**：
- ✅ 验证域名所有权
- ✅ 获取 SSL 证书
- ✅ 修改 Nginx 配置文件
- ✅ 添加 HTTPS server 块
- ✅ 配置 HTTP→HTTPS 重定向
- ✅ 设置证书自动续期

### 步骤 5: 验证 HTTPS 配置

```bash
# 检查 Nginx 配置
sudo nginx -t

# 查看修改后的配置文件
sudo cat /etc/nginx/sites-available/kmarket | grep -A 10 "listen 443"

# 重启 Nginx（如果需要）
sudo systemctl reload nginx
```

## 🧪 测试 HTTPS

### 浏览器测试
1. 访问 `http://kmarket.com` - 应自动重定向到 `https://kmarket.com`
2. 访问 `https://kmarket.com` - 检查是否有绿色锁标志
3. 点击锁图标，查看证书详情

### 命令行测试
```bash
# 测试 HTTP 重定向
curl -I http://kmarket.com
# 应该看到 301 或 302 重定向

# 测试 HTTPS
curl -I https://kmarket.com
# 应该返回 200 OK

# 测试 SSL 证书
openssl s_client -connect kmarket.com:443 -servername kmarket.com
```

### SSL 评分测试
访问 [SSL Labs](https://www.ssllabs.com/ssltest/) 测试你的 HTTPS 配置评分（目标 A 或 A+）

## 🔄 证书自动续期

### 验证自动续期配置

```bash
# Certbot 会自动添加 systemd timer
sudo systemctl list-timers | grep certbot

# 测试续期（模拟测试，不会真实续期）
sudo certbot renew --dry-run

# 如果显示 "Congratulations, all simulated renewals succeeded"，则配置成功
```

### 手动续期（如果需要）

```bash
# 强制续期（证书过期前 30 天内有效）
sudo certbot renew

# 强制续期并重启 Nginx
sudo certbot renew --deploy-hook "systemctl reload nginx"
```

### 证书有效期检查

```bash
# 查看证书信息
sudo certbot certificates

# 输出示例：
# Certificate Name: kmarket.com
# Domains: kmarket.com www.kmarket.com
# Expiry Date: 2025-05-15 12:34:56+00:00 (VALID: 89 days)
```

## 🔍 Certbot 修改后的 Nginx 配置示例

Certbot 会在配置文件中添加类似以下内容：

```nginx
# HTTP server - 重定向到 HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name kmarket.com www.kmarket.com;

    # Certbot 添加的重定向
    if ($host = www.kmarket.com) {
        return 301 https://$host$request_uri;
    }
    if ($host = kmarket.com) {
        return 301 https://$host$request_uri;
    }
    return 404;
}

# HTTPS server - Certbot 自动添加
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name kmarket.com www.kmarket.com;

    # Certbot 添加的 SSL 证书配置
    ssl_certificate /etc/letsencrypt/live/kmarket.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/kmarket.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    # 你原有的 location 配置...
    location /api/ {
        # ...
    }

    location / {
        # ...
    }
}
```

## ⚠️ 常见问题排查

### 问题 1: 域名验证失败

**错误信息**:
```
Certbot failed to authenticate some domains (authenticator: nginx)
```

**解决方案**:
```bash
# 1. 检查域名 DNS 解析
dig kmarket.com +short

# 2. 检查防火墙
sudo ufw status
sudo ufw allow 80/tcp

# 3. 检查 Nginx 是否运行
sudo systemctl status nginx

# 4. 检查 80 端口是否被占用
sudo netstat -tulpn | grep :80

# 5. 重新尝试
sudo certbot --nginx -d kmarket.com -d www.kmarket.com
```

### 问题 2: 证书已存在

**错误信息**:
```
Certificate already exists
```

**解决方案**:
```bash
# 查看现有证书
sudo certbot certificates

# 选项 1: 续期证书
sudo certbot renew --force-renewal

# 选项 2: 删除旧证书重新申请
sudo certbot delete --cert-name kmarket.com
sudo certbot --nginx -d kmarket.com -d www.kmarket.com
```

### 问题 3: 多个域名/子域名

**添加多个域名**:
```bash
# 一次性配置多个域名
sudo certbot --nginx \
  -d kmarket.com \
  -d www.kmarket.com \
  -d api.kmarket.com \
  -d admin.kmarket.com

# 或者分别配置
sudo certbot --nginx -d api.kmarket.com
sudo certbot --nginx -d admin.kmarket.com
```

### 问题 4: 续期失败

**检查续期状态**:
```bash
# 查看续期日志
sudo cat /var/log/letsencrypt/letsencrypt.log

# 测试续期
sudo certbot renew --dry-run

# 强制续期
sudo certbot renew --force-renewal
```

## 🛡️ 安全加固（可选）

### 优化 SSL 配置

```bash
# 编辑 Certbot 的 SSL 配置文件
sudo nano /etc/letsencrypt/options-ssl-nginx.conf

# 添加以下配置（如果不存在）：
ssl_protocols TLSv1.2 TLSv1.3;
ssl_prefer_server_ciphers off;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
ssl_session_cache shared:SSL:50m;
ssl_session_timeout 1d;
ssl_stapling on;
ssl_stapling_verify on;

# 重启 Nginx
sudo systemctl reload nginx
```

### 添加 HSTS（HTTP Strict Transport Security）

```bash
# 编辑 Nginx 配置
sudo nano /etc/nginx/sites-available/kmarket

# 在 HTTPS server 块中添加：
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;

# 测试并重启
sudo nginx -t
sudo systemctl reload nginx
```

## 📊 监控和维护

### 设置证书过期提醒

```bash
# Certbot 会自动发送邮件提醒
# 确保邮件服务正常工作

# 安装邮件服务（如果未安装）
sudo apt install mailutils -y

# 测试邮件发送
echo "Test mail" | mail -s "Test Subject" your-email@example.com
```

### 定期检查证书状态

```bash
# 创建检查脚本
cat > ~/check-ssl.sh << 'EOF'
#!/bin/bash
echo "=== SSL Certificate Status ==="
sudo certbot certificates
echo ""
echo "=== Certificate Expiry ==="
echo | openssl s_client -servername kmarket.com -connect kmarket.com:443 2>/dev/null | openssl x509 -noout -dates
EOF

chmod +x ~/check-ssl.sh

# 每周运行一次
(crontab -l 2>/dev/null; echo "0 9 * * 1 ~/check-ssl.sh") | crontab -
```

## 📝 完整部署流程总结

```bash
# 1. 安装 Certbot
sudo apt update
sudo apt install certbot python3-certbot-nginx -y

# 2. 修改 Nginx 配置中的域名
sudo nano /etc/nginx/sites-available/kmarket
# 修改 server_name 为你的实际域名

# 3. 测试 Nginx 配置
sudo nginx -t
sudo systemctl reload nginx

# 4. 运行 Certbot（替换域名）
sudo certbot --nginx -d kmarket.com -d www.kmarket.com

# 5. 验证 HTTPS
curl -I https://kmarket.com

# 6. 测试自动续期
sudo certbot renew --dry-run

# 完成！🎉
```

## 🔗 相关链接

- [Certbot 官方文档](https://certbot.eff.org/)
- [Let's Encrypt 文档](https://letsencrypt.org/docs/)
- [SSL Labs 测试](https://www.ssllabs.com/ssltest/)
- [Mozilla SSL 配置生成器](https://ssl-config.mozilla.org/)

## 💡 最佳实践

1. ✅ **定期监控**: 每月检查证书状态
2. ✅ **测试续期**: 每季度运行 `--dry-run` 测试
3. ✅ **备份证书**: 定期备份 `/etc/letsencrypt/` 目录
4. ✅ **监控日志**: 关注 `/var/log/letsencrypt/` 日志
5. ✅ **安全评分**: 定期在 SSL Labs 测试评分
6. ✅ **更新系统**: 保持 Certbot 和 Nginx 最新版本
