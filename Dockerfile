# ===================================================
# Multi-Stage Production Dockerfile
# Cavendish University Student Records Management System
# ===================================================

# Stage 1: Build Dependencies & Prisma Engine
FROM node:20-alpine AS builder

WORKDIR /app

# Install OpenSSL for Prisma engine compatibility
RUN apk add --no-cache openssl

COPY package*.json ./
COPY prisma ./prisma/

# Install dependencies (including devDependencies for prisma generate)
RUN npm ci

# Generate Prisma Client
RUN npx prisma generate

# Copy source code and frontend
COPY . .

# Stage 2: Minimal Production Image
FROM node:20-alpine AS runner

WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV PORT=3000

# Copy node_modules and built assets from builder
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/src ./src
COPY --from=builder /app/index.html ./index.html
COPY --from=builder /app/styles.css ./styles.css
COPY --from=builder /app/script.js ./script.js

# Use non-root node user for hardened container security
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

CMD ["node", "src/server.js"]

