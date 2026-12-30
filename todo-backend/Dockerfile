FROM node:24-alpine

WORKDIR /usr/src/

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY index.js cronjob.js ./

CMD [ "node", "index.js" ]
