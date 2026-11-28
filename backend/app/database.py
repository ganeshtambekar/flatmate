import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker
from .config import DATABASE_URL
from .infra.rate_limit import metrics

READ_REPLICA_URL = os.getenv("READ_REPLICA_URL", DATABASE_URL)

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
read_engine = (
    engine
    if READ_REPLICA_URL == DATABASE_URL
    else create_engine(READ_REPLICA_URL, connect_args=connect_args, pool_pre_ping=True)
)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
ReadSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=read_engine)
Base = declarative_base()


def get_db():
    """Primary Read/Write database session."""
    metrics.record_db_op("primary")
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_read_db():
    """Read-Replica database session for horizontal read scaling."""
    metrics.record_db_op("replica")
    db = ReadSessionLocal()
    try:
        yield db
    finally:
        db.close()
