import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from db.database import init_db
from services.models import models_ready, start_loading
from routes.analyze import router as analyze_router
from routes.history import router as history_router
from routes.github import router as github_router
from utils.github import GitHubError

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_loading()
    try:
        init_db()
    except SQLAlchemyError:
        # Keep serving /predict even if the database is unreachable at startup.
        logger.exception("Database initialization failed; analyses will not be saved")
    yield


app = FastAPI(lifespan=lifespan)

# CORS

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes

app.include_router(analyze_router)
app.include_router(history_router)
app.include_router(github_router)


@app.exception_handler(GitHubError)
async def github_error_handler(request: Request, exc: GitHubError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

@app.get("/")
def home():
    return {
        "message": "GitHub PR Analyzer API Running",
        "models_ready": models_ready(),
    }