# PG Lead CRM: no dependencies, just Node
FROM node:22-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
COPY README.md VOICE_AGENT_PROMPT.md .env.example ./
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
