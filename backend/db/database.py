import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import DeclarativeBase, sessionmaker

load_dotenv()

DEFAULT_DATABASE_URL = "postgresql+psycopg://riskai:riskai@localhost:5433/riskai"


def _normalize_url(url: str) -> str:
    # Neon / Heroku style URLs use postgres:// or postgresql:// — point them at psycopg 3.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DATABASE_URL = _normalize_url(os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL))

engine = create_engine(DATABASE_URL, pool_pre_ping=True)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


BACKEND_DIR = Path(__file__).resolve().parents[1]
BASELINE_REVISION = "0001"


def alembic_config():
    from alembic.config import Config

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    # ConfigParser treats % as interpolation, so escape it (URL-encoded passwords).
    cfg.set_main_option("sqlalchemy.url", DATABASE_URL.replace("%", "%%"))
    return cfg


def init_db():
    """Bring the database schema up to date by running Alembic migrations."""
    from alembic import command

    cfg = alembic_config()
    inspector = inspect(engine)

    # Tables created before Alembic was added: mark them as the baseline schema.
    if inspector.has_table("pr_analyses") and not inspector.has_table("alembic_version"):
        command.stamp(cfg, BASELINE_REVISION)

    command.upgrade(cfg, "head")
