
# Base image Python
FROM python:3.12-slim AS base

WORKDIR /app

# Instal dependency
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Stage untuk automated testing
FROM base AS test

COPY app/ ./app/
COPY tests/ ./tests/
COPY alembic/ ./alembic/

CMD ["pytest", "-v"]

# Stage untuk aplikasi production
FROM base AS runtime

COPY app/ ./app/
COPY alembic/ ./alembic/
COPY alembic.ini .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
