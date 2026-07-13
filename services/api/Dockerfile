FROM node:20-slim
WORKDIR /app

RUN corepack enable

# Limit the pnpm workspace to just what this service needs so install stays small.
COPY pnpm-workspace.yaml ./
RUN printf 'packages:\n  - "packages/types"\n  - "services/api"\n' > pnpm-workspace.yaml

COPY package.json pnpm-lock.yaml* ./
COPY packages/types/package.json packages/types/package.json
COPY services/api/package.json services/api/package.json

RUN pnpm install

COPY packages/types packages/types
COPY services/api services/api

RUN pnpm --filter @safebus/types build && pnpm --filter @safebus/api build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "services/api/dist/main.js"]
