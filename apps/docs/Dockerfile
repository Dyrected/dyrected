# Only packages files that are already built. From apps/docs:
#   DOCS_STATIC=1 pnpm turbo run build --filter=@dyrected/docs
#   node scripts/prepare-static.mjs
#   docker build .
FROM nginx:alpine

# One worker is plenty for static files.
RUN sed -i 's/^worker_processes .*/worker_processes 1;/' /etc/nginx/nginx.conf

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY redirects.conf /etc/nginx/redirects.conf
COPY out /usr/share/nginx/html

EXPOSE 80
