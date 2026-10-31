# Stage 1: Build Frontend (Vite + React)
FROM node:22-alpine AS frontend-builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Python Backend (BFF + Telegram Bot)
FROM python:3.12-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend code
COPY backend/ /app/
# Copy static frontend bundle
COPY --from=frontend-builder /app/dist /app/static

ENV PYTHONPATH=/app
ENV ADMIN_DB_PATH=/app/data/admin.db

EXPOSE 8000
CMD ["uvicorn", "admin.main:app", "--host", "0.0.0.0", "--port", "8000"]
