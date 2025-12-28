use actix_rt;
use futures::future::join_all;
use kmarket_backend::state::AppState;
use kmarket_backend::repository::user_repo::UserRepository;
use sqlx::Row;

#[actix_rt::test]
async fn test_get_or_create_by_address_is_idempotent_and_concurrent_safe() {
    let app = AppState::new().await.unwrap();
    let repo = UserRepository::new(app.db_pool.clone());
    let addr_inputs = vec![
        "0xAaBbCcDdEeFf00112233445566778899AaBbCcDd",
        "0xaabbccddeeff00112233445566778899aabbccdd",
        "0xAABBCCDDEEFF00112233445566778899AABBCCDD",
        "0xaAbBcCdDeEfF00112233445566778899AaBbCcDd",
    ];
    let tasks = addr_inputs.into_iter().map(|a| {
        let r = repo.clone();
        async move { r.get_or_create_by_address(a).await }
    });
    let results = join_all(tasks).await;
    for res in results { assert!(res.is_ok()); }

    let norm = "0xaabbccddeeff00112233445566778899aabbccdd";
    let cnt_row = sqlx::query("SELECT COUNT(*) AS c FROM users WHERE address = $1")
        .bind(norm)
        .fetch_one(&app.db_pool)
        .await
        .unwrap();
    let c: i64 = cnt_row.try_get("c").unwrap();
    assert_eq!(c, 1);
}