"""快速测试 TheRundown RapidAPI连接"""
import requests
import json

api_key = "1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee"
url = "https://therundown-therundown-v1.p.rapidapi.com/sports/4/events/2025-12-22"

headers = {
    'x-rapidapi-host': 'therundown-therundown-v1.p.rapidapi.com',
    'x-rapidapi-key': api_key
}

params = {'include': 'scores'}

print("Testing TheRundown RapidAPI...")
print(f"URL: {url}")
print(f"Headers: {headers}")
print(f"Params: {params}\n")

try:
    response = requests.get(url, headers=headers, params=params, timeout=10)
    print(f"Status Code: {response.status_code}")
    print(f"Headers: {dict(response.headers)}\n")
    
    print("Response content (first 500 chars):")
    print(response.text[:500])
    print("\n---")
    
    if response.ok:
        data = response.json()
        print(f"\n✅ Success!")
        print(f"Response keys: {list(data.keys())}")
        if 'events' in data:
            print(f"Events count: {len(data['events'])}")
            if data['events']:
                print(f"\nFirst event sample:")
                print(json.dumps(data['events'][0], indent=2)[:1000])
    else:
        print(f"\n❌ Failed: {response.status_code}")
        print(f"Error: {response.text}")

except Exception as e:
    print(f"\n❌ Exception: {e}")
    import traceback
    traceback.print_exc()
