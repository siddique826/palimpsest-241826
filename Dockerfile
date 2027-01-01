FROM node:24-alpine AS build
WORKDIR /opt/palimpsest
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm test && npm prune --omit=dev
FROM node:24-alpine
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /opt/palimpsest
COPY --from=build /opt/palimpsest/node_modules node_modules
COPY --from=build /opt/palimpsest/dist dist
COPY --from=build /opt/palimpsest/public public
COPY data data
ARG RELEASE_ID=palimpsest-2
ENV RELEASE_ID=$RELEASE_ID
ENV HOST=0.0.0.0
USER node
EXPOSE 3000
CMD ["node","dist/main.js"]
