use sqlx::postgres::PgPoolOptions;
use sqlx::Row;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenv::dotenv().ok();
    let url = std::env::var("DATABASE_URL").expect("DATABASE_URL must be set");
    let pool = PgPoolOptions::new().connect(&url).await?;

    let rows = sqlx::query("SELECT version, description, installed_on, success, checksum FROM _sqlx_migrations")
        .fetch_all(&pool)
        .await?;

    println!("Found {} migrations:", rows.len());
    for row in rows {
        let version: i64 = row.get("version");
        let description: String = row.get("description");
        let success: bool = row.get("success");
        let checksum: Vec<u8> = row.get("checksum");
        println!("Version: {}, Description: {}, Success: {}, Checksum: {:?}", version, description, success, checksum);
    }

    Ok(())
}
