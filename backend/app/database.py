from contextlib import contextmanager
from typing import Iterator
import os
import certifi

ssl_kwargs = {}
if os.getenv("DB_SSL", "false").lower() in ("true", "1", "yes"):
    ssl_kwargs["ssl"] = {"ca": certifi.where()}
import pymysql
from pymysql.connections import Connection
from pymysql.cursors import DictCursor

from app.config import DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT, DB_USER


def get_connection() -> Connection:
    return pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=False,
    )


@contextmanager
def db_transaction() -> Iterator[tuple[Connection, DictCursor]]:
    conn = get_connection()
    cur = conn.cursor()
    try:
        yield conn, cur
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()
        conn.close()


@contextmanager
def db_cursor() -> Iterator[DictCursor]:
    conn = get_connection()
    cur = conn.cursor()
    try:
        yield cur
    finally:
        cur.close()
        conn.close()
