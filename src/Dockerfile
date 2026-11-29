# REA Chat: Next.js web app + REA's MCP server in one container.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS run
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# procps provides `ps`, which REA needs on Linux. Add Ghidra/JADX/etc. here if
# you want native-binary or Android analysis (static JS/Electron needs none).
RUN apt-get update && apt-get install -y --no-install-recommends procps ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g rea-agents@6.8.0 && npm cache clean --force
WORKDIR /app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
RUN mkdir -p /data/uploads && chown -R node:node /data
ENV REA_MCP_COMMAND=rea-agents REA_MCP_ARGS=mcp UPLOAD_DIR=/data/uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
