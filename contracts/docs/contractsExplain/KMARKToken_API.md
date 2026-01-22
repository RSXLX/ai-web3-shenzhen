# KMARKToken 合约 API 文档

> **合约类型**: BEP-20 代币合约  
> **Solidity 版本**: ^0.8.20  
> **继承**: ERC20, Ownable

## 概述

KMARKToken 是 KMarket 平台的原生代币，初始供应量为 **10亿枚**，最大供应量为 **100亿枚**。支持铸造、销毁、批量转账功能，并具有紧急暂停机制。

---

## 常量配置

| 常量 | 值 | 说明 |
|------|------|------|
| `DECIMALS` | 18 | 代币精度 |
| `INITIAL_SUPPLY` | 1,000,000,000 | 初始供应量 |
| `MAX_SUPPLY` | 10,000,000,000 | 最大供应量 |
| `MAX_BATCH_SIZE` | 50 | 批量操作最大数量 |

---

## 构造函数

### `constructor()`

初始化代币合约，铸造初始供应量并发送给部署者。

```solidity
constructor() ERC20("KMarket Token", "KMARK") Ownable(msg.sender)
```

**行为**:
- 设置代币名称为 "KMarket Token"
- 设置代币符号为 "KMARK"
- 将初始供应量（10亿枚）铸造给合约部署者

---

## 管理员函数

### `mint(address to, uint256 amount)`

铸造新代币。

| 参数 | 类型 | 说明 |
|------|------|------|
| `to` | address | 接收地址 |
| `amount` | uint256 | 铸造数量（wei） |

**权限**: `onlyOwner`

**验证条件**:
- `to` 不能为零地址
- `amount` 必须大于 0
- 铸造后总供应量不能超过 `MAX_SUPPLY`

**示例**:
```solidity
// 铸造 1000 个 KMARK 给指定地址
kmarkToken.mint(0x123..., 1000 * 10**18);
```

---

### `burn(uint256 amount)`

销毁调用者持有的代币。

| 参数 | 类型 | 说明 |
|------|------|------|
| `amount` | uint256 | 销毁数量（wei） |

**权限**: `onlyOwner`

**验证条件**:
- `amount` 必须大于 0
- 调用者余额必须充足

---

### `setPaused(bool _paused)`

暂停或恢复代币转账功能。

| 参数 | 类型 | 说明 |
|------|------|------|
| `_paused` | bool | true=暂停, false=恢复 |

**权限**: `onlyOwner`

**事件**: `PausedStatusChanged(bool paused)`

**用途**: 紧急情况下暂停所有代币转账

---

## 转账函数

### `transfer(address to, uint256 amount)`

标准 ERC20 转账函数，增加暂停检查。

| 参数 | 类型 | 说明 |
|------|------|------|
| `to` | address | 接收地址 |
| `amount` | uint256 | 转账金额（wei） |

**返回值**: `bool` - 是否成功

**修饰符**: `whenNotPaused`

---

### `transferFrom(address from, address to, uint256 amount)`

授权转账函数，增加暂停检查。

| 参数 | 类型 | 说明 |
|------|------|------|
| `from` | address | 发送地址 |
| `to` | address | 接收地址 |
| `amount` | uint256 | 转账金额（wei） |

**返回值**: `bool` - 是否成功

**修饰符**: `whenNotPaused`

---

## 批量操作函数

### `batchTransfer(address[] calldata recipients, uint256[] calldata amounts)`

批量转账，Gas 优化版本。

| 参数 | 类型 | 说明 |
|------|------|------|
| `recipients` | address[] | 接收地址数组 |
| `amounts` | uint256[] | 金额数组（与地址一一对应） |

**返回值**: `bool success` - 是否成功

**修饰符**: `whenNotPaused`

**验证条件**:
- 两个数组长度必须相等
- 数组不能为空
- 数组长度不能超过 50
- 所有金额必须大于 0
- 发送者余额必须充足

**事件**: `BatchTransfer(address indexed from, uint256 totalAmount, uint256 recipientCount)`

**Gas 优化说明**:
- 使用 `calldata` 减少 gas 消耗
- 批量操作相比单次操作可节省 30-40% gas

**示例**:
```solidity
address[] memory recipients = new address[](3);
recipients[0] = 0x111...;
recipients[1] = 0x222...;
recipients[2] = 0x333...;

uint256[] memory amounts = new uint256[](3);
amounts[0] = 100 * 10**18;
amounts[1] = 200 * 10**18;
amounts[2] = 300 * 10**18;

kmarkToken.batchTransfer(recipients, amounts);
```

---

## 查询函数

### `decimals()`

获取代币精度。

**返回值**: `uint8` - 18

---

### `version()`

获取合约版本号。

**返回值**: `string` - "1.0.0"

---

### `paused()`

获取暂停状态。

**返回值**: `bool` - 当前暂停状态

---

## 事件

### `BatchTransfer`

批量转账完成时触发。

```solidity
event BatchTransfer(
    address indexed from,
    uint256 totalAmount,
    uint256 recipientCount
);
```

### `PausedStatusChanged`

暂停状态改变时触发。

```solidity
event PausedStatusChanged(bool paused);
```

---

## 安全特性

1. **OpenZeppelin 标准库**: 使用经过审计的 ERC20 和 Ownable 实现
2. **铸造限制**: 最大供应量硬编码为 100 亿枚
3. **紧急暂停**: 可随时暂停所有转账
4. **批量操作限制**: 单次最多 50 个地址
5. **输入验证**: 全面的参数验证防止错误操作
