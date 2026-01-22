import { defineStore } from 'pinia';
import { ref } from 'vue';

// Map market status to gameStatusId
// 1 = Pre-game (赛前), 2 = Live (赛中), 3 = Finished (赛后)
function getGameStatusId(status: string | undefined): number {
    if (!status) return 1;
    const s = status.toLowerCase();
    if (s === 'pending') return 1;       // Pre-game
    if (s === 'active') return 2;         // Live
    if (s === 'closed' || s === 'settled' || s === 'cancelled') return 3; // Finished
    return 1; // Default to pre-game for unknown statuses
}

// 获取赛程 - 从本地后端 markets 表获取
async function fetchGames() {
    try {
        // 调用本地后端 API 获取市场列表
        const response = await fetch('/api/v1/markets?page_size=50');
        if (!response.ok) {
            throw new Error(`HTTP Error: ${response.status}`);
        }

        const result = await response.json();
        
        // 转换 markets 数据为前端期望的 games 格式
        if (result.success && result.data) {
            const games = result.data.map((m: any) => ({
                gameId: m.market_id || m.id,
                gameStatusId: getGameStatusId(m.status),
                homeTeam: {
                    teamId: m.home_code || null,
                    teamName: m.home_name || m.option_a || 'Home',
                    teamAbbreviation: (m.home_name || m.option_a || '').substring(0, 3).toUpperCase(),
                    score: m.home_score || 0,
                },
                awayTeam: {
                    teamId: m.away_code || null,
                    teamName: m.away_name || m.option_b || 'Away',
                    teamAbbreviation: (m.away_name || m.option_b || '').substring(0, 3).toUpperCase(),
                    score: m.away_score || 0,
                },
                odds: {
                    home: m.odds_home_bps ? m.odds_home_bps / 10000 : 0,
                    away: m.odds_away_bps ? m.odds_away_bps / 10000 : 0
                },
                // 保留原始数据供详情页使用
                _raw: m,
            }));
            return { games };
        }
        
        return { games: [] };
    } catch (error) {
        console.error("请求接口失败:", error);
        return { games: [] };
    }
}

//获取球队（轮播图）
async function fetchTeams() {

    try {
        // 1. await：等待接口调用完成，response 对象是成功的结果
        const response = await fetch('/api/v1/sports/nba/teams');
        // console.log(response)
        // 2. 检查 HTTP 状态码是否成功 (200-299)
        if (!response.ok) {
            // 如果状态码是 4xx 或 5xx，抛出错误
            throw new Error(`HTTP Error: ${response.status}`);
        }

        // 3. await response.json()：等待数据体被解析为 JS 对象
        const data = await response.json();

        // 4. 最终拿到数据
        // console.log("接口返回的最终数据:", data.data.fixtures[0]);
        return data;

    } catch (error) {
        // 捕获网络错误、HTTP 错误和 JSON 解析错误
        console.error("请求接口失败:", error);
    }

}
const games = await fetchGames() || { games: [] }
const teams = await fetchTeams() || { data: { teams: [] } }
// console.log(teams.data.teams)
// console.log(games.games)


export const useSportStore = defineStore('sport', () => {
    const matches1 = ref(games?.games || [])
    const team1 = ref(teams?.data?.teams || [])

    // 刷新比赛数据
    const refreshMatches = async () => {
        try {
            const data = await fetchGames();
            if (data && data.games) {
                matches1.value = data.games;
                console.log('比赛数据已更新', new Date().toLocaleTimeString());
            }
        } catch (error) {
            console.error('刷新比赛数据失败:', error);
        }
    };

    return {
        matches1,
        team1,
        refreshMatches,
    };
});
