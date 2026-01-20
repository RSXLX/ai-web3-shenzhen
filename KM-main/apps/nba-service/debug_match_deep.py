"""
深度调试: 比较 NBA API 和 TheRundown 返回的比赛数据
"""
import os
import logging
from dotenv import load_dotenv

logging.basicConfig(level=logging.DEBUG, format='%(levelname)s - %(message)s')
load_dotenv()

def main():
    print("=" * 70)
    print("深度对比: NBA API Games vs TheRundown Events")
    print("=" * 70)
    
    # 1. 获取 NBA API 数据 (try_scoreboard_enhanced)
    from app import try_scoreboard_enhanced, LiveSyncService
    
    nba_games = try_scoreboard_enhanced()
    print(f"\n=== NBA API 返回的比赛 ({len(nba_games)} 场) ===")
    
    for g in nba_games[:5]:  # 只打印前5场
        home = g.get('homeTeam', {})
        away = g.get('awayTeam', {})
        print(f"  ID: {g.get('gameId')}")
        print(f"  {home.get('teamCity', '')} {home.get('teamName', '')} vs {away.get('teamCity', '')} {away.get('teamName', '')}")
        print(f"  Home ID: {home.get('teamId')}, Away ID: {away.get('teamId')}")
        print()
    
    # 2. 获取 TheRundown 数据
    from therundown_client import TheRundownClient, normalize_therundown_events
    from app import get_nba_fetch_dates
    
    client = TheRundownClient()
    dates = get_nba_fetch_dates()
    
    all_events = []
    for d in dates:
        events = client.get_events(date=d) or []
        all_events.extend(events)
    
    tr_games = normalize_therundown_events(all_events)
    print(f"\n=== TheRundown 返回的比赛 ({len(tr_games)} 场) ===")
    
    for g in tr_games[:5]:
        print(f"  Event ID: {g.get('gameId')[:20]}...")
        print(f"  {g.get('homeName')} vs {g.get('awayName')}")
        print(f"  Home ID: {g.get('homeId')}, Away ID: {g.get('awayId')}")
        print(f"  Odds: H={g.get('odds', {}).get('home', 0):.2f} A={g.get('odds', {}).get('away', 0):.2f}")
        print()
    
    # 3. 模拟匹配过程
    print("\n=== 模拟匹配过程 ===")
    
    # 模拟 LiveSyncService 的 _fetch_therundown_odds
    sync_service = LiveSyncService()
    odds_map = sync_service._fetch_therundown_odds()
    
    print(f"赔率映射表 ({len(odds_map)} 场):")
    for k, v in list(odds_map.items())[:5]:
        print(f"  Key: {k[:20]}... -> {v.get('homeName')} vs {v.get('awayName')} H:{v.get('home'):.2f}")
    
    # 4. 进行匹配测试
    print("\n=== 逐场匹配测试 ===")
    matched_count = 0
    unmatched_games = []
    
    for game in nba_games:
        gid = game.get('gameId')
        home = game.get('homeTeam', {})
        away = game.get('awayTeam', {})
        
        # 步骤1: 直接用 gameId 匹配
        game_odds = odds_map.get(gid)
        match_method = "直接ID匹配"
        
        # 步骤2: 如果直接匹配失败，尝试球队名称匹配
        if not game_odds:
            home_name = home.get('teamName', '').lower()
            away_name = away.get('teamName', '').lower()
            home_city = home.get('teamCity', '').lower()
            away_city = away.get('teamCity', '').lower()
            nba_home_id = str(home.get('teamId'))
            nba_away_id = str(away.get('teamId'))
            
            for oid, odds_info in odds_map.items():
                if isinstance(odds_info, dict) and odds_info.get('source') == 'therundown':
                    tr_home = odds_info.get('homeName', '').lower().strip()
                    tr_away = odds_info.get('awayName', '').lower().strip()
                    
                    # 使用数据库映射解析球队ID
                    tr_home_id = sync_service._resolve_team_id(tr_home)
                    tr_away_id = sync_service._resolve_team_id(tr_away)
                    
                    # ID匹配
                    id_match = (tr_home_id == nba_home_id) and (tr_away_id == nba_away_id)
                    
                    if id_match:
                        game_odds = odds_info
                        match_method = f"ID映射匹配 (TR:{tr_home}/{tr_away} -> DB:{tr_home_id}/{tr_away_id})"
                        break
                    
                    # 字符串模糊匹配
                    home_match = (home_name in tr_home) or (tr_home in home_name) or \
                                 (home_city and ((home_city in tr_home) or (tr_home in home_city)))
                    away_match = (away_name in tr_away) or (tr_away in away_name) or \
                                 (away_city and ((away_city in tr_away) or (tr_away in away_city)))
                    
                    if home_match and away_match:
                        game_odds = odds_info
                        match_method = f"字符串模糊匹配 (TR:{tr_home}/{tr_away})"
                        break
        
        if game_odds:
            matched_count += 1
            print(f"✅ 匹配成功: {home.get('teamCity')} {home.get('teamName')} vs {away.get('teamCity')} {away.get('teamName')}")
            print(f"   方法: {match_method}")
            print(f"   赔率: H={game_odds.get('home', 0):.2f} A={game_odds.get('away', 0):.2f}")
        else:
            unmatched_games.append(game)
            print(f"❌ 匹配失败: {home.get('teamCity')} {home.get('teamName')} vs {away.get('teamCity')} {away.get('teamName')}")
            print(f"   NBA ID: {gid}, Home Team ID: {home.get('teamId')}, Away Team ID: {away.get('teamId')}")
    
    print(f"\n=== 匹配结果汇总 ===")
    print(f"成功: {matched_count}/{len(nba_games)}")
    print(f"失败: {len(unmatched_games)}/{len(nba_games)}")
    
    if unmatched_games:
        print("\n未匹配的比赛详情:")
        for ug in unmatched_games:
            home = ug.get('homeTeam', {})
            away = ug.get('awayTeam', {})
            print(f"  - {home.get('teamCity')} {home.get('teamName')} vs {away.get('teamCity')} {away.get('teamName')}")
            print(f"    NBA Team IDs: Home={home.get('teamId')}, Away={away.get('teamId')}")

if __name__ == '__main__':
    main()
