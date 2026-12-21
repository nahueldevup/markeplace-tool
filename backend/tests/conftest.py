from collections.abc import Generator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.main import create_app
from app.models import Base


class FakeSession:
    """Sesión SQLAlchemy simulada para tests sin PostgreSQL."""

    def __init__(self, error: Exception | None = None) -> None:
        self.error = error

    def execute(self, statement: object) -> int:
        if self.error is not None:
            raise self.error
        return 1


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    return Settings(
        database_url="postgresql+psycopg://kova:kova@localhost:5432/kova_test",
        storage_dir=tmp_path / "storage",
        cors_origins="http://localhost:5173",
    )


@pytest.fixture
def client(test_settings: Settings) -> Generator[TestClient]:
    app = create_app(test_settings)
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_db] = lambda: FakeSession()
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def api_settings(tmp_path: Path) -> Settings:
    return Settings(
        database_url="sqlite+pysqlite:///:memory:",
        storage_dir=tmp_path / "storage",
        cors_origins="http://localhost:5173",
        operator_name="Operador de prueba",
    )


@pytest.fixture
def db_engine() -> Generator[Engine]:
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_foreign_keys(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def db_session(db_engine: Engine) -> Generator[Session]:
    factory = sessionmaker(bind=db_engine, autoflush=False, expire_on_commit=False)
    with factory() as session:
        yield session


@pytest.fixture
def db_client(api_settings: Settings, db_engine: Engine) -> Generator[TestClient]:
    factory = sessionmaker(bind=db_engine, autoflush=False, expire_on_commit=False)

    def override_get_db() -> Generator[Session]:
        with factory() as session:
            try:
                yield session
                session.commit()
            except Exception:
                session.rollback()
                raise

    app = create_app(api_settings)
    app.dependency_overrides[get_settings] = lambda: api_settings
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
