# KMarket预测市场平台 - 交互流程设计方案

**文档版本**: v1.0
**创建日期**: 2025-11-05
**用途**: 详细定义用户与系统的所有交互流程

---

## 📋 目录

1. [流程概览](#1-流程概览)
2. [用户端流程](#2-用户端流程)
3. [管理端流程](#3-管理端流程)
4. [系统自动化流程](#4-系统自动化流程)
5. [异常处理流程](#5-异常处理流程)
6. [状态机设计](#6-状态机设计)

---

## 1. 流程概览

### 1.1 核心流程图

```
用户角色流程:
┌─────────┐
│ 访问网站 │
└────┬────┘
     │
     ▼
┌─────────────┐
│ 连接钱包     │ ──── MetaMask签名认证
└────┬────────┘
     │
     ▼
┌─────────────┐
│ 浏览市场     │ ──── 实时赔率显示
└────┬────────┘
     │
     ▼
┌─────────────┐      ┌──────────────┐
│ 选择投注     │ ───> │ 滑点保护检查  │
└────┬────────┘      └──────┬───────┘
     │                      │
     │                      ▼
     │               ┌──────────────┐
     │               │ 确认/拒绝     │
     │               └──────┬───────┘
     │                      │
     ▼                      ▼
┌─────────────┐      ┌──────────────┐
│ 提交交易     │ ───> │ MetaMask确认  │
└────┬────────┘      └──────┬───────┘
     │                      │
     │                      ▼
     │               ┌──────────────┐
     ├──────────────>│ 链上执行     │
     │               └──────┬───────┘
     │                      │
     ▼                      ▼
┌─────────────┐      ┌──────────────┐
│ 等待结算     │      │ 订单记录     │
└────┬────────┘      └──────────────┘
     │
     ▼
┌─────────────┐
│ 领取奖励     │
└─────────────┘

管理员角色流程:
┌─────────────┐
│ 管理员登录   │
└────┬────────┘
     │
     ├──> 创建市场 ──> 初始化数据
     │
     ├──> 监控赔率 ──> 后端自动更新（HTTP API）
     │
     └──> 结算市场 ──> 确定获胜选项
```

### 1.2 交互层次

```
┌────────────────────────────────────────┐
│  Layer 1: 用户界面层 (UI Layer)          │
│  - Web前端交互                          │
│  - 钱包插件交互                         │
│  - 实时更新显示                         │
└──────────────┬─────────────────────────┘
               │
┌──────────────▼─────────────────────────┐
│  Layer 2: 应用逻辑层 (Business Layer)    │
│  - 前端验证                             │
│  - 后端API调用                          │
│  - WebSocket通信                        │
└──────────────┬─────────────────────────┘
               │
┌──────────────▼─────────────────────────┐
│  Layer 3: 区块链层 (Blockchain Layer)   │
│  - 智能合约调用                         │
│  - 交易确认                             │
│  - 事件监听                             │
└────────────────────────────────────────┘
```

---

## 2. 用户端流程

### 2.1 用户注册/登录流程

#### 流程图
```
用户 ─────> 前端 ─────> MetaMask ─────> 后端 ─────> 数据库
 │           │           │              │           │
 └─点击连接──┘           │              │           │
             │           │              │           │
             └─请求签名──┘              │           │
                         │              │           │
                         └─签名消息────┘           │
                                        │           │
                                        └─保存/更新─┘
                                        │
                                        └─返回JWT Token
```

#### 详细步骤

**步骤1: 用户发起连接**
```
用户操作: 点击"连接钱包"按钮
前端行为:
  - 检测MetaMask是否安装
  - 如果未安装，显示安装引导
  - 如果已安装，触发连接请求
```

**步骤2: MetaMask签名认证**
```typescript
// 前端代码示例
import { useAccount, useSignMessage } from 'wagmi';

function WalletConnect() {
    const { address, isConnected } = useAccount();
    const { signMessageAsync } = useSignMessage();

    const handleConnect = async () => {
        // 1. 连接钱包
        const connector = await connect({ connector: metaMaskConnector });

        // 2. 请求签名（证明钱包所有权）
        const message = `Welcome to KMarket!\n\nSign this message to authenticate.\n\nNonce: ${Date.now()}`;
        const signature = await signMessageAsync({ message });

        // 3. 发送到后端验证
        const response = await fetch('/api/v1/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                address: address,
                message: message,
                signature: signature
            })
        });

        const { token } = await response.json();

        // 4. 保存JWT Token
        localStorage.setItem('authToken', token);
    };

    return (
        <button onClick={handleConnect}>
            {isConnected ? `已连接: ${address.slice(0, 6)}...` : '连接钱包'}
        </button>
    );
}
```

**步骤3: 后端验证签名**
```typescript
// 后端验证逻辑
import { ethers } from 'ethers';

async function verifySignature(address: string, message: string, signature: string) {
    // 1. 恢复签名者地址
    const recoveredAddress = ethers.utils.verifyMessage(message, signature);

    // 2. 验证地址匹配
    if (recoveredAddress.toLowerCase() !== address.toLowerCase()) {
        throw new Error('Signature verification failed');
    }

    // 3. 查询或创建用户
    let user = await User.findOne({ where: { walletAddress: address } });
    if (!user) {
        user = await User.create({
            walletAddress: address,
            createdAt: new Date()
        });
    }

    // 4. 更新最后登录时间
    await user.update({ lastLogin: new Date() });

    // 5. 生成JWT Token
    const token = jwt.sign(
        { userId: user.id, address: user.walletAddress },
        process.env.JWT_SECRET!,
        { expiresIn: '7d' }
    );

    return { token, user };
}
```

**时序图**
```
用户         前端          MetaMask       后端          数据库
 │            │              │            │             │
 ├─点击连接──>│              │            │             │
 │            ├─检测插件────>│            │             │
 │            │<─返回状态────┤            │             │
 │            ├─请求连接────>│            │             │
 │            │<─返回地址────┤            │             │
 │            ├─请求签名────>│            │             │
 │<─显示消息──┤              │            │             │
 ├─用户确认──>│              │            │             │
 │            │<─返回签名────┤            │             │
 │            ├─发送验证──────────────────>│             │
 │            │              │            ├─验证签名────┤
 │            │              │            ├─查询用户──────────────>│
 │            │              │            │<────────────────────────┤
 │            │              │            ├─生成Token──┤
 │            │<─返回Token──────────────┤             │
 │<─登录成功──┤              │            │             │
```

---

### 2.2 浏览市场流程 ⭐ **[已简化]**

#### 流程图
```
用户 ──> 前端 ──> 后端API (Rust) ──> Redis缓存 / PostgreSQL
 │        │         │                      │
 └─浏览──┘         │                      │
          │         │                      │
          └─请求市场列表+赔率──────────────┘
                    │                      │
                    ├─查询市场元数据 (PostgreSQL)
                    ├─查询赔率缓存 (Redis) ⭐
                    │   │
                    │   └─返回合并数据（市场+赔率）
                    │
                    └─WebSocket: 实时赔率推送 ⭐
```

**关键变更**:
- ❌ 不再查询链上Oracle赔率
- ✅ 赔率从Redis缓存读取（由后端定时更新）
- ✅ WebSocket实时推送赔率变化

#### 详细步骤

**步骤1: 获取市场列表**
```typescript
// 前端Hook
function useMarkets(filters?: MarketFilters) {
    const { data, isLoading } = useSWR(
        ['/api/v1/markets', filters],
        ([url, filters]) => fetch(url + '?' + new URLSearchParams(filters)).then(r => r.json()),
        {
            refreshInterval: 30000,  // 每30秒刷新
            revalidateOnFocus: true
        }
    );

    return { markets: data?.markets, isLoading };
}
```

**步骤2: 后端聚合数据** ⭐ **[Rust实现]**
```rust
// Rust后端API (src/routes/markets.rs)
pub async fn get_markets(
    Query(filters): Query<MarketFilters>,
    State(app_state): State<AppState>,
) -> Result<Json<MarketsResponse>, AppError> {
    // 1. 从数据库查询元数据
    let markets = sqlx::query_as::<_, Market>(
        "SELECT * FROM markets
         WHERE status = $1 AND end_time > NOW()
         ORDER BY start_time ASC
         LIMIT $2"
    )
    .bind(filters.status.unwrap_or("active"))
    .bind(filters.limit.unwrap_or(20))
    .fetch_all(&app_state.db)
    .await?;

    // 2. 批量获取赔率（从Redis缓存）⭐
    let mut conn = app_state.redis.get_async_connection().await?;

    let odds_data = futures::stream::iter(&markets)
        .then(|m| async {
            let cache_key = format!("odds:{}", m.market_id);

            // 从Redis读取赔率缓存
            let cached: Option<String> = conn.get(&cache_key).await.ok().flatten();

            if let Some(cached) = cached {
                serde_json::from_str::<OddsData>(&cached).ok()
            } else {
                // 缓存未命中，返回默认值（后端定时任务会更新）
                None
            }
        })
        .collect::<Vec<_>>()
        .await;

    // 3. 合并数据
    let response = markets.into_iter().zip(odds_data.into_iter())
        .map(|(market, odds)| MarketWithOdds {
            market,
            odds: odds.unwrap_or_default(),
        })
        .collect();

    Ok(Json(MarketsResponse { markets: response }))
}
```

**关键变更**:
- ✅ 使用Rust + SQLx查询数据库
- ✅ 赔率只从Redis读取（不查询链上）
- ✅ 异步并发获取，性能更优

**步骤3: 实时赔率更新（WebSocket）**
```typescript
// 前端WebSocket监听
useEffect(() => {
    const socket = io(process.env.NEXT_PUBLIC_WS_URL!);

    socket.on('connect', () => {
        console.log('WebSocket connected');
    });

    socket.on('ODDS_UPDATE', (data) => {
        // 更新本地状态
        setMarkets(prev => prev.map(m =>
            m.marketId === data.marketId
                ? { ...m, odds: { oddsA: data.oddsA, oddsB: data.oddsB } }
                : m
        ));

        // 显示动画提示赔率变化
        showOddsChangeAnimation(data.marketId, data.oddsA, data.oddsB);
    });

    return () => socket.disconnect();
}, []);
```

---

### 2.3 投注流程（核心流程）

#### 完整流程图
```
┌─────────────────────────────────────────────────────────────┐
│                     用户投注完整流程                          │
└─────────────────────────────────────────────────────────────┘

Step 1: 用户输入投注信息
┌──────────────┐
│ 用户操作:     │
│ - 选择选项    │
│ - 输入金额    │
│ - 设置滑点    │
└──────┬───────┘
       │
       ▼
Step 2: 前端预检查
┌──────────────┐       ┌──────────────┐
│ 验证余额      │       │ 验证市场状态  │
└──────┬───────┘       └──────┬───────┘
       │                      │
       └──────────┬───────────┘
                  │
                  ▼
Step 3: 获取最新赔率
┌──────────────────────┐
│ 调用后端API获取赔率   │
│ /api/v1/markets/:id/odds │
└──────┬───────────────┘
       │
       ▼
Step 4: 滑点保护检查
┌──────────────────────┐
│ 计算滑点:             │
│ slippage = |expected - actual| / expected │
│                       │
│ 如果 slippage > maxSlippage: │
│   └─> 显示警告对话框  │
│   └─> 用户选择:       │
│       - 接受新赔率    │
│       - 调整滑点范围  │
│       - 取消投注      │
└──────┬───────────────┘
       │
       ▼
Step 5: 用户确认
┌──────────────────────┐
│ 显示确认对话框:       │
│ - 投注金额: 100 KMARK│
│ - 当前赔率: 2.5x     │
│ - 预计赔付: 250 KMARK│
│ - 滑点保护: 5%       │
│                       │
│ [取消] [确认投注]    │
└──────┬───────────────┘
       │
       ▼
Step 6: 调用智能合约
┌──────────────────────┐
│ MetaMask弹窗:        │
│ - 显示交易详情        │
│ - Gas费估算          │
│ - 用户签名确认        │
└──────┬───────────────┘
       │
       ▼
Step 7: 链上执行
┌──────────────────────────────────┐
│ 智能合约 placeBet() 函数:         │
│                                   │
│ 1. 验证市场状态 ✓                │
│ 2. 验证投注金额 ✓                │
│ 3. 获取最新赔率                   │
│ 4. 计算滑点 ✓                    │
│ 5. 转账KMARK到合约 ✓             │
│ 6. 创建订单记录（锁定赔率）✓      │
│ 7. Emit BetPlaced事件 ✓          │
└──────┬───────────────────────────┘
       │
       ▼
Step 8: 交易确认
┌──────────────────────┐
│ 前端监听交易:         │
│ - 显示"交易处理中"    │
│ - 等待区块确认        │
│ - 显示交易哈希        │
└──────┬───────────────┘
       │
       ▼
Step 9: 后端同步
┌──────────────────────┐
│ 后端事件监听器:       │
│ - 监听BetPlaced事件  │
│ - 保存订单到数据库    │
│ - 发送WebSocket通知  │
└──────┬───────────────┘
       │
       ▼
Step 10: 用户反馈
┌──────────────────────┐
│ 前端显示:             │
│ ✓ 投注成功!          │
│ 订单ID: #12345       │
│ 锁定赔率: 2.5x       │
│ 预计赔付: 250 KMARK  │
│                       │
│ [查看订单详情]       │
└──────────────────────┘
```

#### 代码实现

**前端投注组件**
```typescript
// components/market/BettingForm.tsx
export function BettingForm({ marketId }: { marketId: string }) {
    const [amount, setAmount] = useState('');
    const [option, setOption] = useState<0 | 1>(0);
    const [maxSlippage, setMaxSlippage] = useState(5);  // 默认5%
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { data: market } = useMarket(marketId);
    const { data: odds } = useOdds(marketId);
    const { writeAsync: placeBet } = usePlaceBet();

    /**
     * 步骤1-4: 预检查和滑点验证
     */
    const handleSubmit = async () => {
        try {
            setIsSubmitting(true);

            // 1. 前端验证
            if (!amount || parseFloat(amount) <= 0) {
                toast.error('请输入有效的投注金额');
                return;
            }

            // 2. 余额检查
            const balance = await kmarkToken.balanceOf(address);
            if (balance.lt(ethers.utils.parseEther(amount))) {
                toast.error('KMARK余额不足');
                return;
            }

            // 3. 市场状态检查
            if (market.status !== 'active') {
                toast.error('市场未开放');
                return;
            }

            // 4. 获取最新赔率（防止前端缓存过期）
            const latestOdds = await fetchLatestOdds(marketId);
            const currentOdds = option === 0 ? latestOdds.oddsA : latestOdds.oddsB;

            // 5. 滑点检查
            const expectedOdds = option === 0 ? odds.oddsA : odds.oddsB;
            const slippage = Math.abs(expectedOdds - currentOdds) / expectedOdds * 100;

            if (slippage > maxSlippage) {
                // 显示滑点警告对话框
                const userChoice = await showSlippageWarning({
                    expectedOdds,
                    currentOdds,
                    slippage,
                    maxSlippage
                });

                if (userChoice === 'cancel') {
                    return;
                } else if (userChoice === 'adjust') {
                    // 用户选择调整滑点范围
                    return;
                }
                // userChoice === 'accept' → 继续执行
            }

            // 6. 显示确认对话框
            const confirmed = await showConfirmDialog({
                amount,
                odds: currentOdds,
                potentialPayout: parseFloat(amount) * currentOdds
            });

            if (!confirmed) return;

            // 7. 调用智能合约
            const tx = await placeBet({
                marketId: BigNumber.from(marketId),
                amount: ethers.utils.parseEther(amount),
                option,
                expectedOdds: Math.floor(currentOdds * 100),
                maxSlippage
            });

            // 8. 等待交易确认
            toast.info('交易提交中，请等待确认...');
            const receipt = await tx.wait();

            // 9. 成功反馈
            toast.success('投注成功！');

            // 10. 刷新用户订单
            mutate(`/api/v1/orders?user=${address}`);

        } catch (error: any) {
            console.error('Bet failed:', error);

            // 错误处理
            if (error.code === 'ACTION_REJECTED') {
                toast.error('交易已取消');
            } else if (error.message?.includes('Slippage too high')) {
                toast.error('赔率变化超过滑点保护范围，请重试');
            } else if (error.message?.includes('Market not active')) {
                toast.error('市场已关闭');
            } else {
                toast.error('投注失败，请重试');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>投注设置</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                {/* 选项选择 */}
                <div className="grid grid-cols-2 gap-4">
                    <Button
                        variant={option === 0 ? 'default' : 'outline'}
                        onClick={() => setOption(0)}
                    >
                        {market.optionA}
                        <br />
                        <span className="text-lg font-bold">
                            {odds.oddsA}x
                        </span>
                    </Button>
                    <Button
                        variant={option === 1 ? 'default' : 'outline'}
                        onClick={() => setOption(1)}
                    >
                        {market.optionB}
                        <br />
                        <span className="text-lg font-bold">
                            {odds.oddsB}x
                        </span>
                    </Button>
                </div>

                {/* 投注金额 */}
                <div>
                    <Label>投注金额 (KMARK)</Label>
                    <Input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="输入投注金额"
                    />
                </div>

                {/* 滑点保护 */}
                <div>
                    <Label>滑点保护: {maxSlippage}%</Label>
                    <Slider
                        value={[maxSlippage]}
                        onValueChange={([val]) => setMaxSlippage(val)}
                        min={1}
                        max={20}
                        step={1}
                        className="mt-2"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                        允许赔率波动范围: ±{maxSlippage}%
                    </p>
                </div>

                {/* 预计赔付 */}
                {amount && (
                    <div className="bg-muted p-3 rounded">
                        <p className="text-sm">预计赔付</p>
                        <p className="text-2xl font-bold">
                            {(parseFloat(amount) * (option === 0 ? odds.oddsA : odds.oddsB)).toFixed(2)} KMARK
                        </p>
                        <p className="text-xs text-muted-foreground">
                            基于当前赔率 {option === 0 ? odds.oddsA : odds.oddsB}x
                        </p>
                    </div>
                )}

                {/* 提交按钮 */}
                <Button
                    onClick={handleSubmit}
                    disabled={isSubmitting || !amount}
                    className="w-full"
                >
                    {isSubmitting ? '处理中...' : '确认投注'}
                </Button>
            </CardContent>
        </Card>
    );
}
```

**滑点警告对话框**
```typescript
// components/market/SlippageWarningDialog.tsx
interface SlippageWarningProps {
    expectedOdds: number;
    currentOdds: number;
    slippage: number;
    maxSlippage: number;
}

export function SlippageWarningDialog(props: SlippageWarningProps) {
    return (
        <AlertDialog>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>⚠️ 赔率变化警告</AlertDialogTitle>
                    <AlertDialogDescription>
                        <div className="space-y-2">
                            <p>投注赔率已发生变化，超出您设置的滑点保护范围。</p>

                            <div className="bg-yellow-50 p-3 rounded border border-yellow-200">
                                <p className="font-semibold">赔率变化详情:</p>
                                <div className="grid grid-cols-2 gap-2 mt-2 text-sm">
                                    <div>
                                        <p className="text-gray-600">您看到的赔率</p>
                                        <p className="font-bold">{props.expectedOdds}x</p>
                                    </div>
                                    <div>
                                        <p className="text-gray-600">当前最新赔率</p>
                                        <p className="font-bold">{props.currentOdds}x</p>
                                    </div>
                                    <div className="col-span-2">
                                        <p className="text-gray-600">变化幅度</p>
                                        <p className="font-bold text-yellow-700">
                                            {props.slippage.toFixed(2)}% (超过设置的{props.maxSlippage}%)
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <p className="text-sm text-gray-600">
                                您可以选择接受新赔率继续投注，或者取消本次操作。
                            </p>
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => resolve('cancel')}>
                        取消投注
                    </AlertDialogCancel>
                    <AlertDialogAction onClick={() => resolve('adjust')}>
                        调整滑点设置
                    </AlertDialogAction>
                    <AlertDialogAction
                        onClick={() => resolve('accept')}
                        className="bg-yellow-600 hover:bg-yellow-700"
                    >
                        接受新赔率 ({props.currentOdds}x)
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
```

---

### 2.4 查看订单流程

#### 流程图
```
用户 ──> 前端 ──> 后端API ──> 数据库 ──> 智能合约
 │        │         │           │            │
 └─我的投注────────┘           │            │
          │         │           │            │
          └─请求订单列表───────┘            │
                    │           │            │
                    ├─查询数据库┘            │
                    │   │                    │
                    │   └─返回订单基础信息────┐
                    │                        │
                    └─批量查询链上状态───────┘
                                │
                                └─合并返回完整数据
```

#### 详细步骤

**步骤1: 获取用户订单列表**
```typescript
// 前端
function useUserOrders(address: string) {
    return useSWR(
        address ? `/api/v1/orders?user=${address}` : null,
        fetcher,
        { refreshInterval: 10000 }  // 每10秒刷新
    );
}

// 后端
async function getUserOrders(userAddress: string) {
    // 1. 从数据库查询订单
    const orders = await Order.findAll({
        where: { userAddress },
        include: [{ model: Market, as: 'market' }],
        order: [['createdAt', 'DESC']],
        limit: 50
    });

    // 2. 批量查询链上状态（是否已结算、已领取）
    const onChainStatus = await Promise.all(
        orders.map(o => predictionMarket.getOrder(o.orderId))
    );

    // 3. 合并数据
    return orders.map((o, i) => ({
        ...o.toJSON(),
        settled: onChainStatus[i].settled,
        claimed: onChainStatus[i].claimed,
        canClaim: onChainStatus[i].settled && !onChainStatus[i].claimed
    }));
}
```

**步骤2: 订单详情展示**
```typescript
// components/user/OrderCard.tsx
export function OrderCard({ order }: { order: Order }) {
    const canClaim = order.settled && !order.claimed && order.isWinner;

    return (
        <Card>
            <CardHeader>
                <CardTitle>{order.market.title}</CardTitle>
                <CardDescription>
                    订单 #{order.orderId} · {formatDate(order.createdAt)}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <p className="text-sm text-gray-500">投注选项</p>
                        <p className="font-semibold">
                            {order.option === 0 ? order.market.optionA : order.market.optionB}
                        </p>
                    </div>
                    <div>
                        <p className="text-sm text-gray-500">投注金额</p>
                        <p className="font-semibold">{order.amount} KMARK</p>
                    </div>
                    <div>
                        <p className="text-sm text-gray-500">锁定赔率</p>
                        <p className="font-semibold">{order.odds}x</p>
                    </div>
                    <div>
                        <p className="text-sm text-gray-500">预计赔付</p>
                        <p className="font-semibold">{order.potentialPayout} KMARK</p>
                    </div>
                </div>

                <div className="mt-4">
                    {!order.settled && (
                        <Badge variant="secondary">等待结算</Badge>
                    )}
                    {order.settled && !order.isWinner && (
                        <Badge variant="destructive">未中奖</Badge>
                    )}
                    {order.settled && order.isWinner && !order.claimed && (
                        <Badge variant="success">可领取奖励</Badge>
                    )}
                    {order.claimed && (
                        <Badge variant="outline">已领取</Badge>
                    )}
                </div>

                {canClaim && (
                    <Button className="w-full mt-4" onClick={() => handleClaim(order.orderId)}>
                        领取奖励 {order.potentialPayout} KMARK
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
```

---

### 2.5 领取奖励流程

#### 流程图
```
用户 ──> 前端 ──> 智能合约 ──> 用户钱包
 │        │         │            │
 └─点击领取──────────┘            │
          │         │            │
          └─claimReward(orderId)─┘
                    │            │
                    ├─验证订单已结算
                    ├─验证是获胜选项
                    ├─验证未领取过
                    ├─转账奖励────>│
                    └─标记已领取
```

#### 代码实现

```typescript
// 前端
function useClaimReward() {
    const { writeAsync: claimReward } = useClaimReward();

    const handleClaim = async (orderId: string) => {
        try {
            toast.info('领取奖励中...');

            const tx = await claimReward({ orderId: BigNumber.from(orderId) });
            await tx.wait();

            toast.success('奖励已领取！');

            // 刷新订单列表
            mutate('/api/v1/orders');

        } catch (error) {
            if (error.message?.includes('Already claimed')) {
                toast.error('奖励已领取过');
            } else if (error.message?.includes('Market not settled')) {
                toast.error('市场尚未结算');
            } else {
                toast.error('领取失败，请重试');
            }
        }
    };

    return handleClaim;
}
```

---

## 3. 管理端流程

### 3.1 创建市场流程

详见上文"平台如何创建单个的市场"部分的完整说明。

**简化流程**:
```
管理员 ──> 管理后台 ──> 后端API ──> 智能合约 ──> OddsOracle
  │          │            │            │             │
  └─填写表单────────────────┘            │             │
             │            │            │             │
             └─提交创建────┘            │             │
                          │            │             │
                          ├─createMarket()──────────>│
                          │            │             │
                          └─初始化赔率────────────────>│
                                       │             │
                                       └─返回市场ID──┘
```

### 3.2 更新赔率流程 ⭐ **[重大变更]**

#### 新架构流程图
```
┌──────────────────────────────────────────────────────────────┐
│              赔率实时更新流程（无Oracle）                      │
└──────────────────────────────────────────────────────────────┘

第三方赔率API (HTTP) ──> Rust后端定时任务 ──> Redis缓存 ──> WebSocket广播
      │                        │                   │              │
   每分钟GET              OddsService          TTL: 60s      所有在线用户
      │                        │                   │              │
   返回JSON              异步并发更新          缓存命中          实时推送
      │                        │                   │              │
   odds: {A, B}           存储+广播          前端HTTP GET      前端WebSocket

无链上交互 ⭐  →  节省99.3% gas费  →  延迟 <100ms
```

#### 架构变更说明

**旧方案问题**:
- 每分钟调用智能合约 `updateOdds()` → gas费 $12,960/月
- 链上确认延迟 5-10秒
- 多余的链上存储（赔率来源本质是中心化API）

**新方案优势**:
- ✅ HTTP API → 后端缓存 → WebSocket推送
- ✅ 零gas费
- ✅ 实时更新（<100ms）
- ✅ 用户下单时赔率上链锁定（placeBet参数）

#### Rust代码实现 ⭐

**后端定时任务**
```rust
// src/services/odds_service.rs
use tokio::time::{interval, Duration};
use tokio::sync::broadcast::Sender;

impl OddsService {
    /// 启动赔率更新定时任务（每分钟）
    pub async fn start_updater(
        self: Arc<Self>,
        ws_broadcast: Sender<WsMessage>,
    ) {
        let mut interval = interval(Duration::from_secs(60));

        loop {
            interval.tick().await;

            // 获取所有活跃市场ID
            let active_markets = self.get_active_markets().await
                .unwrap_or_default();

            tracing::info!("Updating odds for {} markets", active_markets.len());

            // 并发获取赔率（Rust异步优势）
            for market_id in active_markets {
                let service = self.clone();
                let broadcast = ws_broadcast.clone();

                tokio::spawn(async move {
                    match service.fetch_and_cache_odds(market_id).await {
                        Ok(odds) => {
                            // 广播赔率更新给所有WebSocket客户端
                            let _ = broadcast.send(WsMessage::OddsUpdate {
                                market_id: odds.market_id,
                                odds_a: odds.odds_a,
                                odds_b: odds.odds_b,
                            });

                            tracing::debug!(
                                "Odds updated: market={}, A={:.2}, B={:.2}",
                                market_id, odds.odds_a, odds.odds_b
                            );
                        }
                        Err(e) => {
                            tracing::error!(
                                "Failed to update odds for market {}: {}",
                                market_id, e
                            );
                        }
                    }
                });
            }
        }
    }

    /// 从第三方API获取赔率并缓存
    async fn fetch_and_cache_odds(
        &self,
        market_id: u64,
    ) -> Result<OddsData, Box<dyn std::error::Error>> {
        // 1. 从第三方API获取
        let url = format!("{}/markets/{}/odds", self.api_base_url, market_id);

        // MVP: 使用模拟数据（正式版对接真实API）
        let odds = OddsData {
            market_id,
            odds_a: 2.5 + (rand::random::<f64>() - 0.5) * 0.2,
            odds_b: 1.8 + (rand::random::<f64>() - 0.5) * 0.2,
            timestamp: chrono::Utc::now().timestamp(),
        };

        // 2. 写入Redis缓存（60秒TTL）
        let mut conn = self.redis.get_async_connection().await?;
        let cache_key = format!("odds:{}", market_id);
        let json = serde_json::to_string(&odds)?;

        conn.set_ex(&cache_key, json, 60).await?;

        // 3. 同时写入持久化备份（防止Redis失效）
        conn.set_ex(
            format!("odds:{}:last_known", market_id),
            serde_json::to_string(&odds)?,
            86400, // 24小时
        ).await?;

        Ok(odds)
    }
}
```

**关键变更**:
- ❌ 移除 `oddsOracle.updateOdds()` 调用
- ✅ 直接从HTTP API获取赔率
- ✅ 写入Redis缓存（60秒TTL）
- ✅ 通过WebSocket广播给前端
- ✅ 无gas费消耗

### 3.3 结算市场流程

#### 流程图
```
管理员 ──> 管理后台 ──> 后端API ──> 智能合约 ──> 数据库
  │          │            │            │             │
  └─选择获胜选项──────────┘            │             │
             │            │            │             │
             └─确认结算────┘            │             │
                          │            │             │
                          ├─settleMarket(winOption)──>│
                          │            │             │
                          └─更新市场状态──────────────>│
                                       │
                                       └─通知所有投注用户
```

#### 代码实现

**管理后台界面**
```typescript
// admin/markets/[id]/settle.tsx
export function MarketSettleForm({ marketId }: { marketId: string }) {
    const [winningOption, setWinningOption] = useState<0 | 1 | null>(null);
    const { data: market } = useMarket(marketId);

    const handleSettle = async () => {
        if (winningOption === null) {
            toast.error('请选择获胜选项');
            return;
        }

        const confirmed = await confirm({
            title: '确认结算市场？',
            description: `市场: ${market.title}\n获胜选项: ${winningOption === 0 ? market.optionA : market.optionB}\n\n结算后将无法修改，请确认。`,
            confirmText: '确认结算',
            cancelText: '取消'
        });

        if (!confirmed) return;

        try {
            // 调用后端API
            const response = await fetch(`/api/v1/admin/markets/${marketId}/settle`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${adminToken}`
                },
                body: JSON.stringify({ winningOption })
            });

            if (response.ok) {
                toast.success('市场已结算！');
                router.push('/admin/markets');
            } else {
                toast.error('结算失败');
            }
        } catch (error) {
            toast.error('操作失败，请重试');
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>结算市场: {market.title}</CardTitle>
            </CardHeader>
            <CardContent>
                <Label>选择获胜选项</Label>
                <RadioGroup value={winningOption?.toString()} onValueChange={(v) => setWinningOption(Number(v) as 0 | 1)}>
                    <div className="flex items-center space-x-2">
                        <RadioGroupItem value="0" id="option-a" />
                        <Label htmlFor="option-a">{market.optionA}</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <RadioGroupItem value="1" id="option-b" />
                        <Label htmlFor="option-b">{market.optionB}</Label>
                    </div>
                </RadioGroup>

                <Button onClick={handleSettle} className="w-full mt-4">
                    确认结算
                </Button>
            </CardContent>
        </Card>
    );
}
```

**后端结算API**
```typescript
// controllers/adminController.ts
async function settleMarket(req, res) {
    const { marketId } = req.params;
    const { winningOption } = req.body;

    try {
        // 1. 验证管理员权限
        if (!req.user.isAdmin) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        // 2. 验证市场状态
        const market = await Market.findOne({ where: { marketId } });
        if (market.status !== 'active') {
            return res.status(400).json({ error: 'Market not active' });
        }

        // 3. 调用智能合约结算
        const tx = await predictionMarket.settleMarket(
            marketId,
            winningOption,
            { gasLimit: 500000 }
        );

        await tx.wait();

        // 4. 更新数据库
        await market.update({
            status: 'settled',
            winningOption
        });

        // 5. 通知用户（WebSocket）
        websocketGateway.broadcast({
            type: 'MARKET_SETTLED',
            marketId,
            winningOption
        });

        res.json({ success: true, txHash: tx.hash });

    } catch (error) {
        logger.error('Settle market failed', error);
        res.status(500).json({ error: 'Settlement failed' });
    }
}
```

---

## 4. 系统自动化流程

### 4.1 市场状态自动转换

```typescript
// jobs/marketStatusSync.ts
import cron from 'node-cron';

// 每分钟检查市场状态
cron.schedule('*/1 * * * *', async () => {
    const now = Math.floor(Date.now() / 1000);

    // 1. Pending → Active（开始时间到了）
    const pendingMarkets = await Market.findAll({
        where: {
            status: 'pending',
            startTime: { [Op.lte]: new Date(now * 1000) }
        }
    });

    for (const market of pendingMarkets) {
        try {
            const tx = await predictionMarket.activateMarket(market.marketId);
            await tx.wait();

            await market.update({ status: 'active' });

            logger.info(`Market ${market.marketId} activated`);
        } catch (error) {
            logger.error(`Failed to activate market ${market.marketId}`, error);
        }
    }

    // 2. Active → 待结算（结束时间到了）
    const activeMarkets = await Market.findAll({
        where: {
            status: 'active',
            endTime: { [Op.lte]: new Date(now * 1000) }
        }
    });

    for (const market of activeMarkets) {
        try {
            const tx = await predictionMarket.closeMarket(market.marketId);
            await tx.wait();

            // 发送通知给管理员
            await sendAdminNotification({
                type: 'MARKET_READY_TO_SETTLE',
                marketId: market.marketId,
                title: market.title
            });

            logger.info(`Market ${market.marketId} closed, ready to settle`);
        } catch (error) {
            logger.error(`Failed to close market ${market.marketId}`, error);
        }
    }
});
```

### 4.2 区块链事件监听

```typescript
// jobs/eventListener.ts
export class EventListener {
    async start() {
        // 监听BetPlaced事件
        this.predictionMarket.on('BetPlaced', async (orderId, user, marketId, amount, odds, option, event) => {
            try {
                // 保存到数据库
                await Order.create({
                    orderId: orderId.toString(),
                    userAddress: user,
                    marketId: marketId.toString(),
                    amount: ethers.utils.formatEther(amount),
                    odds: odds.toNumber() / 100,
                    option: option,
                    timestamp: new Date(),
                    settled: false,
                    claimed: false,
                    txHash: event.transactionHash
                });

                // WebSocket通知
                websocketGateway.emit('BET_PLACED', {
                    orderId: orderId.toString(),
                    user,
                    marketId: marketId.toString()
                });

                logger.info(`Order ${orderId} recorded`);
            } catch (error) {
                logger.error('Failed to process BetPlaced event', error);
            }
        });

        // 监听MarketSettled事件
        this.predictionMarket.on('MarketSettled', async (marketId, winningOption, event) => {
            try {
                await Market.update(
                    { status: 'settled', winningOption },
                    { where: { marketId: marketId.toString() } }
                );

                // 更新所有订单的settled状态
                await Order.update(
                    { settled: true },
                    { where: { marketId: marketId.toString() } }
                );

                // 通知用户
                websocketGateway.broadcast({
                    type: 'MARKET_SETTLED',
                    marketId: marketId.toString(),
                    winningOption
                });

                logger.info(`Market ${marketId} settled, winner: ${winningOption}`);
            } catch (error) {
                logger.error('Failed to process MarketSettled event', error);
            }
        });

        // 监听RewardClaimed事件
        this.predictionMarket.on('RewardClaimed', async (orderId, user, amount, event) => {
            try {
                await Order.update(
                    { claimed: true },
                    { where: { orderId: orderId.toString() } }
                );

                logger.info(`Reward claimed: order ${orderId}, amount ${ethers.utils.formatEther(amount)}`);
            } catch (error) {
                logger.error('Failed to process RewardClaimed event', error);
            }
        });

        logger.info('Event listener started');
    }
}
```

---

## 5. 异常处理流程

### 5.1 交易失败处理

```typescript
// 前端错误处理
const handleTransactionError = (error: any) => {
    console.error('Transaction error:', error);

    // 用户拒绝签名
    if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
        toast.error('交易已取消');
        return;
    }

    // Gas估算失败
    if (error.code === 'UNPREDICTABLE_GAS_LIMIT') {
        toast.error('交易可能失败，请检查参数后重试');
        return;
    }

    // 滑点保护触发
    if (error.message?.includes('Slippage too high')) {
        toast.error('赔率变化过大，超过滑点保护范围', {
            action: {
                label: '调整滑点',
                onClick: () => setShowSlippageSettings(true)
            }
        });
        return;
    }

    // 余额不足
    if (error.message?.includes('insufficient funds')) {
        toast.error('KMARK余额不足', {
            action: {
                label: '获取KMARK',
                onClick: () => router.push('/buy-kmark')
            }
        });
        return;
    }

    // 通用错误
    toast.error('交易失败，请重试');
};
```

### 5.2 赔率API失效处理

```typescript
// 后端赔率服务
async function fetchOddsWithFallback(marketId: number): Promise<OddsData> {
    // 1. 尝试主API
    try {
        const odds = await fetchFromPrimaryAPI(marketId);
        return odds;
    } catch (error) {
        logger.warn('Primary odds API failed, trying backup');
    }

    // 2. 尝试备用API
    try {
        const odds = await fetchFromBackupAPI(marketId);
        return odds;
    } catch (error) {
        logger.warn('Backup odds API failed, using last known odds');
    }

    // 3. 使用缓存的最后已知赔率
    const cached = await redis.get(`odds:${marketId}:last_known`);
    if (cached) {
        const odds = JSON.parse(cached);

        // 发送警告给管理员
        await sendAdminAlert({
            type: 'ODDS_API_FAILURE',
            marketId,
            message: 'All odds APIs failed, using cached odds'
        });

        return odds;
    }

    // 4. 完全失败：暂停市场
    await predictionMarket.pauseMarket(marketId);

    throw new Error('All odds sources failed');
}
```

### 5.3 网络拥堵处理

```typescript
// 前端Gas价格优化
async function submitTransactionWithRetry(tx: TransactionRequest, maxRetries = 3) {
    for (let i = 0; i < maxRetries; i++) {
        try {
            // 获取当前Gas价格
            const gasPrice = await provider.getGasPrice();

            // 提高10%确保交易被接受
            const adjustedGasPrice = gasPrice.mul(110).div(100);

            const transaction = await signer.sendTransaction({
                ...tx,
                gasPrice: adjustedGasPrice
            });

            return await transaction.wait();

        } catch (error) {
            if (i === maxRetries - 1) throw error;

            // 等待后重试
            await new Promise(resolve => setTimeout(resolve, 5000 * (i + 1)));
        }
    }
}
```

---

## 6. 状态机设计

### 6.1 市场状态机

```
┌─────────┐  createMarket()   ┌─────────┐
│  不存在  │ ─────────────────> │ Pending  │
└─────────┘                    └────┬─────┘
                                    │
                          activateMarket()
                          (startTime到达)
                                    │
                                    ▼
                               ┌─────────┐  closeMarket()
                               │ Active  │ ────────────┐
                               └────┬────┘             │
                                    │            (endTime到达)
                                    │                  │
                         cancelMarket()                │
                                    │                  │
                                    ▼                  ▼
                               ┌─────────┐      ┌──────────┐
                               │Cancelled│      │等待结算   │
                               └─────────┘      └────┬─────┘
                                                     │
                                          settleMarket(winner)
                                                     │
                                                     ▼
                                               ┌─────────┐
                                               │ Settled │
                                               └─────────┘
                                                     │
                                                (永久状态)
```

### 6.2 订单状态机

```
┌─────────┐  placeBet()    ┌─────────────┐
│  不存在  │ ─────────────> │ 等待结算     │
└─────────┘                └──────┬───────┘
                                  │
                    settleMarket(market)
                                  │
                      ┌───────────┴───────────┐
                      │                       │
                 (获胜选项)                (失败选项)
                      │                       │
                      ▼                       ▼
               ┌─────────────┐         ┌─────────────┐
               │  可领取奖励  │         │  已结束      │
               └──────┬──────┘         └─────────────┘
                      │                       │
                claimReward()            (永久状态)
                      │
                      ▼
               ┌─────────────┐
               │  已领取      │
               └─────────────┘
                      │
                (永久状态)
```

---

## 📌 总结

### 核心交互流程
1. ✅ **用户流程**: 连接钱包 → 浏览市场 → 投注（滑点保护）→ 等待结算 → 领取奖励
2. ✅ **管理流程**: 登录 → 创建市场 → 更新赔率 → 结算市场
3. ✅ **系统流程**: 自动状态转换 → 事件监听 → 赔率更新 → 实时推送

### 关键设计原则
- **滑点保护**：保护用户免受赔率快速波动影响
- **实时更新**：WebSocket推送最新赔率和市场状态
- **容错处理**：多层次异常处理，确保系统稳定
- **用户体验**：清晰的状态提示和操作反馈

---

**文档状态**: ✅ 完成
**版本**: v1.0
**下一步**: 创建产品设计方案
