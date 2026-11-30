FROM node:24-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_CUEIFY_API_URL=
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY=
ARG BUILD_SHA=unknown
ENV NEXT_PUBLIC_CUEIFY_API_URL=${NEXT_PUBLIC_CUEIFY_API_URL}
ENV NEXT_PUBLIC_VAPID_PUBLIC_KEY=${NEXT_PUBLIC_VAPID_PUBLIC_KEY}
ENV NEXT_PUBLIC_BUILD_SHA=${BUILD_SHA}
RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV CUE_DB_PATH=/app/data/cueify-demo.db
RUN mkdir -p /app/data
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/data ./data
RUN chown -R node:node /app
USER node
EXPOSE 3000
CMD ["node", "server.js"]
