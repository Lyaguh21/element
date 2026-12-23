FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY shared/cookie-notice/ /shared/cookie-notice/
COPY landing/package.json landing/package-lock.json landing/.npmrc ./
RUN npm ci

COPY landing/ ./
ARG NEXT_PUBLIC_BASE_PATH=/element
ARG ELEMENT_OPERATOR_NAME
ARG ELEMENT_OPERATOR_INN
ARG ELEMENT_OPERATOR_REGISTRATION
ARG ELEMENT_OPERATOR_ADDRESS
ARG ELEMENT_PRIVACY_EMAIL
ENV NEXT_PUBLIC_BASE_PATH=${NEXT_PUBLIC_BASE_PATH} \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM debian:bookworm-slim
COPY --from=build /app/out/ /site/
