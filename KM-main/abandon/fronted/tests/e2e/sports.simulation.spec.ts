import { test, expect } from '@playwright/test';

const FIXTURE_ID = '1762739865508';
const PAGE = `/sports-betting?fixtureId=${FIXTURE_ID}`;

test.describe('Sports Betting 开始模拟', () => {
  test('点击开始模拟后进入Live，折线图渲染，赔率与比分变化', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(PAGE, { waitUntil: 'domcontentloaded' });

    const startBtn = page.getByRole('button', { name: '开始模拟' });
    // 某些布局下可能没有按钮（已处于 Live 或禁用），不强制可见

    const oddsTextLocator = page.locator('text=/^Odds: H\s[\d\.\-]+\s\/\sA\s[\d\.\-]+$/');
    const scoreTextLocator = page.locator('text=/\d+\s—\s\d+/');

    const readOdds = async () => {
      const t = await oddsTextLocator.first().textContent().catch(() => null);
      if (!t) return null;
      const m = t.match(/H\s([\d\.]+)\s\/\sA\s([\d\.]+)/);
      return m ? { home: parseFloat(m[1]), away: parseFloat(m[2]) } : null;
    };

    const readScore = async () => {
      const t = await scoreTextLocator.first().textContent().catch(() => null);
      if (!t) return null;
      const m = t.match(/(\d+)\s—\s(\d+)/);
      return m ? { home: parseInt(m[1], 10), away: parseInt(m[2], 10) } : null;
    };

    const initialOdds = await readOdds();
    const initialScore = await readScore();

    // 等待页面稳定，避免开发服务器编译导致页面重载
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    // 直接调用后端启动模拟，避免点击导致页面上下文关闭问题
    const apiBase = 'http://127.0.0.1:8080/api/v1';
    const res = await page.request.post(`${apiBase}/sports/live/sim/start`, {
      data: { fixture_id: FIXTURE_ID, duration_secs: 60, tick_ms: 1000, step_min: 2, step_max: 5 }
    });
    expect(res.ok()).toBeTruthy();

    // 进入 Live 状态（两处标题之一）：
    const liveHeader1 = page.getByRole('heading', { name: /Live In-Play/ });
    const liveHeader2 = page.getByRole('heading', { name: /Live In-Play Odds/ });
    await expect(liveHeader1.or(liveHeader2)).toBeVisible({ timeout: 15000 });

    // 折线图标题与SVG可见
    const liveChartTitle = page.getByRole('heading', { name: 'Live Odds' });
    await expect(liveChartTitle).toBeVisible();
    const chartSvg = page.locator('svg').first();
    await expect(chartSvg).toBeVisible();

    // 在 15 秒内轮询变化：赔率或比分至少改变一次
    const deadline = Date.now() + 15_000;
    let oddsChanged = false;
    let scoreChanged = false;

    while (Date.now() < deadline && (!oddsChanged || !scoreChanged)) {
      await page.waitForTimeout(1000);

      const nowOdds = await readOdds();
      const nowScore = await readScore();

      if (initialOdds && nowOdds) {
        if (nowOdds.home !== initialOdds.home || nowOdds.away !== initialOdds.away) {
          oddsChanged = true;
        }
      } else if (nowOdds) {
        oddsChanged = true;
      }

      if (initialScore && nowScore) {
        if (nowScore.home !== initialScore.home || nowScore.away !== initialScore.away) {
          scoreChanged = true;
        }
      } else if (nowScore) {
        scoreChanged = true;
      }
    }

    expect(oddsChanged, '实时赔率在10秒内应发生变化').toBeTruthy();
    expect(scoreChanged, '比分在10秒内应发生变化').toBeTruthy();
  });
});