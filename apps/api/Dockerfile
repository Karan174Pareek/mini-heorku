FROM node:20-alpine

WORKDIR /app

# Install curl for health checks
RUN apk add --no-cache curl

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

EXPOSE 3000

USER node

ENV PORT=3000
ENV NODE_ENV=production

CMD ["node", "src/server.js"]
