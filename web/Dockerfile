FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
ENV ASTRO_TELEMETRY_DISABLED=1
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
ENV HOST=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
CMD ["node", "dist/server/entry.mjs"]
