import psycopg2
conn = psycopg2.connect('postgresql://postgres:postgres@localhost:5432/kmarket')
cur = conn.cursor()
cur.execute("SELECT unnest(enum_range(NULL::order_status))")
print("order_status 枚举值:")
for row in cur.fetchall():
    print(f"  - {row[0]}")
