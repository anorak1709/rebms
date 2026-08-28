# Development image only. The production image is built in week 8 as a
# multi-stage build; this one exists so the repo needs nothing on the host
# except Docker.
FROM node:22-alpine

# libc6-compat + openssl are Prisma's requirements on Alpine.
RUN apk add --no-cache bash curl git openssl libc6-compat

ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
# Without this, pnpm puts its content-addressable store in the working
# directory — which is a bind mount, so ~20k store files land in the repo.
ENV NPM_CONFIG_STORE_DIR=/pnpm/store
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

WORKDIR /workspace
EXPOSE 3000 5173
CMD ["bash"]
