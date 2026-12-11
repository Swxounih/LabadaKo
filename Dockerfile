# LabadaKo — Railway deployment image.
# Multi-stage: build the frontend, then run backend + built SPA in one process.
# Layout is preserved (/app/backend, /app/frontend/dist, /app/database) because
# backend/src/server.js and backend/scripts/* resolve paths via ../../ from backend/.

FROM node:22-alpine AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Backend production dependencies only
COPY backend/package.json backend/package-lock.json ./backend/
RUN npm ci --prefix backend --omit=dev

COPY backend/ ./backend/
COPY database/ ./database/
COPY --from=frontend /build/frontend/dist ./frontend/dist

USER node
WORKDIR /app/backend
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/health" || exit 1
CMD ["node", "src/server.js"]
