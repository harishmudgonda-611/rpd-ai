FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/modules ./modules
COPY --from=build /app/data/schema.sql ./data/schema.sql
# The renderer and asset materializer write under this directory at runtime.
# Keep the app non-root while granting it only the required writable path.
RUN mkdir -p /app/modules/rpd-production/output && chown -R node:node /app/modules/rpd-production/output
EXPOSE 8787
USER node
CMD ["node", "dist/src/server.js"]
