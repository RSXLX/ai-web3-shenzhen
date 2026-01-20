import { defineStore } from 'pinia';
import { ref } from 'vue';


//根据比赛id获取球队id和比分
async function getGameTeam(id: string) {
    try {
        const response = await fetch(`/nba/game/${id}/summary`);
        if (!response.ok) {
            throw new Error(`HTTP Error: ${response.status}`);
        }

        const data = await response.json();
        const summary = data.data?.GameSummary?.[0];
        const lineScore = data.data?.LineScore || [];
        
        // 从 LineScore 获取比分
        let homeScore = 0;
        let awayScore = 0;
        if (lineScore.length >= 2) {
            // LineScore 包含主客队得分
            homeScore = lineScore[0]?.PTS || 0;
            awayScore = lineScore[1]?.PTS || 0;
        }
        
        return {
            data: {
                homeTeamId: summary?.HOME_TEAM_ID,
                visitorTeamId: summary?.VISITOR_TEAM_ID,
                homeScore: homeScore,
                awayScore: awayScore,
                gameStatus: summary?.GAME_STATUS_TEXT || 'pre',
                gameDate: summary?.GAME_DATE_EST
            }
        };
    } catch (error) {
        console.error("请求接口失败:", error);
    }

}

//根据球队id获取球队信息
async function getTeamInfo(teamId: string) {
    try {
        // 1. await：等待接口调用完成，response 对象是成功的结果
        const response = await fetch(`/nba/teams/${teamId}`);
        // console.log(response)
        // 2. 检查 HTTP 状态码是否成功 (200-299)
        if (!response.ok) {
            // 如果状态码是 4xx 或 5xx，抛出错误
            throw new Error(`HTTP Error: ${response.status}`);
        }

        // 3. await response.json()：等待数据体被解析为 JS 对象
        const data = await response.json();
        // console.log(data.data)

        // 4. 最终拿到数据
        // console.log("接口返回的最终数据:", data.data.fixtures[0]);
        // return data.data.GameSummary;
        return data.data;
    } catch (error) {
        // 捕获网络错误、HTTP 错误和 JSON 解析错误
        console.error("请求接口失败:", error);
    }

}





//获取球队历史比赛
async function historicalMatch(teamId: string) {
    try {
        // 1. await：等待接口调用完成，response 对象是成功的结果
        const response = await fetch(`/nba/teams/${teamId}/games`);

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

//获取球员
async function fetchPlayers() {
    try {
        // 1. await：等待接口调用完成，response 对象是成功的结果
        const response = await fetch('/api/v1/sports/nba/players');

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

const players = await fetchPlayers()
// const gameTeam = await getGameTeam('1');
// console.log(players)

export const useSportDetailStore = defineStore('sportDetail', () => {
    // 比赛数据（默认空值，由 initLiveData 填充）
    const matchData = ref({
        id: 0,
        league: 'NBA',
        status: 'pre',
        time: '--:--',
        homeTeam: {
            name: '',
            short: '',
            winRate: 0,
            ranking: 0,
            form: '',
            goalsScored: 0,
            goalsConceded: 0,
            lineup: [] as any[]
        },
        awayTeam: {
            name: '',
            short: '',
            winRate: 0,
            ranking: 0,
            form: '',
            goalsScored: 0,
            goalsConceded: 0,
            lineup: [] as any[]
        },
        score: {
            home: 0,
            away: 0
        },
        odds: {
            home: 1.9,
            draw: 0,
            away: 1.9
        }
    });

    // 历史对阵（由 API 填充）
    const historyMatches = ref<any[]>([]);

    // 未来对阵（由 API 填充）
    const futureMatches = ref<any[]>([]);

    // 我的预测（由 API 填充，在 SportDetailView 中使用 userOrders）
    const myPredictions = ref<any[]>([]);

    const players1 = ref(players?.data?.players || [])
    // console.log(players1.value)

    return {
        matchData,
        historyMatches,
        futureMatches,
        myPredictions,
        players1,
        getGameTeam,
        getTeamInfo,
        historicalMatch
    };
});
