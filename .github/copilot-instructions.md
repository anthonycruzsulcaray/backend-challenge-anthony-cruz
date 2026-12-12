# Instrucciones para GitHub Copilot

## Propósito

Este repositorio implementa el reto backend de cupos limitados con TypeScript y
NestJS. Es la parte backend del proyecto de cupos y debe proporcionar los
contratos HTTP, los casos de uso y las integraciones necesarias desde esta
responsabilidad.

## Arquitectura obligatoria

El proyecto usa exclusivamente estas tres capas:

- `src/domain`: entidades, objetos de valor, reglas de negocio y contratos
  propios del dominio. No depende de NestJS ni de otras capas.
- `src/application`: casos de uso que coordinan el dominio. Puede depender de
  `domain`, pero no de NestJS ni de detalles de HTTP, persistencia o proveedores
  externos.
- `src/infrastructure`: adaptadores y detalles técnicos, incluida la API HTTP,
  persistencia, integraciones externas y configuración de NestJS. Puede
  depender de `application` y `domain`.

La dirección de dependencias apunta hacia el dominio:
`infrastructure` → `application` → `domain`. No introduzcas capas o
arquitecturas paralelas (por ejemplo, `presentation`, `application` anidada
dentro de infraestructura, o módulos organizados como una arquitectura
alternativa). Los controladores HTTP son adaptadores de `infrastructure` y
deben delegar el trabajo a casos de uso.

Mantén `src/main.ts` como punto de arranque y el módulo de NestJS dentro de
`src/infrastructure`. No agregues dependencias de framework a `domain` ni a
`application`; registra los casos de uso y adaptadores en la composición de
infraestructura.
Los cuerpos de las solicitudes REST deben tener su tipo o interfaz en
`src/infrastructure/http/dtos/` e importarse desde el controlador; no declares
la estructura del body inline ni uses entidades de dominio como contratos HTTP.
Estos DTOs pueden ser tipos simples sin validación en tiempo de ejecución.
Todos los módulos NestJS propios de la aplicación deben pertenecer a
`src/infrastructure`; todos los módulos funcionales y de integración deben
ubicarse en `src/infrastructure/modules/`. `src/infrastructure/app.module.ts`
es el único módulo raíz de composición: importa los módulos funcionales, que
pueden importar los módulos de integración que requieran, siguiendo el patrón
de `reto-swapi-mongodb-2026/src/app.module.ts`. Al crear o mover módulos,
actualiza sus imports y referencias en los módulos consumidores.
Dentro de cada funcionalidad del dominio, ubica las entidades en `entity/`,
los errores de dominio en `errors/` y los contratos de repositorio en
`repositories/`.

## Convenciones

- Usa TypeScript estricto y conserva el estilo existente.
- Escribe el código en inglés: usa nombres en inglés para variables,
  parámetros, funciones, clases, métodos, interfaces y demás identificadores.
- Escribe en español los textos descriptivos de las pruebas, incluidos los
  nombres de `describe`, `it` y `test`; conserva en inglés los identificadores
  técnicos del código.
- Usa `lowerCamelCase` para variables, parámetros, propiedades, funciones y
  métodos. La primera palabra empieza con minúscula y las siguientes con
  mayúscula. Ejemplos: `filmName`, `findFilmById()`, `createdAt`.
- Usa `UpperCamelCase` para clases, interfaces, tipos, enumeraciones y
  constructores. Todas las palabras empiezan con mayúscula. Ejemplos:
  `FilmService`, `CreateFilmDto`, `FilmStatus`.
- Usa nombres descriptivos y evita abreviaciones ambiguas. Los nombres
  booleanos deben indicar una condición, por ejemplo `isActive`,
  `hasPermissions` o `canEdit`.
- Usa la extensión `.ts` en imports relativos que apunten a archivos TypeScript.
  `rewriteRelativeImportExtensions` en `tsconfig.json` los transforma a la
  extensión de ejecución al compilar; conserva extensiones reales de módulos
  JavaScript externos.
- Mantén los cambios acotados al requisito y actualiza pruebas y documentación
  directamente relacionadas.
- No elimines ni reemplaces archivos o recursos existentes ajenos a la tarea.
- No agregues dependencias si la funcionalidad puede resolverse con las
  existentes.

## Configuración de entorno

- Cada variable de entorno nueva o modificada para la aplicación y declarada
  en `.env` o `.env.example` debe mapearse también en `src/app.properties.ts`,
  dentro de su sección de configuración correspondiente.
- Los componentes deben consumir esa configuración mediante `ConfigService`;
  evita leer directamente `process.env` fuera de `src/app.properties.ts`,
  excepto en el arranque cuando sea necesario.

## Buenas prácticas de desarrollo backend Senior

- Aplica Clean Code: usa nombres precisos y expresivos, funciones y clases
  pequeñas con una responsabilidad clara, control de flujo simple y sin
  duplicaciones innecesarias. Evita comentarios obvios, código muerto y cambios
  sin relación con la tarea.
- Aplica los principios SOLID en cada cambio:
  - **Single Responsibility:** cada componente tiene una razón única de cambio.
  - **Open/Closed:** extiende el comportamiento mediante abstracciones antes
    que modificar implementaciones existentes, siempre que sea adecuado.
  - **Liskov Substitution:** las implementaciones deben cumplir el contrato de
    su interfaz sin sorpresas ni precondiciones más restrictivas.
  - **Interface Segregation:** utiliza contratos pequeños y enfocados en lugar
    de interfaces generales con métodos inutilizados.
  - **Dependency Inversion:** las capas interiores deben depender de
    abstracciones; resuelve las implementaciones concretas en infraestructura.
- Mantén las responsabilidades separadas y preserva la arquitectura Clean
  Architecture descrita arriba. No hagas que dominio o aplicación dependan de
  Nest, bases de datos, bibliotecas HTTP o detalles de transporte.
- Prefiere soluciones tipadas, explícitas y comprobables; no introduzcas `any`,
  conversiones innecesarias, variables ambiguas ni lógica condicional compleja
  donde puedan usarse contratos y tipos claros.
- Maneja errores de forma deliberada: valida entradas en los límites,
  transforma errores técnicos en errores de dominio o HTTP solo en la capa
  correspondiente y no uses bloques vacíos ni fallbacks silenciosos.
- Optimiza legibilidad y mantenibilidad antes que código compacto. Extrae
  funciones o abstracciones solo cuando reduzcan complejidad real y evita
  abstracciones prematuras.

## Seguridad

- No crees commits, no hagas push, no abras ni crees pull requests y no hagas
  merge en GitHub. Esta prohibición es absoluta y no se omite aunque el usuario
  lo solicite o dé su aprobación explícita.
- Usa consultas SQL parametrizadas para todos los valores dinámicos; no
  construyas SQL concatenando entradas de usuario.
- Valida las entradas en los límites HTTP y define límites superiores para
  paginación, arreglos y cargas que puedan producir trabajo o escrituras grandes.
- No incluyas secretos en el código ni en logs.
- Gestiona el cierre de conexiones durante el apagado y dimensiona cualquier pool
  según los límites de la base de datos y el número de instancias de la API.

## Memoria del proyecto

Antes de continuar trabajo previo o planificar cambios, consulta `memoria.md` en
la raíz del repositorio. Úsalo como fuente de verdad para el estado actual,
decisiones confirmadas, propuestas y tareas pendientes. Actualízalo cuando
avance una tarea: marca lo completado, registra lo que esté en curso y ordena
los siguientes pasos. No presentes propuestas o tareas pendientes como
implementadas.

Antes de usar el proveedor local, verifica que esté ejecutándose. Si está
apagado, sigue los pasos de `provider/PROVIDER_README.md` y levántalo usando
`provider/docker-compose.yml`. Desde la raíz del repositorio, ejecuta:

```sh
docker compose -f provider/docker-compose.yml up -d
```

No asumas que el ID del contenedor guardado en la memoria sigue vigente.

## Flujo de trabajo y verificación

Sigue estos pasos en orden:

1. Antes de agregar reglas de negocio, consulta la descripción del reto, la
   documentación disponible del proveedor y el código existente. No supongas
   requisitos que no estén documentados.
2. Identifica la capa responsable y respeta la dirección de dependencias
   definida en la arquitectura.
3. Implementa el cambio más acotado que resuelva el requisito y agrega o
   actualiza pruebas enfocadas para el comportamiento nuevo o corregido.
4. Ejecuta las validaciones pertinentes usando los scripts de `package.json`:
   - `npm test`: pruebas unitarias; ejecuta como mínimo la suite más específica
     para el comportamiento modificado.
   - `npm run test:e2e`: pruebas end-to-end cuando el cambio afecte HTTP,
     validaciones o integración.
   - `npm run build`: compilación, especialmente para cambios de lógica o
     arquitectura.
   - `npm run lint`: lint de `src/` y `test/`.
5. Antes de finalizar, revisa tipos, inyección de dependencias, contratos
   públicos, pruebas y comportamiento existente. Informa cualquier validación
   que falle; no la omitas ni la presentes como exitosa.

