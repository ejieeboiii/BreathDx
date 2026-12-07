FROM nginx:stable-alpine
RUN apk add --no-cache ca-certificates
ENV PORT=8080
COPY default.conf.template /etc/nginx/templates/default.conf.template
