FROM node:24-bookworm-slim
WORKDIR /app
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/cli/package.json apps/cli/
COPY apps/keeper/package.json apps/keeper/
COPY apps/web/package.json apps/web/
COPY packages/sdk/package.json packages/sdk/
COPY packages/verifier/package.json packages/verifier/
RUN pnpm install --frozen-lockfile --prod=false
COPY packages/sdk/src/ packages/sdk/src/
COPY apps/keeper/src/ apps/keeper/src/
COPY apps/web/server/ apps/web/server/
COPY apps/web/src/socialProtocol.ts apps/web/src/
COPY apps/web/dist/ apps/web/dist/
COPY deploy/lightsail/keeper.sh /app/keeper.sh
USER node
ENV HOST=0.0.0.0 PORT=4173
EXPOSE 4173
CMD ["node","--import","tsx","apps/web/server/start.ts"]
