import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool
from .config import DATABASE_URL, IS_VERCEL
from .infra.rate_limit import metrics

READ_REPLICA_URL = os.getenv("READ_REPLICA_URL") or DATABASE_URL
IS_SQLITE = DATABASE_URL.startswith("sqlite")

engine_kwargs = {"pool_pre_ping": True}
if IS_SQLITE:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
elif IS_VERCEL:
    # Serverless best practice with Neon pooler: avoid holding idle connections across frozen invocations
    engine_kwargs["poolclass"] = NullPool
    engine_kwargs["connect_args"] = {"connect_timeout": 8}
else:
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10
    engine_kwargs["pool_recycle"] = 300
    engine_kwargs["connect_args"] = {"connect_timeout": 8}

engine = create_engine(DATABASE_URL, **engine_kwargs)
read_engine = (
    engine
    if READ_REPLICA_URL == DATABASE_URL
    else create_engine(READ_REPLICA_URL, **engine_kwargs)
)

if IS_SQLITE:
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
