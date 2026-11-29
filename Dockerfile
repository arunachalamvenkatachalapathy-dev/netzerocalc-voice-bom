# Voice-first carbon BOM (NetZeroCalc) - keyless demo build.
# Stage 1: build the static app with bun (same toolchain as the project CI).
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# Stage 2: serve the static build with nginx. No keys, no backend, no env needed.
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
