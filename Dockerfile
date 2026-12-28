FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
ARG VITE_API_URL=http://localhost:8002
ARG VITE_MAPTILER_KEY=
ARG VITE_MAPILLARY_TOKEN=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_MAPTILER_KEY=${VITE_MAPTILER_KEY}
ENV VITE_MAPILLARY_TOKEN=${VITE_MAPILLARY_TOKEN}
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
