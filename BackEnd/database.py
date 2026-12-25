from contextlib import contextmanager


class Database:
    """Thread-safe MySQL connection-pooled database wrapper for OrbitGuard AI.

    Uses mysql.connector.pooling.MySQLConnectionPool so concurrent Flask
    requests never share the same MySQL socket (preventing error 2013:
    'Lost connection to MySQL server during query').
    """

    def __init__(self, config, pool_size=10):
        self.kind = "mysql"
        self.config = config
        self.pool_size = pool_size
        self.mysql = None
        self.pool = None
        self._init_pool()

    def _init_pool(self):
        try:
            import mysql.connector
            from mysql.connector import pooling
        except ImportError as exc:
            raise RuntimeError(
                "mysql-connector-python is required. Install it with: pip install mysql-connector-python"
            ) from exc

        self.mysql = mysql.connector

        try:
            # Ensure the target database exists before initializing the pool
            bootstrap_conn = mysql.connector.connect(
                host=self.config.MYSQL_HOST,
                port=self.config.MYSQL_PORT,
                user=self.config.MYSQL_USER,
                password=self.config.MYSQL_PASSWORD,
                charset="utf8mb4",
                connection_timeout=10,
            )
            cur = bootstrap_conn.cursor()
            cur.execute(
                f"CREATE DATABASE IF NOT EXISTS `{self.config.MYSQL_DATABASE}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
            cur.close()
            bootstrap_conn.close()

            self.pool = pooling.MySQLConnectionPool(
                pool_name="orbitguard_pool",
                pool_size=self.pool_size,
                pool_reset_session=True,
                host=self.config.MYSQL_HOST,
                port=self.config.MYSQL_PORT,
                user=self.config.MYSQL_USER,
                password=self.config.MYSQL_PASSWORD,
                database=self.config.MYSQL_DATABASE,
                charset="utf8mb4",
                connection_timeout=10,
                autocommit=False,
            )
        except Exception as exc:
            raise RuntimeError(
                f"MySQL connection failed ({self.config.MYSQL_USER}@{self.config.MYSQL_HOST}:"
                f"{self.config.MYSQL_PORT}/{self.config.MYSQL_DATABASE}): {exc}. "
                "Verify MySQL is running and check BackEnd/.env."
            ) from exc

    def _get_connection(self):
        if self.pool is None:
            self._init_pool()
        conn = self.pool.get_connection()
        if not conn.is_connected():
            conn.reconnect(attempts=2, delay=0.5)
        return conn

    def is_connected(self):
        conn = None
        try:
            conn = self._get_connection()
            cur = conn.cursor()
            cur.execute("SELECT 1")
            cur.fetchone()
            cur.close()
            return True
        except Exception:
            return False
        finally:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass

    @contextmanager
    def cursor(self):
        conn = self._get_connection()
        cur = conn.cursor(dictionary=True)
        try:
            yield cur
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            cur.close()
            conn.close()

    def placeholder(self):
        return "%s"

    def execute(self, query, params=None, fetch=False, fetchone=False):
        last_err = None
        for attempt in range(2):
            conn = None
            cur = None
            try:
                conn = self._get_connection()
                cur = conn.cursor(dictionary=True)
                cur.execute(query, params or ())
                if fetchone:
                    row = cur.fetchone()
                    return dict(row) if row else None
                if fetch:
                    rows = cur.fetchall()
                    return [dict(row) for row in rows]
                conn.commit()
                return cur.lastrowid
            except self.mysql.errors.OperationalError as err:
                last_err = err
                if err.errno in (2006, 2013) and attempt == 0:
                    continue
                raise
            except self.mysql.errors.InterfaceError as err:
                last_err = err
                if attempt == 0:
                    continue
                raise
            finally:
                if cur is not None:
                    try:
                        cur.close()
                    except Exception:
                        pass
                if conn is not None:
                    try:
                        conn.close()
                    except Exception:
                        pass
        raise last_err

    def executemany(self, query, rows):
        if not rows:
            return 0
        conn = None
        cur = None
        try:
            conn = self._get_connection()
            cur = conn.cursor()
            cur.executemany(query, rows)
            conn.commit()
            return cur.rowcount
        except Exception:
            if conn is not None:
                try:
                    conn.rollback()
                except Exception:
                    pass
            raise
        finally:
            if cur is not None:
                try:
                    cur.close()
                except Exception:
                    pass
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass

    def close(self):
        self.pool = None
