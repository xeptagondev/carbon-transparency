# Base image
FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

# Enable Corepack to manage Yarn versions (This comes with Node.js 16.9 and later)
RUN npm install -g corepack@0.37.0 && corepack enable

# Create app directory
WORKDIR /app/backend/services

COPY ./backend/services/package.json ./
COPY ./backend/services/yarn.lock ./

# Install app dependencies
# RUN yarn run sls:installProd
# This will allow updating the lockfile if needed
RUN yarn install --immutable  

# Bundle app source
COPY ./backend/services .

ENV NODE_ENV production
RUN yarn add @nestjs/cli@9.0.0 --dev && yarn run build && yarn remove @nestjs/cli && yarn cache clean

# Start the server using the production build
CMD [ "node", "dist/main.js" ]
