# SPA de VacunaRisk: build con Node y servicio estático con nginx.

# ---- Etapa 1: compilación ----
FROM node:22-alpine AS compilacion
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# VITE_USAR_SIMULACION se puede fijar en el build para una demo sin backend.
ARG VITE_USAR_SIMULACION=0
ENV VITE_USAR_SIMULACION=${VITE_USAR_SIMULACION}
RUN npm run build

# ---- Etapa 2: servidor estático ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=compilacion /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
