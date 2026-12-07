# Daywork.uz web app -> static files served by nginx.
# Build from the repository root:  docker build -f deploy/Dockerfile -t daywork-web .
FROM node:22-alpine AS build
WORKDIR /app
COPY daywork-uz/package*.json ./
RUN npm ci
COPY daywork-uz/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
