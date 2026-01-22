import { publicClient as fallbackPublic, getWalletClient, getPredictionMarketContract, getErc20Contract, getActivePublicClient, SUPPORTED_CHAINS } from './web3';

export const getEnvAddresses = () => {
  const market = process.env.NEXT_PUBLIC_BSC_MARKET_ADDR as `0x${string}` | undefined;
  const token = process.env.NEXT_PUBLIC_KMARK_ADDR as `0x${string}` | undefined;
  return { market, token };
};

export async function readMarket(marketId: bigint, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const data = await pc.readContract({ ...contract, functionName: 'markets', args: [marketId] });
  const m: any = {
    id: Number(marketId),
    market_address: addr,
    home_name: (data as any)[3],
    away_name: (data as any)[4],
    start_time: new Date(Number((data as any)[5]) * 1000),
    close_time: new Date(Number((data as any)[6]) * 1000),
    state: Number((data as any)[7]) as any,
    result: Number((data as any)[8]),
    total_bets: Number((data as any)[12]),
    total_volume: Number((data as any)[10]) + Number((data as any)[11])
  } as any;
  return m as any;
}

export async function readUserPositions(user: `0x${string}`, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const orderIds = await pc.readContract({ ...contract, functionName: 'getUserOrders', args: [user] });
  const positions: any[] = [] as any;
  for (const id of orderIds as bigint[]) {
    const o = await pc.readContract({ ...contract, functionName: 'orders', args: [id] });
    const option = Number((o as any)[5]);
    const pos: any = {
      id: Number(id),
      wallet_address: user,
      market_address: addr,
      position_type: 'OPEN',
      selected_team: option === 0 ? 1 : 2,
      amount: Number((o as any)[3]),
      multiplier_bps: Number((o as any)[4]),
      payout_expected: Number((o as any)[6]),
      status: (o as any)[10] ?  (Number((o as any)[7]) > 0 ? 2 : 3) : 1,
      is_claimed: Boolean((o as any)[11]),
      fee_paid: Number((o as any)[8]),
      timestamp: new Date(Number((o as any)[9]) * 1000),
    } as any;
    positions.push(pos as any);
  }
  return positions as any;
}

export async function ensureApproval(amount: bigint, spender?: `0x${string}`, tokenAddress?: `0x${string}`) {
  const { token, market } = getEnvAddresses();
  const tokenAddr = tokenAddress || token;
  const contractAddr = spender || market;
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  if (!tokenAddr || !contractAddr) throw new Error('Missing token or market address');

  // 获取账户地址并验证
  let account = (await wallet.getAddresses())[0];
  if (!account) {
    try {
      if (typeof window !== 'undefined' && (window as any).ethereum) {
        const accounts = await (window as any).ethereum.request({ method: 'eth_requestAccounts' });
        if (accounts && accounts.length > 0) account = accounts[0];
      }
    } catch (e: any) {
      throw new Error('请在钱包中授权连接账户');
    }
  }
  if (!account) throw new Error('未检测到钱包账户');

  const erc20 = getErc20Contract(tokenAddr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const current: bigint = await pc.readContract({ ...erc20, functionName: 'allowance', args: [account, contractAddr] });
  if (current >= amount) return true;
  const hash = await (wallet as any).writeContract({ ...erc20, functionName: 'approve', args: [contractAddr, amount], chain: undefined, account });
  await pc.waitForTransactionReceipt({ hash });
  return true;
}

export async function placeBet(params: { marketId: bigint; amount: bigint; option: 0 | 1; currentOdds: bigint; maxSlippage: bigint; marketAddress?: `0x${string}`; tokenAddress?: `0x${string}`; }) {
  const addr = params.marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  await ensureApproval(params.amount, addr, params.tokenAddress);
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');

  // 获取账户地址并验证
  let account = (await wallet.getAddresses())[0];

  // 如果未获取到账户，尝试主动请求授权
  if (!account) {
    try {
      if (typeof window !== 'undefined' && (window as any).ethereum) {
        const accounts = await (window as any).ethereum.request({
          method: 'eth_requestAccounts'
        });
        if (accounts && accounts.length > 0) {
          account = accounts[0];
        }
      }
    } catch (e: any) {
      console.error('Failed to request accounts:', e);
      throw new Error('请在钱包中授权连接账户。如果您拒绝了连接请求，请重新点击钱包图标进行连接。');
    }
  }

  // 最终验证
  if (!account) {
    throw new Error('未检测到钱包账户。请确保：\n1. 已安装 MetaMask 或其他 EVM 钱包\n2. 已在钱包中连接当前网站\n3. 钱包已解锁');
  }

  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const hash = await (wallet as any).writeContract({
    ...contract,
    functionName: 'placeBet',
    args: [params.marketId, params.amount, params.option, params.currentOdds, params.maxSlippage],
    chain: undefined,
    account
  });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function claimReward(orderId: bigint, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const account = (await wallet.getAddresses())[0];
  const hash = await (wallet as any).writeContract({ ...contract, functionName: 'claimReward', args: [orderId], chain: undefined, account });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function createMarketOnChain(params: { title: string; description?: string; optionA: string; optionB: string; startTime: number; endTime: number; marketAddress?: `0x${string}`; }) {
  const addr = params.marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const account = (await wallet.getAddresses())[0];
  const hash = await (wallet as any).writeContract({
    ...contract,
    functionName: 'createMarket',
    args: [params.title, params.description || '', params.optionA, params.optionB, BigInt(params.startTime), BigInt(params.endTime)],
    chain: undefined,
    account
  });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function updateMarketStatusOnChain(marketId: bigint, newStatus: number, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const account = (await wallet.getAddresses())[0];
  const hash = await (wallet as any).writeContract({ ...contract, functionName: 'updateMarketStatus', args: [marketId, newStatus], chain: undefined, account });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function settleMarketOnChain(marketId: bigint, result: number, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const account = (await wallet.getAddresses())[0];
  const hash = await (wallet as any).writeContract({ ...contract, functionName: 'settleMarket', args: [marketId, result], chain: undefined, account });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function withdrawPlatformFeeOnChain(marketId: bigint, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const account = (await wallet.getAddresses())[0];
  const hash = await (wallet as any).writeContract({ ...contract, functionName: 'withdrawPlatformFee', args: [marketId], chain: undefined, account });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function setBetLimitsOnChain(minAmount: bigint, maxAmount: bigint, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const account = (await wallet.getAddresses())[0];
  const hash = await (wallet as any).writeContract({ ...contract, functionName: 'setBetLimits', args: [minAmount, maxAmount], chain: undefined, account });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

export async function setPausedOnChain(paused: boolean, marketAddress?: `0x${string}`) {
  const addr = marketAddress || (getEnvAddresses().market as `0x${string}`);
  if (!addr) throw new Error('Missing PredictionMarket address');
  await ensureChainPreference();
  const wallet = getWalletClient();
  if (!wallet) throw new Error('No EVM wallet available');
  const contract = getPredictionMarketContract(addr);
  const pc = (getActivePublicClient() as any) || (fallbackPublic as any);
  const account = (await wallet.getAddresses())[0];
  const hash = await (wallet as any).writeContract({ ...contract, functionName: 'setPaused', args: [paused], chain: undefined, account });
  await pc.waitForTransactionReceipt({ hash });
  return hash;
}

async function ensureChainPreference() {
  if (typeof window === 'undefined' || !(window as any).ethereum) return;
  const eth = (window as any).ethereum;
  let target: number | null = null;
  try {
    const net = typeof window !== 'undefined' ? (localStorage.getItem('unified_network') || '') : '';
    if (net === 'ethereum-sepolia') target = 11155111;
    else if (net === 'bsc-testnet') target = 97;
    else if (net === 'bsc') target = 56;
    else if (net === 'mainnet') target = 1;
  } catch {}
  try {
    const hex: string = await eth.request({ method: 'eth_chainId' });
    const current = parseInt(hex, 16);
    if (target && current !== target) {
      const params = { chainId: '0x' + target.toString(16) };
      try { await eth.request({ method: 'wallet_switchEthereumChain', params: [params] }); }
      catch (e: any) {
        if (e?.code === 4902) {
          const chain = SUPPORTED_CHAINS.find(c => c.id === target);
          if (chain) {
            await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: params.chainId, rpcUrls: (chain as any).rpcUrls?.default?.http || [], chainName: (chain as any).name, nativeCurrency: (chain as any).nativeCurrency, blockExplorerUrls: [(chain as any).blockExplorers?.default?.url || ''] }] });
            await eth.request({ method: 'wallet_switchEthereumChain', params: [params] });
          }
        } else {
          throw e;
        }
      }
    }
  } catch {}
}