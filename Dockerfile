# The hosted game (docs/hosting.md): the built page and the game server, started by one Node process.
FROM node:22.24.0-slim AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/sim/package.json packages/sim/
COPY packages/bots/package.json packages/bots/
COPY packages/protocol/package.json packages/protocol/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/

FROM manifests AS page
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM manifests
ENV NODE_ENV=production
RUN npm ci --ignore-scripts --omit=dev --workspace=@claudeline/server && npm cache clean --force
# The server runs from its source, through Node's type stripping and this resolve hook.
COPY tools/balance/register.ts tools/balance/
COPY data data
COPY packages/sim/src packages/sim/src
COPY packages/bots/src packages/bots/src
COPY packages/protocol/src packages/protocol/src
COPY packages/server/src packages/server/src
COPY --from=page /app/packages/client/dist packages/client/dist
USER node
CMD ["node", "--experimental-strip-types", "--import", "./tools/balance/register.ts", "packages/server/src/hosted-main.ts"]
