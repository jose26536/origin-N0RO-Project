# syntax=docker/dockerfile:1
# NORO control-plane image. Full tree is required: the compiler writes
# generated-apps from in-repo sources. Do not switch to Next standalone
# output (that would drop compiler sources). Matches the live Fly image
# that was built on Node 22 + Debian OpenSSL 3 (prisma binary target).

FROM node:22-bookworm AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# postinstall runs `prisma generate` before schema exists — skip scripts here.
RUN npm ci --ignore-scripts

FROM node:22-bookworm AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Production build avoids the /_global-error useContext prerender crash.
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
# Rebuild optional natives skipped by --ignore-scripts (sharp, ffmpeg-static).
RUN npm rebuild \
  && npx prisma generate \
  && npx next build

FROM node:22-bookworm AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080
ENV HOSTNAME=0.0.0.0
ENV NORO_DATA_ROOT=/data
COPY --from=builder /app /app
# Strip Windows line endings so a deploy from a Windows checkout still boots.
RUN sed -i 's/\r$//' /app/scripts/*.sh && chmod +x /app/scripts/noro-start.sh
EXPOSE 8080
CMD ["/app/scripts/noro-start.sh"]
