FROM node:22-alpine

ENV NODE_ENV=production PORT=3000
WORKDIR /app

COPY --chown=node:node package.json server.js index.html style.css game.js ./
COPY --chown=node:node sounds/ ./sounds/

USER node
EXPOSE 3000
CMD ["node", "server.js"]
