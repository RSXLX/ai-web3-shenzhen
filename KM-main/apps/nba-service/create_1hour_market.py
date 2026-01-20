
import requests
import time
import json

def start_simulation():
    url = "http://localhost:8080/api/v1/sports/live/sim/start"
    
    # Generate a unique fixture_id to avoid collisions
    fixture_id = int(time.time())
    
    # Duration: 3600 seconds (1 hour)
    payload = {
        "fixture_id": str(fixture_id),
        "duration_secs": 3600,
        "tick_ms": 2000,
        "step_min": 1,
        "step_max": 1,
        "jitter": 1.0
    }
    
    headers = {
        "Content-Type": "application/json"
    }
    
    print(f"Starting simulation via API: {url}")
    print(f"Payload: {json.dumps(payload, indent=2)}")
    
    try:
        response = requests.post(url, json=payload, headers=headers)
        
        if response.status_code == 200:
            print("✅ Simulation started successfully!")
            print(f"Response: {response.text}")
            print(f"\nMarket ID (fixture_id): {fixture_id}")
            print(f"Access URL: http://localhost:5173/sports/{fixture_id}")
        else:
            print(f"❌ Failed to start simulation. Status Code: {response.status_code}")
            print(f"Response: {response.text}")
            
    except requests.exceptions.ConnectionError:
        print("❌ Could not connect to the backend at http://localhost:8080. Is it running?")
    except Exception as e:
        print(f"❌ An error occurred: {e}")

# Detailed investigation in progress for LIMIT_ODDS_TOO_FAR
if __name__ == "__main__":
    start_simulation()
