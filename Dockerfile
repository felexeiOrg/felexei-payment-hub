ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS dev
WORKDIR /app
ENV NODE_ENV=development

ARG APP_NAME

COPY package*.json ./
RUN npm ci

COPY . .

# Used by docker-compose.dev.yml for local development.
# APP_NAME is provided as a build arg in compose.
CMD ["sh", "-c", "npx nest start --watch ${APP_NAME}"]

FROM ${NODE_IMAGE} AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

RUN npx nest build felexei-merchant-onboarding && \
    npx nest build auth-service && \
    npx nest build router-service && \
    npx nest build callback-service && \
    npx nest build jio-payment-service && \
    npx nest build felexei-payment-hub

FROM ${NODE_IMAGE} AS felexei-merchant-onboarding
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist/apps/felexei-merchant-onboarding ./dist/apps/felexei-merchant-onboarding
USER node
CMD ["node", "dist/apps/felexei-merchant-onboarding/main"]

FROM ${NODE_IMAGE} AS auth-service
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist/apps/auth-service ./dist/apps/auth-service
USER node
CMD ["node", "dist/apps/auth-service/main"]

FROM ${NODE_IMAGE} AS router-service
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist/apps/router-service ./dist/apps/router-service
USER node
CMD ["node", "dist/apps/router-service/main"]

FROM ${NODE_IMAGE} AS callback-service
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist/apps/callback-service ./dist/apps/callback-service
USER node
CMD ["node", "dist/apps/callback-service/main"]

FROM ${NODE_IMAGE} AS jio-payment-service
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist/apps/jio-payment-service ./dist/apps/jio-payment-service
USER node
CMD ["node", "dist/apps/jio-payment-service/main"]

FROM ${NODE_IMAGE} AS felexei-payment-hub
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist/apps/felexei-payment-hub ./dist/apps/felexei-payment-hub
USER node
CMD ["node", "dist/apps/felexei-payment-hub/main"]
