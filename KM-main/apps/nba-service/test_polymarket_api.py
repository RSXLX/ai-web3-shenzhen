#!/usr/bin/env python3
"""测试 Polymarket API 响应结构"""
import requests
import json

r = requests.get('https://gamma-api.polymarket.com/events', 
    params={'tag_slug': 'nba', 'active': 'true', 'limit': 3}, 
    timeout=10)
    
if r.ok:
    events = r.json()
    print(f'Found {len(events)} events')
    if events:
        e = events[0]
        print(f'\nEvent Title: {e.get("title")}')
        print(f'Event Keys: {list(e.keys())[:10]}')
        markets = e.get('markets', [])
        print(f'\nMarkets count: {len(markets)}')
        if markets:
            m = markets[0]
            print(f'\nMarket Keys: {list(m.keys())}')
            print(f'Question: {m.get("question")}')
            print(f'Outcomes: {m.get("outcomes")}')
            print(f'OutcomePrices: {m.get("outcomePrices")}')
            print(f'GroupItemTitle: {m.get("groupItemTitle")}')
        else:
            # 可能事件本身包含赔率信息
            print('\n事件级别字段:')
            for key in ['outcomes', 'outcomePrices', 'markets', 'tokens']:
                print(f'  {key}: {e.get(key)}')
else:
    print(f'Error: {r.status_code}')
    print(r.text[:500])
