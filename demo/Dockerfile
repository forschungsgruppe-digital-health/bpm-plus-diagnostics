# The demo as a static site in a container. Build it from the repository root.
# compose.yaml does that:
#
#   docker compose up --build
#
# Stage 1 builds the demo with Node 24. Stage 2 serves the static build with
# nginx. The server runs as a user without root rights and listens on 8080.
# The final image holds no Node, no source and no dependency.
# See docs/demo.md.

FROM node:24-slim AS build

WORKDIR /app

# The manifests come first. Their layer and the install layer are reused while
# the lock file stays the same.
COPY package.json package-lock.json ./
COPY demo/package.json demo/

# The lock file decides every version. Only the dependencies of the demo
# workspace are installed. No install script of a dependency runs.
RUN npm ci --workspace demo --no-audit --no-fund --ignore-scripts

# The demo imports the library from ../src. It never copies library code.
COPY src/ src/
COPY demo/ demo/

# The site is served from the root of its host. BASE_PATH stays unset.
RUN npm --prefix demo run build

# The official nginx image for a user without root rights (uid 101).
FROM nginxinc/nginx-unprivileged:1.29-alpine

COPY demo/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/demo/dist/ /usr/share/nginx/html/

USER 101

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
