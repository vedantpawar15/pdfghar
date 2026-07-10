FROM ubuntu:24.04

# Prevent interactive prompts during install
ENV DEBIAN_FRONTEND=noninteractive
ENV NODE_ENV=production

# Install LibreOffice, Ghostscript, Java, Node.js
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-core \
    libreoffice-writer \
    libreoffice-calc \
    libreoffice-impress \
    libreoffice-draw \
    ghostscript \
    default-jre-headless \
    fonts-liberation \
    fonts-dejavu \
    fonts-noto \
    fonts-noto-cjk \
    curl \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*

# Create app directory
WORKDIR /app

# Copy package files and install deps reproducibly
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Copy server code
COPY server.js ./

# Create temp directories
RUN mkdir -p /tmp/uploads /tmp/outputs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Run as non-root for security
RUN useradd -m appuser && chown -R appuser:appuser /app /tmp/uploads /tmp/outputs
USER appuser

CMD ["node", "server.js"]

