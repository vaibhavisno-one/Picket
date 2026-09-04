FROM node:22-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json* ./
COPY apps/github-app/package.json ./apps/github-app/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/

RUN npm ci

# Generate Prisma Client
COPY packages/db/prisma ./packages/db/prisma
RUN npm run db:generate --workspace=packages/db

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps ./apps
COPY --from=deps /app/packages ./packages
COPY . .

# Build the github-app (shared is type-only, resolved from source)
RUN npm run build --workspace=apps/github-app

# Production image, copy all the files and run
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Python for Phase 10: libcst (preserves formatting) + pyright (types)
RUN apk add --no-cache python3 py3-pip
RUN pip install --no-cache --break-system-packages libcst pyright

COPY --from=builder /app/apps/github-app/dist ./dist
COPY --from=builder /app/apps/github-app/src/utils/*.py ./dist/utils/
COPY --from=builder /app/apps/github-app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages

USER nextjs

EXPOSE 3000

CMD ["node", "dist/index.js"]
