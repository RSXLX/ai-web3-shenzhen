$env:ONCHAIN_ETH_ENABLED = "false"
$env:ADMIN_JWT_EMAIL = "admin@kmarket.local"
$env:ADMIN_JWT_SECRET = "dev_admin_secret"
$env:SERVER_ADDR = "127.0.0.1:8080"
cargo test --test settlement_flow -- --nocapture