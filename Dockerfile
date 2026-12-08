FROM node:22-bookworm-slim AS web
WORKDIR /build/admin
COPY frontend-web/package*.json ./
RUN npm ci
COPY frontend-web/ ./
RUN VITE_BASE_PATH=/admin/ npm run build

FROM node:22-bookworm-slim AS mobile
WORKDIR /build/mobile
COPY frontend-mobile/package*.json ./
RUN npm ci
COPY frontend-mobile/ ./
RUN EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1 CI=1 BREATHDX_WEB_BASE_PATH=/mobile EXPO_PUBLIC_API_URL=same-origin npx expo export --platform web --output-dir dist

FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/*.py ./
COPY backend/models/glucose_svr.pkl ./models/glucose_svr.pkl
COPY --from=web /build/admin/dist /app/static/admin
COPY --from=mobile /build/mobile/dist /app/static/mobile
COPY landing/ /app/static/landing/
CMD ["sh", "-c", "exec uvicorn railway_app:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
