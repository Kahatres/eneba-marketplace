FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src src
COPY public public
COPY index.html tsconfig.json ./
RUN npm run build

FROM php:8.4-apache
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev \
    && docker-php-ext-install pdo_pgsql && rm -rf /var/lib/apt/lists/* \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && a2enmod rewrite
COPY --from=build /app/dist/ /var/www/html/
COPY api/ /var/www/api/
RUN echo '<?php require "/var/www/api/index.php";' > /var/www/html/entry.php \
    && printf '%s\n' 'RewriteEngine On' 'RewriteRule ^api/ entry.php [END]' 'RewriteCond %{REQUEST_FILENAME} !-f' 'RewriteRule ^ index.html [END]' > /var/www/html/.htaccess
ARG REVISION=local
LABEL org.opencontainers.image.revision=$REVISION
ENV APP_REVISION=$REVISION APP_ENV=production
EXPOSE 80
CMD ["sh","-ec","test -n \"$DB_DSN\" && php /var/www/api/setup.php || exit 1; exec apache2-foreground"]
