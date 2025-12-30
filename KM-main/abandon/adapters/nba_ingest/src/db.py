import os
import psycopg2
from psycopg2.extras import execute_values
from dotenv import load_dotenv
import logging

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger('DB_Manager')

class DBManager:
    def __init__(self):
        # 尝试加载上层目录的 .env 文件 (假设在 kmarket-backend 根目录)
        load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), '.env'))
        
        self.db_url = os.getenv("DATABASE_URL")
        if not self.db_url:
            raise ValueError("DATABASE_URL not found in environment variables")
        
        self.conn = None

    def connect(self):
        try:
            self.conn = psycopg2.connect(self.db_url)
            logger.info("Connected to PostgreSQL database")
        except Exception as e:
            logger.error(f"Failed to connect to database: {e}")
            raise

    def close(self):
        if self.conn:
            self.conn.close()
            logger.info("Database connection closed")

    def execute_query(self, query, params=None):
        if not self.conn:
            self.connect()
        try:
            with self.conn.cursor() as cur:
                cur.execute(query, params)
                self.conn.commit()
        except Exception as e:
            self.conn.rollback()
            logger.error(f"Error executing query: {e}")
            raise

    def execute_batch(self, query, data):
        if not self.conn:
            self.connect()
        try:
            with self.conn.cursor() as cur:
                execute_values(cur, query, data)
                self.conn.commit()
        except Exception as e:
            self.conn.rollback()
            logger.error(f"Error executing batch: {e}")
            raise
