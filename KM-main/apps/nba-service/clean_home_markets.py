"""
清理数据库中 market 表中队名为 "home" 的比赛及相关订单
"""
import psycopg2
import sys

DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/kmarket"

def clean_home_markets():
    print("=" * 60)
    print("清理队名为 'home' 的市场及相关订单")
    print("=" * 60)
    
    try:
        conn = psycopg2.connect(DATABASE_URL)
        cur = conn.cursor()
        
        # 1. 先查询有哪些 home 市场
        print("\n[1] 查询队名为 'home' 的市场...")
        cur.execute("""
            SELECT id, market_id, title, home_name, away_name, status 
            FROM markets 
            WHERE home_name ILIKE 'home' OR away_name ILIKE 'home'
        """)
        home_markets = cur.fetchall()
        
        if not home_markets:
            print("✅ 没有找到队名为 'home' 的市场，无需清理")
            return
        
        print(f"📋 找到 {len(home_markets)} 个队名为 'home' 的市场:")
        market_ids = []
        for m in home_markets:
            print(f"   - id={m[0]}, market_id={m[1]}, title='{m[2]}', home={m[3]}, away={m[4]}, status={m[5]}")
            market_ids.append(m[0])
        
        # 2. 查询相关订单
        print(f"\n[2] 查询这些市场的相关订单...")
        cur.execute("""
            SELECT id, order_id, user_id, market_id, amount, status 
            FROM orders 
            WHERE market_id = ANY(%s)
        """, (market_ids,))
        related_orders = cur.fetchall()
        
        print(f"📋 找到 {len(related_orders)} 个相关订单:")
        for o in related_orders[:10]:  # 只显示前10个
            print(f"   - id={o[0]}, order_id={o[1]}, user_id={o[2]}, market_id={o[3]}, amount={o[4]}, status={o[5]}")
        if len(related_orders) > 10:
            print(f"   ... 还有 {len(related_orders) - 10} 个订单")
        
        # 3. 确认删除
        print(f"\n即将删除:")
        print(f"   - {len(home_markets)} 个市场")
        print(f"   - {len(related_orders)} 个订单")
        
        confirm = input("\n确认删除? (输入 'yes' 确认): ")
        if confirm.lower() != 'yes':
            print("❌ 取消删除操作")
            return
        
        # 4. 先删除订单（因为有外键约束）
        print(f"\n[3] 删除 {len(related_orders)} 个订单...")
        cur.execute("""
            DELETE FROM orders WHERE market_id = ANY(%s)
        """, (market_ids,))
        deleted_orders = cur.rowcount
        print(f"✅ 已删除 {deleted_orders} 个订单")
        
        # 5. 删除市场
        print(f"\n[4] 删除 {len(home_markets)} 个市场...")
        cur.execute("""
            DELETE FROM markets WHERE id = ANY(%s)
        """, (market_ids,))
        deleted_markets = cur.rowcount
        print(f"✅ 已删除 {deleted_markets} 个市场")
        
        # 6. 提交事务
        conn.commit()
        print("\n" + "=" * 60)
        print("🎉 清理完成!")
        print(f"   - 删除市场: {deleted_markets}")
        print(f"   - 删除订单: {deleted_orders}")
        print("=" * 60)
        
    except Exception as e:
        print(f"❌ 错误: {e}")
        if 'conn' in locals():
            conn.rollback()
        sys.exit(1)
    finally:
        if 'cur' in locals():
            cur.close()
        if 'conn' in locals():
            conn.close()

if __name__ == "__main__":
    clean_home_markets()
