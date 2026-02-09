# Containerfile - Place this in your project root
# This fixes Chrome installation for Trigger.dev

# Start from the same base image Trigger.dev uses
FROM node:21.7.3-bookworm-slim AS base

# Install system dependencies needed for Puppeteer
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libc6 \
    libcairo2 \
    libcups2 \
    libdbus-1-3 \
    libexpat1 \
    libfontconfig1 \
    libgbm1 \
    libgcc1 \
    libglib2.0-0 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libstdc++6 \
    libx11-6 \
    libx11-xcb1 \
    libxcb1 \
    libxcomposite1 \
    libxcursor1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxi6 \
    libxrandr2 \
    libxrender1 \
    libxss1 \
    libxtst6 \
    lsb-release \
    wget \
    xdg-utils \
    git \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Build stage
FROM base AS build

WORKDIR /app

# Copy package files
COPY --chown=node:node package.json package-lock.json* ./

# Install dependencies
RUN npm ci --no-audit --no-fund

# Install Chrome using Puppeteer in a location that will persist
# Set cache directory to /app/.cache so it's copied to final image
ENV PUPPETEER_CACHE_DIR=/app/.cache/puppeteer
RUN npx puppeteer browsers install chrome

# Copy application code
COPY --chown=node:node . .

# Final stage
FROM base AS final

WORKDIR /app

# Copy node_modules and application from build stage
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.cache .//.cache
COPY --from=build --chown=node:node /app ./

# Set environment variables for Puppeteer
ENV PUPPETEER_CACHE_DIR=/app/.cache/puppeteer
ENV PUPPETEER_SKIP_DOWNLOAD=false
ENV PUPPETEER_EXECUTABLE_PATH=/app/.cache/puppeteer/chrome/linux-131.0.6778.204/chrome-linux64/chrome

# Switch to node user
USER node

# Default command
CMD ["node", "index.js"]