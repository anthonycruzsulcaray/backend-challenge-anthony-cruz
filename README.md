# Backend challenge

Backend en NestJS para el reto de cupos limitados, organizado exclusivamente en
las capas `domain`, `application` e `infrastructure`.

## Estructura

```text
src/
├── domain/             # Entidades y reglas de negocio independientes
├── application/        # Casos de uso; orquestan el dominio
└── infrastructure/     # Adaptadores externos y configuración de NestJS
    └── http/           # API HTTP y controladores
```

La dependencia fluye hacia adentro: `infrastructure` puede depender de
`application`, y `application` puede depender de `domain`. `domain` no depende
de ninguna otra capa. Los casos de uso no deben importar NestJS ni detalles de
transporte o persistencia.

La API implementa actualmente `POST /promotions` para crear una promoción con
capacidad y ventana de vigencia. Las otras funcionalidades del reto se
implementarán por etapas.

## Ejecución local con Docker

Para personalizar la configuración local, copia `.env.example` a `.env` y
ajusta sus valores. PowerShell:

```powershell
Copy-Item .env.example .env
```

En macOS o Linux, usa `cp .env.example .env`. Docker Compose carga `.env`
automáticamente. La plantilla contiene valores solo para desarrollo local; no
uses esas credenciales en producción.

```bash
docker load -i provider/provider-image.tar
docker compose up --build
```

La carga de la imagen del proveedor es necesaria una sola vez por máquina. La API
queda disponible en `http://localhost:3000`; PostgreSQL conserva los datos en un
volumen Docker. El proveedor se comunica con la API dentro de la red de Compose
en `http://provider:9000`. Las credenciales definidas en Compose son solo para
desarrollo local y no deben usarse en producción. PostgreSQL no publica un
puerto en el host; para inspeccionar la base usa
`docker compose exec postgres psql -U cupos -d limited_slots`.

El esquema inicial de PostgreSQL se crea al iniciar un volumen nuevo. Para
iniciar la API fuera de Docker, configura `DATABASE_URL` con una base de datos
accesible desde el host y `POSTGRES_POOL_MAX`. Dentro de Docker Compose,
`DATABASE_URL` se construye con `POSTGRES_DB`, `POSTGRES_USER` y
`POSTGRES_PASSWORD`.

## Crear una promoción

`POST /promotions`

```json
{
  "capacity": 500,
  "startsAt": "2026-12-15T00:00:00Z",
  "endsAt": "2026-12-16T00:00:00Z"
}
```

Las fechas deben ser valores ISO 8601 con zona horaria. La respuesta incluye el
identificador, capacidad, vigencia y estado inicial (`SCHEDULED`, `ACTIVE` o
`EXPIRED`).

## Pruebas

```bash
npm test
npm run test:e2e
npm run build
npm run lint
```
