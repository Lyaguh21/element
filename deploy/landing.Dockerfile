FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY landing/package*.json ./
RUN npm ci
COPY landing/ .
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_BASE_PATH="" NEXT_PUBLIC_CRM_ORIGIN=https://crm.element-edu.ru
RUN npm run build

FROM nginx:alpine
COPY deploy/landing-nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
