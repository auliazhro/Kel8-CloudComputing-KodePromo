
from fastapi import FastAPI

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
    return {
        "status": "healthy",
        "application": "KodePromo API"
    }
