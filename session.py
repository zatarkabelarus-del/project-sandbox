from collections.abc import AsyncGenerator
from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from core.config import get_settings


class Base(DeclarativeBase):
    """Базовый класс для всех ORM-моделей платформы."""
    pass


def _build_engine() -> AsyncEngine:
    settings = get_settings()
    url = settings.database_url
    is_sqlite = url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    engine_kwargs: dict = {"echo": False, "connect_args": connect_args}
    if not is_sqlite:
        engine_kwargs["pool_size"] = 10
        engine_kwargs["max_overflow"] = 20
    return create_async_engine(url, **engine_kwargs)


engine: AsyncEngine = _build_engine()
AsyncSessionLocal = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False, autoflush=False)


def _apply_safe_schema_migrations(sync_conn) -> None:
    """Безопасное добавление новых колонок в существующие таблицы без потери данных."""
    inspector = inspect(sync_conn)
    existing_tables = set(inspector.get_table_names())
    migrations: list[tuple[str, str, str]] = [
        ("stores", "owner_user_id", "INTEGER"),
        ("pilot_templates", "owner_user_id", "INTEGER"),
        ("batch_jobs", "owner_user_id", "INTEGER"),
        ("user_assets", "owner_user_id", "INTEGER"),
        ("users", "canonical_email", "VARCHAR(255) DEFAULT '' NOT NULL"),
        ("users", "registration_ip", "VARCHAR(64)"),
        ("users", "device_fingerprint", "VARCHAR(128)"),
        ("users", "bonus_granted", "BOOLEAN DEFAULT 0 NOT NULL"),
    ]
    for table_name, col_name, col_ddl in migrations:
        if table_name in existing_tables:
            cols = {c["name"] for c in inspector.get_columns(table_name)}
            if col_name not in cols:
                sync_conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))


async def init_db() -> None:
    from database import models  # noqa: F401
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(_apply_safe_schema_migrations)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
