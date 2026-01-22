#!/usr/bin/env python3
"""检查数据库中赔率数据的状态"""

import os
import psycopg2
from dotenv import load_dotenv

load_dotenv()

def main():
    db_url = os.environ.get('DATABASE_URL')
    if not db_url:
        print("❌ DATABASE_URL not set")
        return
    
    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        
        print("=" * 70)
        print("数据库赔率数据状态检查")
        print("=" * 70)
        
        # 1. 检查 odds_ticks 表总数
        cur.execute("SELECT COUNT(*) FROM odds_ticks")
        total = cur.fetchone()[0]
        print(f"\n1. odds_ticks 表总记录数: {total}")
        
        # 2. 按来源分组统计
        cur.execute("""
            SELECT source, COUNT(*) as cnt 
            FROM odds_ticks 
            GROUP BY source 
            ORDER BY cnt DESC
        """)
        rows = cur.fetchall()
        print(f"\n2. 按数据来源分组:")
        for source, cnt in rows:
            print(f"   - {source or 'NULL'}: {cnt} 条")
        
        # 3. 最近的赔率数据
        cur.execute("""
            SELECT ts, match_id, home_odds, away_odds, source, period
            FROM odds_ticks 
            ORDER BY ts DESC 
            LIMIT 10
        """)
        rows = cur.fetchall()
        print(f"\n3. 最近10条赔率记录:")
        for ts, match_id, home, away, source, period in rows:
            mid_short = match_id[:20] + "..." if len(match_id) > 20 else match_id
            print(f"   {ts} | {mid_short} | H:{home:.2f} A:{away:.2f} | {source} | P:{period}")
        
        # 4. 检查 match_id 格式
        cur.execute("""
            SELECT 
                CASE 
                    WHEN match_id ~ '^[0-9]+$' THEN 'numeric'
                    WHEN match_id ~ '^[a-f0-9-]{36}$' THEN 'uuid'
                    ELSE 'other'
                END as id_type,
                COUNT(*) as cnt
            FROM odds_ticks
            GROUP BY id_type
        """)
        rows = cur.fetchall()
        print(f"\n4. match_id 格式分布:")
        for id_type, cnt in rows:
            print(f"   - {id_type}: {cnt} 条")
        
        # 5. 检查市场表中的 market_id 格式
        cur.execute("""
            SELECT COUNT(*) FROM markets
        """)
        market_count = cur.fetchone()[0]
        print(f"\n5. markets 表记录数: {market_count}")
        
        cur.execute("""
            SELECT market_id, title, status 
            FROM markets 
            ORDER BY created_at DESC 
            LIMIT 5
        """)
        rows = cur.fetchall()
        print(f"   最近5个市场:")
        for mid, title, status in rows:
            print(f"   - {mid} | {title[:30] if title else 'N/A'} | {status}")
        
        # 6. 检查是否存在匹配问题（odds_ticks.match_id vs markets.market_id）
        cur.execute("""
            SELECT COUNT(*) 
            FROM odds_ticks ot
            WHERE NOT EXISTS (
                SELECT 1 FROM markets m 
                WHERE m.market_id::text = ot.match_id
            )
        """)
        orphan_count = cur.fetchone()[0]
        print(f"\n6. 孤立的赔率记录（无对应市场）: {orphan_count} 条")
        
        conn.close()
        print("\n✅ 检查完成")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

if __name__ == '__main__':
    main()
