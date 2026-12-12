export default () => ({
  postgresParameters: {
    host: process.env.POSTGRES_HOST ?? 'localhost',
    port: Number(process.env.POSTGRES_PORT ?? 5434),
    user: process.env.POSTGRES_USER ?? 'postgres',
    password: process.env.POSTGRES_PASSWORD,
    max: Number(process.env.POSTGRES_POOL_MAX ?? 10),
    connectionTimeoutMillis: 5000,
  },
});
