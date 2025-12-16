// 球队信息类型定义
export interface TeamInfo {
  id: string;
  name: string;
  shortName: string;
  logo: string;
  founded?: number;
  country: string;
  city: string;
  stadium?: string;
  capacity?: number;
  coach?: string;
  website?: string;
  colors?: {
    primary: string;
    secondary: string;
  };
  league: string;
  division?: string;
  achievements?: Array<{ type: string; count: number }>;
}

// 球员信息类型定义
export interface PlayerInfo {
  id: string;
  name: string;
  position: string;
  number?: number;
  jerseyNumber?: number;
  age: number;
  nationality: string;
  height: string | number;
  weight: string | number;
  photo: string;
  teamId: string;
  stats: Partial<PlayerStats>;
}

// 球员统计类型定义
export interface PlayerStats {
  gamesPlayed?: number;
  appearances?: number;
  goals?: number;
  assists?: number;
  yellowCards?: number;
  redCards?: number;
  minutesPlayed: number;
  // 篮球统计
  points?: number;
  rebounds?: number;
  steals?: number;
  blocks?: number;
  // 美式足球统计
  touchdowns?: number;
  yards?: number;
  receivingYards?: number;
  rushingYards?: number;
  completions?: number;
  attempts?: number;
  completionPercentage?: number;
  quarterbackRating?: number;
  interceptions?: number;
  sacks?: number;
  fumbles?: number;
  receptions?: number;
  passingYards?: number;
  [key: string]: number | string | undefined;
}

// 球队统计类型定义
export interface TeamStats {
  teamId: string;
  season: string;
  league: string;
  // 基础统计
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  position: number;
  // 进攻统计
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  // 详细统计
  homeRecord: {
    played?: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor?: number;
    goalsAgainst?: number;
  };
  awayRecord: {
    played?: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor?: number;
    goalsAgainst?: number;
  };
  form: string[]; // 最近5场比赛结果 ['W', 'L', 'D', 'W', 'W']
  averageGoalsPerGame: number;
  averageGoalsConcededPerGame: number;
  cleanSheets: number;
  failedToScore: number;
  totalTeams?: number;
  topScorer?: { playerId: string; name: string; goals: number };
  topAssist?: { playerId: string; name: string; assists: number };
  possessionPercentage?: number;
  passAccuracy?: number;
  shotsPerGame?: number;
  shotsOnTargetPerGame?: number;
  cornersPerGame?: number;
  foulsPerGame?: number;
  yellowCards?: number;
  redCards?: number;
}

// 球队详细信息（包含所有相关数据）
export interface TeamDetails {
  id?: string;
  name?: string;
  shortName?: string;
  logo?: string;
  founded?: number;
  city?: string;
  country?: string;
  stadium?: string;
  capacity?: number;
  website?: string;
  colors?: { primary: string; secondary: string };
  achievements?: Array<{ type: string; count: number }>;
  info: TeamInfo;
  stats: TeamStats;
  players: PlayerInfo[];
  recentMatches: RecentMatch[];
  upcomingMatches: UpcomingMatch[];
  league?: string;
  leagueStanding?: { position: number; points: number; gamesPlayed: number; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number; goalDifference: number };
}

// 最近比赛记录
export interface RecentMatch {
  id: string;
  date: string;
  opponent: {
    id: string;
    name: string;
    logo: string;
  } | string;
  isHome: boolean;
  score: {
    home: number;
    away: number;
  } | string;
  result: 'W' | 'L' | 'D';
  competition: string;
}

// 即将到来的比赛
export interface UpcomingMatch {
  id: string;
  date: string;
  opponent: {
    id: string;
    name: string;
    logo: string;
  } | string;
  isHome: boolean;
  competition: string;
  venue?: string;
  time?: string;
}

// 联赛排名信息
export interface LeagueStanding {
  position: number;
  team: {
    id: string;
    name: string;
    logo: string;
  };
  stats: {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    goalDifference: number;
    points: number;
  };
  form: string[];
}

// NBA 排名数据结构 (来自 leaguestandings)
export interface NBAStanding {
  TeamID: number;
  TeamCity: string;
  TeamName: string;
  Conference: string;
  WINS: number;
  LOSSES: number;
  WinPCT: number;
  PlayoffRank: number;
  Division: string;
  HOME: string;
  ROAD: string;
  L10: string;
  CurrentStreak: number;
  strCurrentStreak: string;
}

// NBA 球队比赛记录 (来自 teamgamelog)
export interface NBATeamGameLog {
  Team_ID: number;
  Game_ID: string;
  GAME_DATE: string;
  MATCHUP: string;
  WL: string;
  W: number;
  L: number;
  W_PCT: number;
  MIN: number;
  PTS: number;
  FGM: number;
  FGA: number;
  FG_PCT: number;
  FG3M: number;
  FG3A: number;
  FG3_PCT: number;
  FTM: number;
  FTA: number;
  FT_PCT: number;
  OREB: number;
  DREB: number;
  REB: number;
  AST: number;
  STL: number;
  BLK: number;
  TOV: number;
  PF: number;
}

// NBA 球队领袖数据
export interface NBATeamLeader {
  points: {
    playerId?: string;
    playerName?: string;
    points: number;
  };
  rebounds: {
    playerId?: string;
    playerName?: string;
    rebounds: number;
  };
  assists: {
    playerId?: string;
    playerName?: string;
    assists: number;
  };
}

// NBA 球队统计信息
export interface NBATeamStats {
  fieldGoalPct: number;
  freeThrowPct: number;
  threePointPct: number;
  assists: number;
  rebounds: number;
  turnovers: number;
}

// NBA 球队各节得分
export interface NBATeamQuarters {
  Q1: number;
  Q2: number;
  Q3: number;
  Q4: number;
  OT1: number;
  OT2: number;
}

// NBA 计分板比赛数据
export interface NBAScoreboardGame {
  gameId: string;
  gameDate?: string;
  gameStatus: string;
  gameStatusId: number;
  gameTimeUTC?: string;
  gameCode?: string;
  season?: string;
  livePeriod: number;
  livePCTime?: string;
  arena?: string;
  broadcast?: {
    national?: string;
    home?: string;
    away?: string;
  };
  homeTeam: {
    teamId?: string;
    teamName: string;
    teamCity?: string;
    teamAbbreviation?: string;
    score: number;
    wins: number;
    losses: number;
    quarters: NBATeamQuarters;
    stats: NBATeamStats;
    leader?: NBATeamLeader;
  };
  awayTeam: {
    teamId?: string;
    teamName: string;
    teamCity?: string;
    teamAbbreviation?: string;
    score: number;
    wins: number;
    losses: number;
    quarters: NBATeamQuarters;
    stats: NBATeamStats;
    leader?: NBATeamLeader;
  };
}

export interface NBAScoreboardResponse {
  games: NBAScoreboardGame[];
  date: string;
}