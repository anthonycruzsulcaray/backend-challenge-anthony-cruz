---
name: postgres-integration
description: >
  Implementa o revisa la integración PostgreSQL del backend de cupos
  limitados. Úsala para pools, consultas, repositorios, constantes de base de
  datos, transacciones, módulos NestJS, configuración del entorno o
  persistencia con Docker Compose.
---

Antes de modificar la integración con PostgreSQL:

1. Lee `memoria.md`, `src/app.properties.ts` y `.env.example`.
2. Inspecciona los archivos existentes de conexión, constantes, consultas y
   repositorios.
3. Inspecciona `PostgresModule`, `PromotionsModule` y `AppModule`.
4. Mantén PostgreSQL como fuente de verdad para el estado del reto.

Sigue estas reglas:

- Lee la configuración de la aplicación mediante `ConfigService`.
- Mantén los nombres de bases de datos en constantes o en la estructura
  existente `POSTGRES_DATABASE_NAMES`.
- Selecciona el nombre de la base de datos en la consulta o en el límite de
  conexión; no agregues `POSTGRES_DB` a los parámetros del repositorio.
- Crea o reutiliza pools mediante `PostgresConfig` y ciérralos durante el
  apagado del módulo NestJS.
- Usa SQL parametrizado; nunca concatenes valores dinámicos proporcionados por
  el usuario.
- Mantén los límites de las transacciones alrededor de las asignaciones
  atómicas de cupos.
- Mantén las implementaciones de repositorio en
  `src/infrastructure/repository/`.
- Mantén la composición en `src/infrastructure/modules/`.
- Declara las variables de entorno nuevas en `src/app.properties.ts` y
  `.env.example` según las convenciones del proyecto.

Cuando sea necesario verificar Docker:

1. Ejecuta `docker compose ps`.
2. Si el proveedor está detenido, sigue las instrucciones de
   `provider/PROVIDER_README.md` y `provider/docker-compose.yml`.
3. Reconstruye o recrea únicamente los servicios afectados por el cambio.
4. Verifica el comportamiento HTTP y la persistencia solo mediante los
   endpoints documentados.
5. No uses `docker compose down -v` a menos que se solicite explícitamente
   perder los datos.

Después de cambiar la integración, ejecuta las pruebas unitarias o e2e
pertinentes, `npm run build` y la verificación Docker correspondiente. Informa
explícitamente los comandos que fallen.

