"""SQLAlchemy engine + session helpers.

Single Postgres database shared with the Next.js app. We use SQLAlchemy 2.x
declarative style and synchronous sessions; the engine doesn't have
concurrency needs that justify async DB I/O yet.
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from engine.config import get_settings


def _build_engine() -> Engine:
    settings = get_settings()
    # Prisma uses postgresql://; SQLAlchemy with psycopg3 wants postgresql+psycopg://.
    url = settings.database_url
    if url.startswith("postgresql://") and "+psycopg" not in url:
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    return create_engine(url, pool_pre_ping=True, future=True)


engine: Engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, future=True)


@contextmanager
def get_session() -> Iterator[Session]:
    """Context-managed session that commits on success and rolls back on error."""
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
