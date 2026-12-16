# Build context: Buy_Web (Coolify Base Directory: /).
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@10.15.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Public browser setting, supplied by Coolify as a build variable.
ARG VITE_API_BASE_URL
ARG VITE_POSTHOG_KEY=""
ARG VITE_POSTHOG_HOST="/ingest"
ARG VITE_POSTHOG_UI_HOST="https://us.posthog.com"
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_POSTHOG_KEY=${VITE_POSTHOG_KEY}
ENV VITE_POSTHOG_HOST=${VITE_POSTHOG_HOST}
ENV VITE_POSTHOG_UI_HOST=${VITE_POSTHOG_UI_HOST}
RUN test -n "$VITE_API_BASE_URL" || (echo 'VITE_API_BASE_URL is required at build time' >&2; exit 1)
RUN pnpm run build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
