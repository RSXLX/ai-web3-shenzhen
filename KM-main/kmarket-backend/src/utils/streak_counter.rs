use chrono::{Utc, NaiveDate};
use sqlx::PgPool;
use crate::models::rewards::DailyCheckin;

pub async fn calculate_current_streak(
    db_pool: &PgPool,
    address: &str,
) -> Result<i32, sqlx::Error> {
    // Get all checkins for the user, ordered by date descending
    let checkins = sqlx::query_as::<_, DailyCheckin>(
        "SELECT id, address, date_utc, status, created_at, updated_at
         FROM daily_checkins
         WHERE address = $1
         ORDER BY date_utc DESC"
    )
    .bind(address)
    .fetch_all(db_pool)
    .await?;

    if checkins.is_empty() {
        return Ok(0);
    }

    let today = Utc::now().date_naive();
    let mut expected_date = today;
    let mut streak = 0;

    for checkin in &checkins {
        // If the checkin date matches the expected date (today or consecutive day)
        if checkin.date_utc == expected_date {
            streak += 1;
            // Move to the previous day
            expected_date = expected_date.pred_opt().unwrap_or(expected_date);
        } else {
            // Check if the gap is more than one day, which breaks the streak
            let day_diff = (expected_date - checkin.date_utc).num_days();
            if day_diff > 1 {
                // The streak is broken
                break;
            } else if day_diff == 1 {
                // There's one day without checkin, streak is broken
                break;
            }
        }
    }

    // If the user hasn't checked in today, we need to check if yesterday was a checkin day
    if !checkins.iter().any(|c| c.date_utc == today) {
        // Find yesterday's date
        let yesterday = today.pred_opt().unwrap_or(today);
        // Check if yesterday was checked in but not today
        let yesterday_checkin = sqlx::query_as::<_, DailyCheckin>(
            "SELECT id, address, date_utc, status, created_at, updated_at
             FROM daily_checkins
             WHERE address = $1 AND date_utc = $2"
        )
        .bind(address)
        .bind(yesterday)
        .fetch_optional(db_pool)
        .await?;

        if yesterday_checkin.is_none() {
            // If yesterday was also not checked in, the streak breaks
            // If yesterday was checked in, streak continues but today hasn't been checked yet
        }
    }

    Ok(streak)
}

pub async fn get_streak_bonus_multiplier(
    current_streak: i32,
) -> f64 {
    // Define streak thresholds and bonus multipliers
    match current_streak {
        0..=1 => 1.0,   // No bonus for 0-1 days
        2..=6 => 1.0,   // No bonus for 2-6 days
        7 => 1.2,       // 20% bonus for 7-day streak
        8..=13 => 1.2,  // 20% bonus for 8-13 days
        14 => 1.5,      // 50% bonus for 14-day streak
        15..=29 => 1.5, // 50% bonus for 15-29 days
        30 => 2.0,      // 100% bonus (double) for 30-day streak
        _ => 2.0,       // Maximum bonus for 30+ days
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_streak_multiplier() {
        assert_eq!(get_streak_bonus_multiplier(0), 1.0);
        assert_eq!(get_streak_bonus_multiplier(5), 1.0);
        assert_eq!(get_streak_bonus_multiplier(7), 1.2);
        assert_eq!(get_streak_bonus_multiplier(10), 1.2);
        assert_eq!(get_streak_bonus_multiplier(14), 1.5);
        assert_eq!(get_streak_bonus_multiplier(25), 1.5);
        assert_eq!(get_streak_bonus_multiplier(30), 2.0);
        assert_eq!(get_streak_bonus_multiplier(50), 2.0);
    }
}