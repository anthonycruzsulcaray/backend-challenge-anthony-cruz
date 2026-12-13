export default () => ({
  postgresParameters: {
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    max: Number(process.env.POSTGRES_POOL_MAX),
    connectionTimeoutMillis: 5000,
  },
  confirmationProvider: {
    url: process.env.CONFIRMATION_PROVIDER_URL ?? 'http://localhost:9000',
    timeoutMs: 15000,
  },
  quarantineSeconds: Number(process.env.QUARANTINE_SECONDS ?? 600),
});
