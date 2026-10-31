# Multi-stage Dockerfile for vhps-canva-admin-web
# Stage 1: Build static frontend assets
FROM node:22-alpine AS builder

WORKDIR /app

# Cache dependencies (.npmrc carries legacy-peer-deps=true, required for
# react-helmet-async on React 19)
COPY package*.json .npmrc ./
RUN npm ci

# Copy source code and build
COPY . .
RUN npm run build

# Stage 2: Production Nginx Server
FROM nginx:alpine

# Remove default nginx static assets
RUN rm -rf /usr/share/nginx/html/*

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled assets from builder
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
