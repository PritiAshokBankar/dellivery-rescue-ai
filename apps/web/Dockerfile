# docker build -f apps/web/Dockerfile --build-arg API_URL=http://api:4000 -t rescue-web .
FROM node:22-slim
WORKDIR /app
ARG API_URL
ENV API_URL=$API_URL NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/web --include-workspace-root --ignore-scripts
COPY apps/web apps/web
RUN npm run build -w apps/web
USER node
EXPOSE 3000
CMD ["npm", "start", "-w", "apps/web"]
