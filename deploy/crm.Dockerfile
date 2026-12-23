FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY shared/cookie-notice/ /shared/cookie-notice/
COPY frontend/package*.json frontend/.npmrc ./
RUN npm ci
COPY frontend/ .
ARG VITE_LEGAL_URL=https://element-edu.ru/legal
ENV VITE_LEGAL_URL=${VITE_LEGAL_URL}
RUN npm run build

FROM nginx:alpine
COPY deploy/crm-nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
