// New API to get user's checkin calendar data for visualization
pub async fn calendar(state: web::Data<AppState>, req: HttpRequest) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    
    let checkins = match rewards_repo::get_checkins_by_address(&state.db_pool, &addr, Some(90)).await {
        Ok(checkins) => checkins,
        Err(e) => {
            return Ok(HttpResponse::InternalServerError().json(
                ApiResponse::<()>::error("database_error", format!("Database error: {}", e))
            ));
        }
    };
    
    // Create a map of date to checkin status
    let mut checkin_map: std::collections::HashMap<String, bool> = std::collections::HashMap::new();
    for checkin in &checkins {
        checkin_map.insert(checkin.date_utc.to_string(), true);
    }

    // Get the current streak
    let current_streak = streak_counter::calculate_current_streak(&state.db_pool, &addr).await
        .unwrap_or(0);

    Ok(HttpResponse::Ok().json(APIResponse::success(serde_json::json!({
        "checkins": checkin_map,
        "currentStreak": current_streak,
        "totalCheckins": checkins.len()
    }))))
}