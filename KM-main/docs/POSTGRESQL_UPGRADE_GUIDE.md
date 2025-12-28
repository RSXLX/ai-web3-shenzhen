# PostgreSQL 客户端升级指南 (16.2 → 17.5)

## 快速升级步骤

### 方法 1: 使用 Scoop (推荐 ⭐)

```powershell
# 1. 安装 Scoop (如果未安装)
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression

# 2. 卸载旧版本
scoop uninstall postgresql

# 3. 安装新版本
scoop install postgresql

# 4. 验证版本
psql --version
# 应显示: psql (PostgreSQL) 17.x
```

### 方法 2: 手动安装

#### 步骤 1: 卸载旧版本

```powershell
# 方式A: 使用控制面板
# 1. Win + R -> appwiz.cpl
# 2. 找到 "PostgreSQL 16"
# 3. 右键卸载

# 方式B: 使用 PowerShell
Get-WmiObject -Class Win32_Product | Where-Object{$_.Name -like "*PostgreSQL*"} | ForEach-Object { $_.Uninstall() }
```

#### 步骤 2: 下载并安装 PostgreSQL 17.5

1. **下载**: https://www.postgresql.org/download/windows/
2. **选择版本**: PostgreSQL 17.5
3. **运行安装程序**
4. **安装选项**:
   - ✅ PostgreSQL Server (可选,如果已有服务器)
   - ✅ **Command Line Tools** (必选)
   - ✅ pgAdmin 4 (可选)
   
5. **安装路径**: 默认即可 (例如 `C:\Program Files\PostgreSQL\17`)

#### 步骤 3: 配置环境变量

```powershell
# 添加到 PATH
$newPath = "C:\Program Files\PostgreSQL\17\bin"
[Environment]::SetEnvironmentVariable("Path", $env:Path + ";$newPath", [EnvironmentVariableTarget]::User)

# 重新加载 PATH
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
```

#### 步骤 4: 验证安装

```powershell
# 重新打开 PowerShell 窗口
psql --version

# 测试连接
psql postgresql://postgres:postgres@localhost:5432/kmarket -c "SELECT version();"
```

---

## 快速诊断

### 当前版本检查

```powershell
# 检查 psql 版本
psql --version

# 检查服务器版本
psql postgresql://postgres:postgres@localhost:5432/kmarket -c "SELECT version();"

# 查找 psql 位置
where.exe psql
```

### 版本不匹配的影响

⚠️ **重要**: psql 16.2 连接 PostgreSQL 17.5 服务器通常**不会有功能问题**，只是会显示警告。

**如果执行基本操作没有问题，可以暂时忽略警告**，专注于完成 TheRundown 集成。

---

## 可选: 仅升级客户端工具

如果不想完整安装，可以只下载客户端工具:

```powershell
# 使用 Chocolatey
choco install postgresql17-client

# 或使用 winget
winget install PostgreSQL.PostgreSQL.17
```

---

## 升级后验证清单

- [ ] `psql --version` 显示 17.x
- [ ] 能正常连接数据库
- [ ] 警告消息消失
- [ ] Migration 脚本可以正常执行

---

## ⚡ 建议

**如果当前功能正常**，建议:
1. 先完成 TheRundown API 集成和测试
2. 在系统稳定后再升级 psql 客户端
3. 版本差异警告不影响核心功能

**立即升级的好处**:
- 消除警告信息
- 使用最新特性
- 更好的兼容性
