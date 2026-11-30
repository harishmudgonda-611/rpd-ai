FROM mcr.microsoft.com/playwright:v1.62.0-noble

RUN mkdir -p /app && chown pwuser:pwuser /app
WORKDIR /app
USER pwuser

RUN npm init -y && \
    npm install --omit=dev express@5.1.0 playwright@1.62.0

COPY --chown=pwuser:pwuser server.js .

ENV NODE_ENV=production
ENV PORT=10000

EXPOSE 10000

CMD ["node", "server.js"]
