# Backend challenge

Backend en NestJS para el reto de cupos limitados, usando arquitectura **Clean Architecture** organizado exclusivamente en las capas `domain`, `application` e `infrastructure`.
La API permite crear promociones, consultar su reporte, registrar reclamos y
consultar su estado.
Las confirmaciones y el procesamiento de vencimientos y cuarentenas se ejecutan
en segundo plano.
Se eligió PostgreSQL como única fuente de verdad: los bloqueos por promoción,
la restricción de unicidad y las transacciones protegen los cupos y la cola
frente a concurrencia y reinicios.
Se utilizó IA como apoyo para analizar requisitos, implementar cambios y preparar
pruebas; las verificaciones y sus limitaciones se indican a continuación.

## Inicio rápido

Requisitos: Docker 24 o superior y Docker Compose. Desde la raíz del proyecto:

1. Crea `.env` a partir de `.env.example`, sin reemplazarlo si ya existe:

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   ```

   En macOS o Linux: `test -f .env || cp .env.example .env`.

2. Verifica que el SHA-256 de `provider/provider-image.tar` coincida con
   `5d7d398a1a13085743a90351c96218a2b9a00502ff6c4afd32b265155253e734`.
   Usa `Get-FileHash provider\provider-image.tar -Algorithm SHA256` en
   PowerShell o `shasum -a 256 provider/provider-image.tar` en macOS o Linux.
3. Si coincide, carga la imagen del provider e inicia todos los servicios desde
   la raíz del proyecto:

   PowerShell:

   ```powershell
   docker load -i provider\provider-image.tar
   docker compose up -d --build
   docker compose ps
   ```

   macOS o Linux:

   ```sh
   docker load -i provider/provider-image.tar
   docker compose up -d --build
   docker compose ps
   ```

4. Abre [Swagger UI](http://localhost:3000/docs) para consultar y probar la API.
   Si cambiaste `PORT`, usa ese puerto. Para revisar errores, ejecuta
   `docker compose logs --tail=100 api postgres provider`.

Para detener los servicios sin borrar los datos, usa `docker compose down`.
Consulta [Ejecución local con Docker](#ejecución-local-con-docker) para
reconstrucciones, persistencia y respaldo.

### Interfaz web

Requisitos: Node.js 20.19 o superior dentro de la versión 20, o Node.js
22.12 o superior; npm; y el backend en ejecución como se indica en
[Inicio rápido](#inicio-rápido).

Desde la raíz del proyecto, abre otra terminal y ejecuta:

```powershell
cd frontend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd install
npm.cmd run dev
```

En macOS o Linux:

```sh
cd frontend
test -f .env || cp .env.example .env
npm install
npm run dev
```

Abre en el navegador la dirección que muestra Vite, normalmente
<http://localhost:5173>. Mantén esa terminal abierta mientras uses la web.
La interfaz se conecta por defecto a `http://localhost:3000`; si la API usa
otra dirección o puerto, cambia `VITE_API_URL` en `frontend/.env` y reinicia
Vite. El archivo se crea solo si todavía no existe.

Para usar la web:

1. En **Crear promoción**, indica la cantidad de cupos y las fechas de inicio
   y fin. El inicio debe estar en el futuro y el fin debe ser posterior.
   Las fechas usan la zona horaria del dispositivo.
2. Espera al inicio de la promoción para **Registrar reclamo**. El identificador
   de la promoción se completa automáticamente después de crearla; también
   puedes ingresar uno existente. Introduce el UUID del usuario, por ejemplo
   `24aff6bd-d557-49d5-875c-dc3090a8c233`. Solo se permite un reclamo por
   usuario y promoción.
3. En **Estado del reclamo**, consulta su identificador, completado
   automáticamente al registrarlo. La confirmación es asíncrona: vuelve a
   consultar para ver cambios en el estado.
4. En **Reporte de promoción**, consulta el identificador de la promoción
   para ver los conteos de reclamos y los cupos en cuarentena.

Las operaciones de creación modifican datos reales. Guarda los identificadores
si necesitas consultarlos después de cerrar o recargar la página.
Para detener la web, pulsa `Ctrl+C` en la terminal de Vite; esto no detiene
el backend. Para detener también el backend, ejecuta `docker compose down`
desde la raíz del proyecto, sin borrar los datos.

## Documentación de la API

El contrato OpenAPI 3.0 con ejemplos está en `reto_tecnico_cupones.yaml`, la
fuente única de la documentación. La API lo publica en `GET /openapi.yaml`;
Swagger UI carga ese YAML directamente. Después de modificar el archivo,
reinicia la API; si usas Docker, reconstruye la imagen de la API.

### Visualizar la documentación localmente

Con la API en ejecución, abre **http://localhost:3000/docs**. Swagger UI
muestra las rutas y permite probarlas con **Try it out**; sus archivos se
sirven localmente y la validación externa está desactivada. Las solicitudes
realizadas desde la interfaz crean o modifican datos reales de la API.

`/openapi.yaml` también permite descargar el contrato. Si la API usa otro
puerto, reemplaza `3000` por el puerto configurado.

## Consultar la API

### Crear una promoción

`POST /promotions`

```json
{
  "capacity": 500,
  "starts_at": "2026-12-15T10:00:00-05:00",
  "ends_at": "2026-12-16T10:00:00-05:00"
}
```

La respuesta usa `promotion_uuid` para el identificador de la promoción, y
`starts_at`, `ends_at` y `created_at` para sus fechas.
Las fechas deben ser timestamps ISO 8601 válidos e incluir zona horaria:
`Z` para UTC o un offset `±HH:MM`, como `-05:00`. La respuesta normaliza las
fechas a UTC e incluye el identificador, capacidad, vigencia y estado inicial
(`SCHEDULED`, `ACTIVE` o `EXPIRED`).

Los cuerpos de promociones y reclamos se validan con Zod antes de ejecutar el
caso de uso. Un cuerpo inválido devuelve `400` con los errores en `message`;
las reglas de negocio de la promoción permanecen en el dominio.

### Reclamos

`POST /promotions/{promotion_uuid}/claims`

```json
{ "user_uuid": "24aff6bd-d557-49d5-875c-dc3090a8c233" }
```

`user_uuid` identifica a la persona y debe tener formato UUID. Se eliminan los
espacios externos antes de validarlo y usarlo; la entrada original admite hasta
256 caracteres y sigue siendo sensible a mayúsculas. Solo se admite un reclamo
por persona y promoción, incluso si termina en `FAILED`. La columna `user_uuid`
conserva el tipo `VARCHAR(256)` y los datos existentes no se modifican.
El endpoint devuelve `201` con `claim_uuid`, `promotion_uuid`, `status` y `created_at`,
sin esperar la respuesta del proveedor. Una promoción inexistente devuelve
`404`; una promoción fuera de vigencia o un reclamo duplicado devuelve `409`.
Si la cola está saturada o la aplicación se está cerrando, devuelve `503`;
el cliente puede reintentar.
`promotion_uuid`, `claim_uuid` y `user_uuid` deben tener formato UUID; las solicitudes con
un formato inválido reciben `400`. Se eliminan los espacios externos antes de
validar y usar el UUID; los espacios internos no son válidos. Un UUID válido
que no corresponda a un registro almacenado recibe `404`.

`GET /claims/{claim_uuid}` devuelve esos mismos campos y el estado actual:

- `PENDING`: ocupa un cupo y espera confirmación del proveedor.
- `WAITING`: está en lista de espera FIFO y no ocupa un cupo.
- `CONFIRMED`: proveedor confirmó; el cupo sigue ocupado.
- `FAILED`: proveedor rechazó o la promoción venció mientras esperaba.

Los nombres `promotion_uuid`, `claim_uuid` y `created_at` pertenecen al
contrato HTTP; dentro del código TypeScript se usan `promotionUuid`,
`claimUuid` y `createdAt`. Los campos de solicitud usan `snake_case`:
`starts_at`, `ends_at` y `user_uuid`. Un error HTTP conserva el formato
predeterminado de NestJS, con `statusCode`.

Al vencer, no se aceptan nuevos reclamos y los que aún esperan aparecen como
`FAILED`. El trabajador persiste la transición en segundo plano, también tras
un reinicio. Las confirmaciones `PENDING` continúan. Un rechazo mantiene el
cupo en cuarentena durante `QUARANTINE_SECONDS` (600 segundos por defecto);
al terminar se reasigna al primer reclamo en espera solo si la promoción sigue
vigente, o se libera. Los errores transitorios se reintentan con la misma
referencia del reclamo. El proveedor local pierde sus registros al reiniciarse,
por lo que no ofrece garantía de deduplicación a través de su propio reinicio.
Aunque su contrato documenta `200` para confirmaciones, el proveedor local
también puede devolver `200` con estado `REJECTED`; se utiliza el estado del
cuerpo validado en ese caso.

`CONFIRMATION_PROVIDER_URL` configura el proveedor: en Compose se usa
`http://provider:9000`; fuera de Docker, usa la dirección alcanzable desde la
API (por ejemplo, `http://localhost:9000` si el puerto está publicado).
La cuarentena debe ser un número entero positivo de segundos.

PostgreSQL serializa las asignaciones por promoción y mantiene la unicidad con
una restricción. Cada instancia agrupa en memoria los reclamos de una misma
promoción, con una ventana de 25 ms y hasta 100 reclamos por transacción. La
respuesta de creación se entrega solo después del commit; las solicitudes aún
no persistidas pueden perderse si el proceso se interrumpe. Si el cliente no
recibió una respuesta, un reintento puede devolver `409` si el commit anterior
ya se realizó. La cola admite
hasta 1 000 reclamos pendientes por promoción y 10 000 por instancia, incluidos
los que se están procesando; al superar cualquiera de esos límites devuelve
`503`. Las instancias siguen coordinándose mediante el bloqueo de PostgreSQL.
Los índices cubren la lista FIFO, reclamos pendientes,
cuarentenas y vencimientos; su rendimiento con grandes volúmenes todavía debe
medirse con datos y carga representativos. El esquema debe migrarse antes de
desplegar la API; los scripts de inicialización no actualizan volúmenes existentes.
Si se interrumpe una conexión inactiva, el pool registra el error y puede abrir
otra al recuperarse PostgreSQL; las operaciones que fallen durante la caída
siguen notificando el error.

### Reporte de una promoción

`GET /promotions/{promotion_uuid}/report` devuelve los conteos de una promoción:

```json
{
  "promotion_uuid": "c594673e-faa2-4c87-94f8-a207b827a999",
  "confirmed": 1,
  "pending": 1,
  "waiting": 2,
  "failed": 1,
  "quarantined": 1
}
```

`pending` incluye los reclamos reasignados que aún esperan confirmación.
`quarantined` cuenta los cupos de reclamos fallidos que permanecen retenidos;
esos reclamos también se incluyen en `failed`, por lo que ambos conteos se
superponen. Un cupo se cuenta en cuarentena hasta que el trabajador procesa su
liberación o reasignación, incluso si ya transcurrió el plazo configurado.
Al vencer la promoción, los reclamos todavía almacenados en espera se cuentan
como `failed` de inmediato, igual que en la consulta individual. El reporte se
obtiene en una sola consulta a PostgreSQL.

Un UUID inválido devuelve `400` y una promoción inexistente devuelve `404`.

## Estructura

```text
migrations/             # Scripts de inicialización de PostgreSQL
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

## Convenciones de nombres

El código TypeScript interno usa `lowerCamelCase` para variables, parámetros y
propiedades, por ejemplo `createdAt` y `promotionUuid`. Los cuerpos y las
respuestas exitosas de la API HTTP usan `snake_case`, como `created_at` y
`promotion_uuid`. PostgreSQL también usa `snake_case` para nombres de columnas.
Los controladores y repositorios mapean esos formatos en los límites HTTP y de
persistencia. Los errores HTTP mantienen el formato predeterminado de NestJS,
incluido `statusCode`.

## Por qué se eligió Clean Architecture

Se eligió **Clean Architecture** para separar las reglas de negocio de los
detalles técnicos. `domain` contiene las reglas de cupos y reclamos,
`application` coordina los casos de uso y `infrastructure` implementa HTTP,
PostgreSQL y el proveedor externo.

Esto permite aislar cambios, facilitar las pruebas y reemplazar o evolucionar
tecnologías sin modificar la lógica principal. La dirección de las dependencias
es siempre hacia el dominio.

## Decisiones, alternativas y supuestos

- **Persistencia:** se eligió PostgreSQL como única fuente de verdad. Sus
  transacciones, bloqueos y restricciones coordinan los cupos y la unicidad
  incluso con varias instancias y tras reinicios.
- **Alternativas descartadas:** no se incorporó MongoDB como copia de lectura;
  añadiría sincronización y no resolvería la contención de escritura medida
  al crear reclamos. También se descartaron dos optimizaciones de consultas
  (pipelining y combinar bloqueo y reloj) porque no mejoraron la prueba de
  carga. En su lugar se agrupan reclamos por promoción antes del commit.
- **Supuestos del contrato:** `user_uuid` debe tener formato UUID; solo se permite un reclamo por persona
  y promoción, incluso tras un fallo. Las fechas incluyen zona horaria. La
  cuarentena predeterminada es de 600 segundos y puede configurarse.
- **Integración:** la creación responde tras persistir, sin esperar al
  proveedor. Los errores transitorios se reintentan con la misma referencia.
  El proveedor local pierde sus registros al reiniciarse, por lo que su
  deduplicación no está garantizada entre reinicios propios.
- **Alcance de las mediciones:** las pruebas de carga documentadas más abajo
  se realizaron localmente; queda pendiente repetirlas en un entorno
  representativo con varias instancias.

## Variables de entorno

Los valores de `.env.example` son exclusivamente para desarrollo local; no
uses sus credenciales en producción. Docker Compose carga `.env`
automáticamente.

| Variable | Uso y valor de ejemplo |
| --- | --- |
| `PORT` | Puerto de la API; `3000`. |
| `POSTGRES_HOST` | Host de PostgreSQL para la API fuera de Docker; en Compose se fija a `postgres`. |
| `POSTGRES_PORT` | Puerto PostgreSQL; en Compose publica `5434` en el host y la API usa el puerto interno `5432`. Fuera de Docker, configura el puerto accesible para la API. |
| `POSTGRES_USER` | Usuario PostgreSQL para la API y el servicio local. |
| `POSTGRES_PASSWORD` | Contraseña PostgreSQL para la API y el servicio local. |
| `POSTGRES_POOL_MAX` | Máximo de conexiones del pool; `10` en Compose. Ajústalo según el límite de PostgreSQL y el número de instancias. |
| `CONFIRMATION_PROVIDER_URL` | URL accesible desde la API; `http://provider:9000` en Compose y `http://localhost:9000` por defecto fuera de Docker. |
| `QUARANTINE_SECONDS` | Duración de la cuarentena en segundos enteros positivos; `600` por defecto. |
| `POSTGRES_DB` | Aparece en `.env.example`, pero el Compose raíz y la API usan el nombre fijo `limited_slots`; modificarla no cambia la base utilizada. |

Las siguientes variables son exclusivas de las pruebas e2e aisladas; no
configuran la API:

| Variable | Uso y valor de ejemplo |
| --- | --- |
| `CLAIMS_TEST_POSTGRES_PORT` | Puerto PostgreSQL de pruebas; `55432`. Sin definirlo se omiten las pruebas que requieren PostgreSQL. |
| `CLAIMS_TEST_POSTGRES_USER` | Usuario PostgreSQL de pruebas; `claimtest`. |
| `CLAIMS_TEST_POSTGRES_PASSWORD` | Contraseña PostgreSQL de pruebas; `claimtest`. |
| `CLAIMS_TEST_PROVIDER_URL` | URL del proveedor de pruebas; `http://127.0.0.1:19000`. Sin definirla se omite la prueba con el proveedor real. |

## Uso de IA

Se utilizó IA como apoyo para analizar el enunciado y el proveedor, implementar
cambios y preparar pruebas. Los resultados y las limitaciones de las
verificaciones realizadas se describen en [Pruebas](#pruebas).

## Ejecución local con Docker

Se requiere Docker 24 o superior con el complemento Docker Compose. Ejecuta los
comandos desde la raíz del repositorio. La creación de `.env` y la puesta en
marcha están en [Inicio rápido](#inicio-rápido); Docker Compose carga `.env`
automáticamente. En ese flujo, ambos pasos usan el Compose raíz para que el
provider y la API compartan red. No hace falta iniciar además
`provider/docker-compose.yml`, que es para ejecutar el provider por separado.
Los valores de `.env.example` son solo para desarrollo local; no uses esas
credenciales en producción.

La API queda disponible en `http://localhost:3000`. PostgreSQL conserva los
datos en el volumen `postgres_data` y publica el puerto `5434` del host hacia
el puerto `5432` del contenedor. Puedes conectarte desde el host a
`localhost:5434`; la API se conecta dentro de Docker usando
`postgres:5432`. Cambia `POSTGRES_PORT` en `.env` si necesitas otro puerto host.
Compose genera los nombres de los contenedores a partir del proyecto y del
servicio; la API se puede localizar en la red de Compose como `api`.
Para abrir una consola de PostgreSQL con los valores configurados, usa
`docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`.
El proveedor está disponible para la API en `http://provider:9000`.

### Ejecutar el frontend

El frontend se ejecuta como una aplicación Vite independiente y consume la API
local mediante `http://localhost:3000`. Requiere Node.js 20.19 o superior.
Antes, completa la puesta en marcha del backend descrita arriba. Si todavía no
cargaste la imagen `cupos-provider:1.0`, sigue los pasos de verificación y carga
de esa imagen. Abre dos terminales en la raíz del repositorio.

En la primera terminal, inicia la API, PostgreSQL y el proveedor:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --build
docker compose ps
```

En la segunda terminal, inicia Vite. En Windows PowerShell:

```powershell
cd frontend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run dev
```

`npm.cmd ci` solo es necesario la primera vez o cuando cambie el lockfile. En
macOS o Linux, usa `npm ci` y `npm run dev`, y reemplaza el condicional por
`test -f .env || cp .env.example .env`. Abre la dirección que muestra Vite
(por defecto `http://localhost:5173`). `frontend/.env.example` configura
`VITE_API_URL=http://localhost:3000`; cámbiala en `frontend/.env` si la API usa
otra dirección. El backend habilita CORS para el desarrollo local.

Para detener Vite, presiona `Ctrl+C` en su terminal. Para detener los servicios
Docker sin borrar los datos de PostgreSQL, ejecuta `docker compose stop` desde
la raíz. Desde `frontend/`, ejecuta `npm.cmd test` y `npm.cmd run build` en
Windows, o `npm test` y `npm run build` en macOS o Linux.

### Recrear servicios después de cambios

- La imagen de la API contiene una copia compilada del backend: los cambios
  locales no se reflejan automáticamente en el contenedor. Después de cambiar
  el código de la API o cualquier archivo incluido en su imagen, reconstruye y
  levanta todos los servicios antes de probarla desde la web:

  ```sh
  docker compose up -d --build
  ```

  Ejecuta el comando desde la raíz, verifica los servicios con
  `docker compose ps` y comprueba que la API responda. La recreación interrumpe
  brevemente las solicitudes. Para una compilación sin caché, ejecuta antes
  `docker compose build --no-cache api`.
- Los cambios exclusivos del frontend ejecutado con Vite no requieren
  reconstruir la imagen de la API.
- Si cambió `.env` o `docker-compose.yml`, aplica la nueva configuración con
  `docker compose up -d --force-recreate`.
- Si cambiaron el código y la configuración, ejecuta
  `docker compose up -d --build --force-recreate`.
- Si cambió la imagen base de PostgreSQL, actualízala con
  `docker compose pull postgres` y después ejecuta
  `docker compose up -d --force-recreate postgres`.

Recrear los contenedores no elimina el volumen de PostgreSQL. El nombre fijo
`limited_slots`, las variables `POSTGRES_USER` y `POSTGRES_PASSWORD`, así como
los scripts de inicialización, solo configuran una base cuando el volumen está
vacío. Cambiar las credenciales no modifica un volumen ya inicializado. Compose
monta `migrations/001_create_promotions.sql` y
`migrations/002_create_claims.sql` para inicializar una base vacía. Cada archivo
contiene la tabla, sus restricciones y sus índices; no se ejecutan de nuevo
sobre un volumen existente.

No hay un procedimiento automático de actualización para bases existentes.
Antes de actualizar la API, deténla, respalda la base y revisa su esquema y
datos. Aplicar los scripts de creación sobre tablas existentes no la actualiza.

### Respaldo y actualización de una base existente

1. Detén todas las instancias de la API y cualquier otro escritor. En el Compose
   local, `docker compose stop api` detiene únicamente la API.
2. Crea y verifica un respaldo fuera del repositorio. Por ejemplo, en
   PowerShell, comprueba primero que `..\limited_slots.backup` no exista y
   ejecuta:

   ```powershell
   if (Test-Path ..\limited_slots.backup) { throw 'El respaldo ya existe.' }
   @'
   set -eu
   pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/limited_slots.backup
   pg_restore -l /tmp/limited_slots.backup > /dev/null
   '@ | docker compose exec -T postgres sh -s
   if ($LASTEXITCODE -ne 0) { throw 'Falló la creación o lectura del respaldo.' }
   docker compose cp postgres:/tmp/limited_slots.backup ..\limited_slots.backup
   if ($LASTEXITCODE -ne 0) { throw 'Falló la copia del respaldo.' }
   ```

   El respaldo contiene datos de usuarios: protégelo y no lo subas a Git.
   `pg_restore -l` comprueba su índice, no sustituye una restauración de prueba.
   Restaura una copia en una base **aislada y vacía**, con `pg_restore
   --exit-on-error`, y verifica el esquema y los conteos antes de continuar.
3. Compara tablas, columnas, tipos, restricciones, índices y la identidad de
   `queue_number` con `001_create_promotions.sql` y `002_create_claims.sql`.
   La base local inspeccionada coincidía con el esquema actual y no requería
   cambios. Si otra base difiere, prepara y prueba una migración específica
   antes de actualizar: no ejecutes los scripts iniciales sobre tablas existentes
   ni elimines el volumen. Conserva el respaldo hasta validar la aplicación.
4. Una vez verificados el esquema y el respaldo, actualiza la API y comprueba
   las consultas y reclamos. Ante errores, detén los escritores y restaura el
   respaldo únicamente en un destino revisado; restaurarlo sobre datos nuevos
   podría sobrescribir trabajo posterior.

`docker compose down -v` sí elimina el volumen y todos sus datos;
úsalo únicamente si quieres reiniciar la base desde cero:

```sh
docker compose down -v
docker compose up -d --force-recreate
```

La configuración PostgreSQL se carga desde `src/app.properties.ts` mediante
`ConfigModule`. Para iniciar la API fuera de Docker, configura `POSTGRES_HOST`,
`POSTGRES_PORT`, `POSTGRES_USER` y `POSTGRES_PASSWORD`; también puedes ajustar
`POSTGRES_POOL_MAX`. El nombre de la base se define como constante
`POSTGRES_DATABASE_NAMES.LIMITED_SLOTS` y debe existir en PostgreSQL. Dentro de Compose, la
base inicializada es `limited_slots` y la API usa el host `postgres` y el
puerto interno `5432`. La infraestructura mantiene un pool por nombre de base
de datos y NestJS cierra todos los pools durante el apagado de la aplicación.

## Crear una promoción

`POST /promotions`

```json
{
  "capacity": 500,
  "starts_at": "2026-12-15T10:00:00-05:00",
  "ends_at": "2026-12-16T10:00:00-05:00"
}
```

La respuesta usa `promotionUuid` para el identificador de la promoción.
Las fechas deben ser timestamps ISO 8601 válidos e incluir zona horaria:
`Z` para UTC o un offset `±HH:MM`, como `-05:00`. La respuesta normaliza las
fechas a UTC e incluye el identificador, capacidad, vigencia y estado inicial
(`SCHEDULED`, `ACTIVE` o `EXPIRED`).

Los cuerpos de promociones y reclamos se validan con Zod antes de ejecutar el
caso de uso. Un cuerpo inválido devuelve `400` con los errores en `message`;
las reglas de negocio de la promoción permanecen en el dominio.

## Reporte de una promoción

`GET /promotions/{promotion_uuid}/report` devuelve los conteos de una promoción:

```json
{
  "promotionUuid": "c594673e-faa2-4c87-94f8-a207b827a999",
  "confirmed": 1,
  "pending": 1,
  "waiting": 2,
  "failed": 1,
  "quarantined": 1
}
```

`pending` incluye los reclamos reasignados que aún esperan confirmación.
`quarantined` cuenta los cupos de reclamos fallidos que permanecen retenidos;
esos reclamos también se incluyen en `failed`, por lo que ambos conteos se
superponen. Un cupo se cuenta en cuarentena hasta que el trabajador procesa su
liberación o reasignación, incluso si ya transcurrió el plazo configurado.
Al vencer la promoción, los reclamos todavía almacenados en espera se cuentan
como `failed` de inmediato, igual que en la consulta individual. El reporte se
obtiene en una sola consulta a PostgreSQL.

Un UUID inválido devuelve `400` y una promoción inexistente devuelve `404`.

El contrato OpenAPI 3.0 con ejemplos está en `reto_tecnico_cupones.yaml`, la
fuente única de la documentación. La API lo publica en `GET /openapi.yaml`;
Swagger UI carga ese YAML directamente. Después de modificar el archivo,
reinicia la API; si usas Docker, reconstruye la imagen de la API.

### Visualizar la documentación localmente

Con la API en ejecución, abre **http://localhost:3000/docs**. Swagger UI
muestra las rutas y permite probarlas con **Try it out**; sus archivos se
sirven localmente y la validación externa está desactivada. Las solicitudes
realizadas desde la interfaz crean o modifican datos reales de la API.

`/openapi.yaml` también permite descargar el contrato. Si la API usa otro
puerto, reemplaza `3000` por el puerto configurado.

## Reclamos

`POST /promotions/{promotion_uuid}/claims`

```json
{ "user_uuid": "550e8400-e29b-41d4-a716-446655440000" }
```

`user_uuid` debe ser un UUID válido. Se eliminan los espacios externos antes de
validarlo; un valor que no tenga formato UUID devuelve `400`. Solo se admite un
reclamo por usuario y promoción, incluso si termina en `FAILED`. La columna
`user_uuid` conserva el tipo `VARCHAR(256)` y los registros existentes no se
modifican.

Para generar un UUID de usuario desde una consola con Node.js:

```sh
node -p "require('crypto').randomUUID()"
```

Copia el resultado en el campo **Identificador de usuario (UUID)** al registrar
un reclamo desde la web, o úsalo como `user_uuid` en la API. Reutiliza el mismo
UUID para identificar al mismo usuario en sus solicitudes.

El endpoint devuelve `201` con `claimUuid`, `promotionUuid`, `status` y `createdAt`,
sin esperar la respuesta del proveedor. Una promoción inexistente devuelve
`404`; una promoción fuera de vigencia o un reclamo duplicado devuelve `409`.
`promotion_uuid`, `claim_uuid` y `user_uuid` deben tener formato UUID; las
solicitudes con un formato inválido reciben `400`. Se eliminan los espacios
externos antes de validar y usar estos valores; los espacios internos no son
válidos. Un UUID de ruta válido que no corresponda a un registro almacenado
recibe `404`.

`GET /claims/{claim_uuid}` devuelve esos mismos campos y el estado actual:

- `PENDING`: ocupa un cupo y espera confirmación del proveedor.
- `WAITING`: está en lista de espera FIFO y no ocupa un cupo.
- `CONFIRMED`: proveedor confirmó; el cupo sigue ocupado.
- `FAILED`: proveedor rechazó o la promoción venció mientras esperaba.

Los nombres `promotionUuid` y `claimUuid` reemplazan a `promotionId` y
`claimId` en las respuestas; los clientes existentes deben actualizarse.
Los campos de solicitud usan `snake_case`: `starts_at`, `ends_at` y
`user_uuid` reemplazan a `startsAt`, `endsAt` y `userUuid`; los clientes deben
actualizar sus solicitudes. Los nombres de las respuestas no cambian.

Al vencer, no se aceptan nuevos reclamos y los que aún esperan aparecen como
`FAILED`. El trabajador persiste la transición en segundo plano, también tras
un reinicio. Las confirmaciones `PENDING` continúan. Un rechazo mantiene el
cupo en cuarentena durante `QUARANTINE_SECONDS` (600 segundos por defecto);
al terminar se reasigna al primer reclamo en espera solo si la promoción sigue
vigente, o se libera. Los errores transitorios se reintentan con la misma
referencia del reclamo. El proveedor local pierde sus registros al reiniciarse,
por lo que no ofrece garantía de deduplicación a través de su propio reinicio.
Aunque su contrato documenta `200` para confirmaciones, el proveedor local
también puede devolver `200` con estado `REJECTED`; se utiliza el estado del
cuerpo validado en ese caso.

`CONFIRMATION_PROVIDER_URL` configura el proveedor: en Compose se usa
`http://provider:9000`; fuera de Docker, usa la dirección alcanzable desde la
API (por ejemplo, `http://localhost:9000` si el puerto está publicado).
La cuarentena debe ser un número entero positivo de segundos.

PostgreSQL serializa las asignaciones por promoción y mantiene la unicidad con
una restricción. Los índices cubren la lista FIFO, reclamos pendientes,
cuarentenas y vencimientos. El esquema debe migrarse antes de desplegar la API;
los scripts de inicialización no actualizan volúmenes existentes.
Si se interrumpe una conexión inactiva, el pool registra el error y puede abrir
otra al recuperarse PostgreSQL; las operaciones que fallen durante la caída
siguen notificando el error.

## Pruebas

```bash
npm test
npm run test:e2e
npm run build
npm run lint
```

Las pruebas relacionadas con reclamos y su procesamiento ya están incluidas:

- `test/unit/application/use-cases/process-claim-work.use-case.spec.ts`
  verifica que los errores del proveedor mantengan el reclamo pendiente y
  programen un reintento.
- `test/claims.e2e-spec.ts` verifica la creación y consulta HTTP de reclamos,
  la validación de solicitudes y UUID, la normalización de `user_uuid` y el
  mapeo de errores en español.
- `test/claims-postgres.e2e-spec.ts` verifica con PostgreSQL la unicidad,
  la asignación concurrente sin sobreasignación, la lista FIFO, la cuarentena,
  el vencimiento, la recuperación de reservas, la confirmación de pendientes y
  el flujo HTTP completo con un proveedor simulado. También comprueba la
  reasignación automática del trabajador tras un rechazo, el procesamiento
  simultáneo de cuarentenas y reclamos, y la reversión transaccional ante un
  error al liberar un cupo. El reporte se comprueba sin reclamos, con todos los
  estados, después de una reasignación y al vencer la promoción.
