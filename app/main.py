
from fastapi import FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.database import engine

app = FastAPI(
    title="KodePromo API",
    description="Backend API aplikasi KodePromo Kelompok 8",
    version="1.0.0"
)


@app.get("/")
def home():
    return {
        "message": "Selamat datang di KodePromo API",
        "group": "Kelompok 8"
    }


@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected",
            "service": "kodepromo-api"
        }

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail={
                "status": "unhealthy",
                "database": "disconnected"
            }
        )
