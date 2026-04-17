FROM nginx:alpine
COPY . /usr/share/nginx/html
# Cloud Run requires the server to listen on the port defined by the PORT environment variable.
RUN printf "server {\n  listen %s;\n  location / {\n    root /usr/share/nginx/html;\n    index index.html;\n    try_files \$uri \$uri/ /index.html;\n  }\n}\n" '$PORT' > /etc/nginx/conf.d/default.conf.template
CMD ["sh", "-c", "envsubst < /etc/nginx/conf.d/default.conf.template > /etc/nginx/conf.d/default.conf && nginx -g 'daemon off;'"]
