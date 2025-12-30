import { defineStore } from 'pinia';
import { ref } from 'vue';

// 获取赛程
async function fetchGames() {
    try {
        // 1. await：等待接口调用完成，response 对象是成功的结果
        const response = await fetch('/nba/scoreboard');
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
