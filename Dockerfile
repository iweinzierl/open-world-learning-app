# Image für Blumental (Issue #14): Spiel und API in einem Container.
# Stufe 1 baut das Spiel mit Vite, Stufe 2 enthält nur, was der Server zur Laufzeit braucht.

# Zum Testen ohne Docker Hub lässt sich das Basis-Image ersetzen: --build-arg NODE_BASIS=…
ARG NODE_BASIS=node:26.15.1-alpine

FROM ${NODE_BASIS} AS bau
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Prüfungen ohne Datenbank (die Tests mit PostgreSQL laufen in der CI), dann das Spiel bauen
RUN npm test && npx vite build

FROM ${NODE_BASIS}
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server/ server/
COPY src/spielstand/muenzen.js src/spielstand/
COPY src/aufgaben/anzahl.js src/aufgaben/
COPY content/ content/
COPY --from=bau /app/dist/ dist/
# Nicht als root; das Dateisystem darf im Cluster schreibgeschützt sein (Spielstand liegt in PostgreSQL)
USER node
EXPOSE 3000
CMD ["node", "server/start.js"]
