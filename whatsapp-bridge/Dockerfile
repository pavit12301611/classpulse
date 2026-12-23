FROM node:22-slim

# @whiskeysockets/baileys pulls a git dependency (e.g. libsignal-node), which requires git + CA certs during npm install.
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY server.mjs ./

ENV NODE_ENV=production
ENV PORT=8080
ENV SESSIONS_DIR=/data/sessions

RUN mkdir -p /data/sessions
EXPOSE 8080

CMD ["node", "server.mjs"]
