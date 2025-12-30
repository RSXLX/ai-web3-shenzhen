import json
from datetime import datetime, timedelta

# Mock data for testing when NBA API is unavailable
def create_mock_scoreboard_data():
    """Create mock scoreboard data for testing"""
    mock_games = [
        {
            "gameId": "0022400001",
            "gameDate": "2024-12-13",
            "gameStatus": "Final",
            "gameStatusId": 3,
            "gameTimeUTC": "2024-12-13T19:00:00Z",
            "gameCode": "2024/12/13/NYK/GSW",
            "season": "2024",
            "livePeriod": 4,
            "livePCTime": "48:00",
            "arena": "Madison Square Garden",
            "broadcast": {
                "national": "ESPN",
                "home": "MSG",
                "away": "NBCSBA"
            },
            "homeTeam": {
                "teamId": "1610612740",
                "teamName": "Golden State Warriors",
                "teamCity": "Golden State",
                "teamAbbreviation": "GSW",
                "score": 118,
                "wins": 15,
                "losses": 10,
                "quarters": {
                    "Q1": 28,
                    "Q2": 31,
                    "Q3": 32,
                    "Q4": 27,
                    "OT1": 0,
                    "OT2": 0
                },
                "stats": {
                    "fieldGoalPct": 0.482,
                    "freeThrowPct": 0.833,
                    "threePointPct": 0.389,
                    "assists": 28,
                    "rebounds": 42,
                    "turnovers": 12
                },
                "leader": {
                    "points": {
                        "playerId": "203110",
                        "playerName": "Stephen Curry",
                        "points": 32
                    },
                    "rebounds": {
                        "playerId": "203110",
                        "playerName": "Draymond Green",
                        "rebounds": 11
                    },
                    "assists": {
                        "playerId": "203110",
                        "playerName": "Stephen Curry",
                        "assists": 8
                    }
                }
            },
            "awayTeam": {
                "teamId": "1610612752",
                "teamName": "New York Knicks",
                "teamCity": "New York",
                "teamAbbreviation": "NYK",
                "score": 112,
                "wins": 18,
                "losses": 7,
                "quarters": {
                    "Q1": 25,
                    "Q2": 28,
                    "Q3": 30,
                    "Q4": 29,
                    "OT1": 0,
                    "OT2": 0
                },
                "stats": {
                    "fieldGoalPct": 0.456,
                    "freeThrowPct": 0.789,
                    "threePointPct": 0.351,
                    "assists": 24,
                    "rebounds": 38,
                    "turnovers": 14
                },
                "leader": {
                    "points": {
                        "playerId": "202691",
                        "playerName": "Jalen Brunson",
                        "points": 28
                    },
                    "rebounds": {
                        "playerId": "203110",
                        "playerName": "Julius Randle",
                        "rebounds": 9
                    },
                    "assists": {
                        "playerId": "203110",
                        "playerName": "Jalen Brunson",
                        "assists": 7
                    }
                }
            }
        },
        {
            "gameId": "0022400002",
            "gameDate": "2024-12-13",
            "gameStatus": "In Progress",
            "gameStatusId": 2,
            "gameTimeUTC": "2024-12-13T21:30:00Z",
            "gameCode": "2024/12/13/LAL/BOS",
            "season": "2024",
            "livePeriod": 3,
            "livePCTime": "6:24",
            "arena": "TD Garden",
            "broadcast": {
                "national": "TNT",
                "home": "NBCSB",
                "away": "Spectrum"
            },
            "homeTeam": {
                "teamId": "1610612738",
                "teamName": "Boston Celtics",
                "teamCity": "Boston",
                "teamAbbreviation": "BOS",
                "score": 78,
                "wins": 20,
                "losses": 5,
                "quarters": {
                    "Q1": 24,
                    "Q2": 28,
                    "Q3": 26,
                    "Q4": 0,
                    "OT1": 0,
                    "OT2": 0
                },
                "stats": {
                    "fieldGoalPct": 0.492,
                    "freeThrowPct": 0.818,
                    "threePointPct": 0.412,
                    "assists": 22,
                    "rebounds": 35,
                    "turnovers": 8
                },
                "leader": {
                    "points": {
                        "playerId": "203954",
                        "playerName": "Jayson Tatum",
                        "points": 24
                    },
                    "rebounds": {
                        "playerId": "203110",
                        "playerName": "Jayson Tatum",
                        "rebounds": 8
                    },
                    "assists": {
                        "playerId": "203110",
                        "playerName": "Jaylen Brown",
                        "assists": 6
                    }
                }
            },
            "awayTeam": {
                "teamId": "1610612747",
                "teamName": "Los Angeles Lakers",
                "teamCity": "Los Angeles",
                "teamAbbreviation": "LAL",
                "score": 72,
                "wins": 16,
                "losses": 9,
                "quarters": {
                    "Q1": 22,
                    "Q2": 25,
                    "Q3": 25,
                    "Q4": 0,
                    "OT1": 0,
                    "OT2": 0
                },
                "stats": {
                    "fieldGoalPct": 0.468,
                    "freeThrowPct": 0.795,
                    "threePointPct": 0.378,
                    "assists": 19,
                    "rebounds": 32,
                    "turnovers": 11
                },
                "leader": {
                    "points": {
                        "playerId": "2544",
                        "playerName": "LeBron James",
                        "points": 21
                    },
                    "rebounds": {
                        "playerId": "203110",
                        "playerName": "Anthony Davis",
                        "rebounds": 10
                    },
                    "assists": {
                        "playerId": "203110",
                        "playerName": "LeBron James",
                        "assists": 8
                    }
                }
            }
        },
        {
            "gameId": "0022400003",
            "gameDate": "2024-12-13",
            "gameStatus": "Scheduled",
            "gameStatusId": 1,
            "gameTimeUTC": "2024-12-14T01:00:00Z",
            "gameCode": "2024/12/13/MIA/CHI",
            "season": "2024",
            "livePeriod": 0,
            "livePCTime": "",
            "arena": "United Center",
            "broadcast": {
                "national": "NBA TV",
                "home": "NBCSCH",
                "away": "Bally Sports"
            },
            "homeTeam": {
                "teamId": "1610612741",
                "teamName": "Chicago Bulls",
                "teamCity": "Chicago",
                "teamAbbreviation": "CHI",
                "score": 0,
                "wins": 12,
                "losses": 13,
                "quarters": {
                    "Q1": 0,
                    "Q2": 0,
                    "Q3": 0,
                    "Q4": 0,
                    "OT1": 0,
                    "OT2": 0
                },
                "stats": {
                    "fieldGoalPct": 0.0,
                    "freeThrowPct": 0.0,
                    "threePointPct": 0.0,
                    "assists": 0,
                    "rebounds": 0,
                    "turnovers": 0
                }
            },
            "awayTeam": {
                "teamId": "1610612748",
                "teamName": "Miami Heat",
                "teamCity": "Miami",
                "teamAbbreviation": "MIA",
                "score": 0,
                "wins": 14,
                "losses": 11,
                "quarters": {
                    "Q1": 0,
                    "Q2": 0,
                    "Q3": 0,
                    "Q4": 0,
                    "OT1": 0,
                    "OT2": 0
                },
                "stats": {
                    "fieldGoalPct": 0.0,
                    "freeThrowPct": 0.0,
                    "threePointPct": 0.0,
                    "assists": 0,
                    "rebounds": 0,
                    "turnovers": 0
                }
            }
        }
    ]
    
    return {
        "games": mock_games,
        "date": "2024-12-13"
    }

if __name__ == "__main__":
    # Test mock data
    data = create_mock_scoreboard_data()
    print(json.dumps(data, indent=2))