FROM node:20-slim
WORKDIR /app

RUN corepack enable

COPY pnpm-workspace.yaml ./
RUN printf 'packages:\n  - "apps/rto"\n' > pnpm-workspace.yaml

COPY package.json pnpm-lock.yaml* ./
COPY apps/rto/package.json apps/rto/package.json

RUN pnpm install

COPY apps/rto apps/rto

RUN pnpm --filter @safebus/rto build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["sh", "-c", "cd apps/rto && ./node_modules/.bin/next start -p ${PORT:-3001}"]
