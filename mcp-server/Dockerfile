FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY index.js ./
COPY workspace ./workspace
COPY secrets ./secrets
EXPOSE 9000
VOLUME ["/app/data"]
CMD ["node","--experimental-sqlite","index.js"]
