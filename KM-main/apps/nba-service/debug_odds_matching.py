"""
调试赔率匹配问题的脚本
1. 打印 TheRundown 返回的球队名称
2. 打印数据库中的球队映射
3. 分析匹配失败的原因
"""
import os
import psycopg2
from dotenv import load_dotenv
import logging

logging.basicConfig(level=logging.INFO)
load_dotenv()

def get_db_teams():
    """获取数据库中的所有球队"""
    db_url = os.environ.get('DATABASE_URL')
    if not db_url:
        print("❌ DATABASE_URL not set")
        return []
    
    conn = psycopg2.connect(db_url)
    cur = conn.cursor()
    cur.execute("SELECT team_id, full_name, abbreviation, city FROM nba_teams ORDER BY team_id")
    rows = cur.fetchall()
    conn.close()
    return rows

def get_therundown_teams():
    """获取 TheRundown 返回的球队名称"""
    from therundown_client import TheRundownClient, normalize_therundown_events
    from app import get_nba_fetch_dates
    
    client = TheRundownClient()
    dates = get_nba_fetch_dates()
    
    all_events = []
    for d in dates:
        events = client.get_events(date=d) or []
        all_events.extend(events)
    
    print(f"\n=== TheRundown 返回的原始数据 ===")
    print(f"日期: {dates}")
    print(f"总事件数: {len(all_events)}")
    
    teams_info = []
    for event in all_events:
        teams = event.get('teams_normalized', event.get('teams', []))
        if len(teams) >= 2:
            home = next((t for t in teams if t.get('is_home')), {})
            away = next((t for t in teams if t.get('is_away')), {})
            teams_info.append({
                'event_id': event.get('event_id', '')[:16],
                'home_name': home.get('name'),
                'away_name': away.get('name'),
                'home_id': home.get('team_id'),
                'away_id': away.get('team_id'),
                'home_mascot': home.get('mascot'),
                'away_mascot': away.get('mascot'),
            })
    
    return teams_info, all_events

def main():
    print("=" * 60)
    print("赔率匹配调试工具")
    print("=" * 60)
    
    # 获取数据库球队
    print("\n=== 数据库中的 NBA 球队 ===")
    db_teams = get_db_teams()
    
    if not db_teams:
        print("⚠️ 无法获取数据库球队数据")
    else:
        print(f"共 {len(db_teams)} 支球队:")
        for team_id, full_name, abbr, city in db_teams:
            print(f"  ID: {team_id:10} | {city:15} | {abbr:4} | {full_name}")
    
    # 获取 TheRundown 球队
    print("\n=== TheRundown API 返回的球队 ===")
    tr_teams, raw_events = get_therundown_teams()
    
    if not tr_teams:
        print("⚠️ 无法获取 TheRundown 数据")
    else:
        print(f"共 {len(tr_teams)} 场比赛:")
        for t in tr_teams:
            print(f"  {t['event_id']}... | {t['home_name']:15} (ID:{t['home_id']}) vs {t['away_name']:15} (ID:{t['away_id']})")
            if t['home_mascot']:
                print(f"              | Mascot: {t['home_mascot']} vs {t['away_mascot']}")
    
    # 打印第一个事件的完整 teams_normalized 结构
    if raw_events:
        print("\n=== 第一个事件的完整 teams_normalized 结构 ===")
        first_event = raw_events[0]
        teams = first_event.get('teams_normalized', first_event.get('teams', []))
        for i, team in enumerate(teams):
            print(f"\n  Team {i + 1}:")
            for key, value in team.items():
                print(f"    {key}: {value}")
    
    # 建立匹配建议
    if db_teams and tr_teams:
        print("\n=== 匹配分析 ===")
        
        # 建立数据库映射表
        db_map_by_city = {}
        db_map_by_name = {}
        db_map_by_id = {}
        
        for team_id, full_name, abbr, city in db_teams:
            city_lower = city.lower().strip()
            # 提取球队名 (full_name - city)
            team_name = full_name.replace(city, '').strip().lower()
            
            db_map_by_city[city_lower] = team_id
            db_map_by_name[team_name] = team_id
            db_map_by_id[str(team_id)] = (city, team_name, full_name)
            
            # 特殊处理: LA 有两支球队
            if 'los angeles' in city_lower:
                db_map_by_city['la'] = team_id  # 这会被覆盖，需要特殊处理
        
        print(f"数据库城市映射: {len(db_map_by_city)} 条")
        print(f"数据库球队名映射: {len(db_map_by_name)} 条")
        
        # 尝试匹配
        matched = 0
        unmatched = []
        
        for t in tr_teams:
            home_name = (t['home_name'] or '').lower().strip()
            away_name = (t['away_name'] or '').lower().strip()
            
            # 尝试匹配
            home_matched = home_name in db_map_by_city or home_name in db_map_by_name
            away_matched = away_name in db_map_by_city or away_name in db_map_by_name
            
            if home_matched and away_matched:
                matched += 1
            else:
                unmatched.append({
                    'home': home_name,
                    'away': away_name,
                    'home_ok': home_matched,
                    'away_ok': away_matched
                })
        
        print(f"\n匹配成功: {matched}/{len(tr_teams)} 场")
        
        if unmatched:
            print(f"\n⚠️ 匹配失败的比赛:")
            for u in unmatched:
                home_status = "✅" if u['home_ok'] else "❌"
                away_status = "✅" if u['away_ok'] else "❌"
                print(f"  {home_status} {u['home']:15} vs {away_status} {u['away']}")

if __name__ == '__main__':
    main()
