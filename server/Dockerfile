FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY src ./src
COPY public ./public
COPY workspace ./workspace
COPY secrets ./secrets
EXPOSE 8080
VOLUME ["/app/data"]
CMD ["node","--experimental-sqlite","src/index.js"]
