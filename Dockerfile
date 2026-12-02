FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY server/opportunities.js server/opportunity-search.js ./server/
RUN npm run build
RUN npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/app/data
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates && rm -rf /var/lib/apt/lists/* \
  && mkdir /app/data && chown node:node /app/data
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY package.json ./
COPY server ./server
COPY scripts/docker-entrypoint.sh /usr/local/bin/radar-entrypoint
USER node
EXPOSE 3000
ENTRYPOINT ["/bin/sh", "/usr/local/bin/radar-entrypoint"]
CMD ["node", "server/index.js"]
