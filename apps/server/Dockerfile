# Сборка из корня репозитория:  docker build -f apps/server/Dockerfile -t ck-server .
FROM node:24-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/client/package.json apps/client/
RUN npm ci --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/server apps/server
RUN npx esbuild apps/server/src/main.ts --bundle --platform=node --format=esm --target=node22 \
      --outfile=apps/server/dist/main.js --packages=external \
      --alias:@ck/shared=./packages/shared/src/index.ts

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787
COPY apps/server/package.json ./
RUN npm install --omit=dev --ignore-scripts
COPY --from=build /repo/apps/server/dist ./dist
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 8787
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "dist/main.js"]
