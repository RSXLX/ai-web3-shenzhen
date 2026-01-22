import { TeamDetails } from '@/types/sports';
import { mockTeamsAPI } from '@/lib/sports/mockTeamsAPI';
import { mockTeamDetails } from '@/lib/sports/mockTeamData';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1';
const NBA_API_BASE = 'http://localhost:5005/nba'; // Direct calling nba_service for now

export async function fetchStandings() {
  try {
    const res = await fetch(`${NBA_API_BASE}/standings`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.success ? json.data : [];
  } catch (e) {
    console.error('[fetchStandings] failed', e);
    return [];
  }
}

export async function fetchTeamGameLog(teamId: string) {
  try {
    const res = await fetch(`${NBA_API_BASE}/teams/${teamId}/games`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.success ? json.data : [];
  } catch (e) {
    console.error('[fetchTeamGameLog] failed', e);
    return [];
  }
}

export async function fetchScoreboard(date?: string) {
  try {
    const query = date ? `?date=${date}` : '';
    const res = await fetch(`${NBA_API_BASE}/scoreboard${query}`);
    if (!res.ok) return { games: [], date: '' };
    const json = await res.json();
    return json; // Expects { games: [], date: "..." }
  } catch (e) {
    console.error('[fetchScoreboard] failed', e);
    return { games: [], date: '' };
  }
}

/**
 * 验证 teamId 是否为有效格式
 * 只有有效的正整数数字ID才被认为是有效的球队ID
 */
function isValidTeamId(teamId: string): boolean {
  if (!teamId || teamId === 'undefined' || teamId === 'null') return false;
  
  // 只有纯数字且大于0的ID才被认为是有效的
  const numId = Number(teamId);
  if (isNaN(numId) || numId <= 0) return false;
  
  // 确保是纯数字（不包含字母）
  if (!/^\d+$/.test(teamId)) return false;
  
  return true;
}

/**
 * 从本地数据查找球队
 */
function getLocalTeamDetails(teamIdOrName: string): TeamDetails | null {
  // 先尝试通过 ID 查找
  const byId = mockTeamsAPI.getTeamById(teamIdOrName);
  if (byId) {
    return {
      ...byId,
      info: {
        id: byId.id || '',
        name: byId.name,
        shortName: byId.shortName,
        logo: byId.logo || '',
        founded: byId.founded,
        country: byId.country || '',
        city: byId.city || '',
        stadium: byId.stadium,
        capacity: byId.capacity,
        website: byId.website,
        colors: byId.colors,
        league: byId.league || '',
        achievements: byId.achievements
      }
    } as TeamDetails;
  }
  
  // 再尝试通过名称搜索
  const results = mockTeamsAPI.searchTeams(teamIdOrName);
  if (results.length > 0) {
    const team = results[0];
    return {
      ...team,
      info: {
        id: team.id || '',
        name: team.name,
        shortName: team.shortName,
        logo: team.logo || '',
        founded: team.founded,
        country: team.country || '',
        city: team.city || '',
        stadium: team.stadium,
        capacity: team.capacity,
        website: team.website,
        colors: team.colors,
        league: team.league || '',
        achievements: team.achievements
      }
    } as TeamDetails;
  }
  
  return null;
}

export async function fetchTeamDetails(teamId: string): Promise<TeamDetails> {
  console.log(`[fetchTeamDetails] 📡 请求球队详情: teamId="${teamId}"`);
  
  // 验证 teamId 是否有效
  if (!isValidTeamId(teamId)) {
    console.log(`[fetchTeamDetails] ❌ 无效的teamId "${teamId}", 尝试本地数据`);
    const localData = getLocalTeamDetails(teamId);
    if (localData) {
      console.log(`[fetchTeamDetails] ✅ 使用本地数据: ${localData.info?.name || 'unknown'}`);
      return localData;
    }
    console.log(`[fetchTeamDetails] ⚠️ 使用mock数据: ${teamId}`);
    return { ...mockTeamDetails, info: { ...mockTeamDetails.info, name: teamId } };
  }
  
  try {
    const url = `${API_BASE}/sports/teams/${teamId}`;
    console.log(`[fetchTeamDetails] 🌐 发起请求: ${url}`);
    const res = await fetch(url);
    
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      console.log(`[fetchTeamDetails] ❌ 请求失败: ${res.status} ${res.statusText}`, errorData);
      throw new Error(errorData.message || 'Failed to fetch team details');
    }
    
    const json = await res.json();
    console.log(`[fetchTeamDetails] 📦 收到响应:`, json);
    if (!json.success || !json.data) {
      console.log(`[fetchTeamDetails] ❌ 响应格式无效`);
      throw new Error(json.message || 'Invalid response format');
    }
    
    console.log(`[fetchTeamDetails] ✅ 成功获取球队数据: ${json.data.info?.name || 'unknown'}`);
    return json.data;
  } catch (err: any) {
    console.warn(`[fetchTeamDetails] ❌ API错误 for "${teamId}":`, err.message);
    
    // 尝试本地数据回退
    const localData = getLocalTeamDetails(teamId);
    if (localData) {
      console.log(`[fetchTeamDetails] 🔄 回退到本地数据: ${localData.info?.name || 'unknown'}`);
      return localData;
    }
    
    // 最后抛出错误让调用方处理
    console.log(`[fetchTeamDetails] 💥 最终失败，抛出错误`);
    throw err;
  }
}
