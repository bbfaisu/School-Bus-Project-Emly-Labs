FROM node:20-slim
WORKDIR /app

RUN corepack enable

COPY pnpm-workspace.yaml ./
RUN printf 'packages:\n  - "services/realtime"\n' > pnpm-workspace.yaml

COPY package.json pnpm-lock.yaml* ./
COPY services/realtime/package.json services/realtime/package.json

RUN pnpm install

COPY services/realtime services/realtime

RUN pnpm --filter @safebus/realtime build

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "services/realtime/dist/main.js"]
