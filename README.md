# Backend challenge

Backend en NestJS para el reto de cupos limitados, organizado exclusivamente en
las capas `domain`, `application` e `infrastructure`.

## Estructura

```text
src/
├── domain/             # Entidades y reglas de negocio independientes
├── application/        # Casos de uso; orquestan el dominio
└── infrastructure/     # Adaptadores externos y configuración de NestJS
    ├── http/           # API HTTP y controladores
    └── persistence/
        └── postgres/   # Conexiones, constantes, entidades y consultas SQL
```

La dependencia fluye hacia adentro: `infrastructure` puede depender de
`application`, y `application` puede depender de `domain`. `domain` no depende
de ninguna otra capa. Los casos de uso no deben importar NestJS ni detalles de
transporte o persistencia.

La API implementa actualmente `POST /promotions` para crear una promoción con
capacidad y ventana de vigencia. Las otras funcionalidades del reto se
implementarán por etapas.

## Ejecución local con Docker

Se requiere Docker 24 o superior con el complemento Docker Compose. Ejecuta los
comandos desde la raíz del repositorio. Para crear `.env` sin sobrescribir una
configuración existente, usa PowerShell:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

En macOS o Linux:

```sh
test -f .env || cp .env.example .env
```

Docker Compose carga `.env` automáticamente. Los valores de `.env.example` son
solo para desarrollo local; no uses esas credenciales en producción.

### Primera puesta en marcha o reconstrucción completa

La imagen del proveedor viene como archivo y no se construye desde este
repositorio. Verifica primero su SHA-256; debe coincidir con
`5d7d398a1a13085743a90351c96218a2b9a00502ff6c4afd32b265155253e734`.

PowerShell:

```powershell
Get-FileHash provider\provider-image.tar -Algorithm SHA256
docker load -i provider\provider-image.tar
docker compose pull postgres
docker compose build --no-cache api
docker compose up -d --force-recreate
```

macOS o Linux:

```sh
sha256sum provider/provider-image.tar
docker load -i provider/provider-image.tar
docker compose pull postgres
docker compose build --no-cache api
docker compose up -d --force-recreate
```

El primer comando verifica la imagen del proveedor; cárgala solo si el hash
coincide. Compose inicia la API, PostgreSQL y el proveedor. Comprueba el estado
y revisa los logs con:

```sh
docker compose ps
docker compose logs --tail=100 api postgres provider
```

La API queda disponible en `http://localhost:3000`. PostgreSQL conserva los
datos en el volumen `postgres_data` y publica el puerto `5434` del host hacia
el puerto `5432` del contenedor. Puedes conectarte desde el host a
`localhost:5434`; la API se conecta dentro de Docker usando
`postgres:5432`. Cambia `POSTGRES_PORT` en `.env` si necesitas otro puerto host.
Para abrir una consola de PostgreSQL con los valores configurados, usa
`docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`.
El proveedor está disponible para la API en `http://provider:9000`.

### Recrear servicios después de cambios

- Si cambió el código de la API o el `Dockerfile`, reconstruye y recrea solo la
  API con `docker compose up -d --build api`. Para una compilación sin caché,
  ejecuta antes `docker compose build --no-cache api`.
- Si cambió `.env` o `docker-compose.yml`, aplica la nueva configuración con
  `docker compose up -d --force-recreate`.
- Si cambiaron el código y la configuración, ejecuta
  `docker compose up -d --build --force-recreate`.
- Si cambió la imagen base de PostgreSQL, actualízala con
  `docker compose pull postgres` y después ejecuta
  `docker compose up -d --force-recreate postgres`.

Recrear los contenedores no elimina el volumen de PostgreSQL. Las variables
`POSTGRES_DB`, `POSTGRES_USER` y `POSTGRES_PASSWORD`, así como los scripts de
inicialización, solo configuran una base cuando el volumen está vacío. Cambiar
esas variables no modifica las credenciales ni los datos de un volumen ya
inicializado. `docker compose down -v` sí elimina el volumen y todos sus datos;
úsalo únicamente si quieres reiniciar la base desde cero:

```sh
docker compose down -v
docker compose up -d --force-recreate
```

La configuración PostgreSQL se carga desde `src/app.properties.ts` mediante
`ConfigModule`. Para iniciar la API fuera de Docker, configura `POSTGRES_HOST`,
`POSTGRES_PORT`, `POSTGRES_USER` y `POSTGRES_PASSWORD`; también puedes ajustar
`POSTGRES_POOL_MAX`. El nombre de la base se define como constante
`PROMOTIONS_DATABASE_NAME` y debe existir en PostgreSQL. Dentro de Compose, la
base inicializada es `limited_slots` y la API usa el host `postgres` y el
puerto interno `5432`. La infraestructura mantiene un pool por nombre de base
de datos y NestJS cierra todos los pools durante el apagado de la aplicación.

## Crear una promoción

`POST /promotions`

```json
{
  "capacity": 500,
  "startsAt": "2026-12-15T00:00:00Z",
  "endsAt": "2026-12-16T00:00:00Z"
}
```

El endpoint no valida explícitamente la presencia ni el tipo de los campos;
envía valores interpretables como fechas y que cumplan las reglas del dominio.
La respuesta incluye el identificador, capacidad, vigencia y estado inicial
(`SCHEDULED`, `ACTIVE` o `EXPIRED`).

## Pruebas

```bash
npm test
npm run test:e2e
npm run build
npm run lint
```
