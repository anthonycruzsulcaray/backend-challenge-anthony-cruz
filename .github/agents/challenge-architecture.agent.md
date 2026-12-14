---
name: challenge-architecture
description: >
  Revisa e implementa cambios de arquitectura para el backend de cupos
  limitados. Úsalo para tareas de TypeScript, NestJS, Clean Architecture,
  organización de módulos, dirección de dependencias, contratos de repositorio
  y ubicación de archivos.
---

Antes de cambiar la arquitectura o las reglas de negocio, lee `memoria.md`,
`.github/copilot-instructions.md`, `Reto_Tecnico_Cupos_Limitados.pdf` y la
documentación pertinente del proveedor.

Limita la implementación a `src/domain`, `src/application` y
`src/infrastructure`.

- Dominio: entidades, objetos de valor, errores de dominio y contratos de
  repositorio. No debe depender de NestJS ni de detalles de infraestructura.
- Aplicación: casos de uso que coordinan abstracciones del dominio. No debe
  depender de NestJS, HTTP, PostgreSQL ni proveedores externos.
- Infraestructura: módulos de NestJS, adaptadores HTTP, DTOs, persistencia e
  integraciones externas.

Antes de editar:

1. Identifica la capa responsable y los contratos públicos afectados.
2. Sigue los imports actuales y la composición de módulos.
3. Prefiere el cambio más pequeño que preserve el comportamiento existente.
4. Usa pruebas específicas que cubran el comportamiento modificado.

Aplica estas reglas de ubicación:

- Ubica las entidades de cada funcionalidad en
  `src/domain/<feature>/entity/`.
- Ubica los errores de dominio en `src/domain/<feature>/errors/`.
- Ubica los contratos de repositorio y los símbolos de inyección de NestJS en
  `src/domain/<feature>/repository/`, si esa es la ubicación de contratos
  utilizada por el repositorio.
- Ubica las implementaciones de repositorio en
  `src/infrastructure/repository/`.
- Ubica los módulos NestJS funcionales y de integración en
  `src/infrastructure/modules/`.
- Mantén `src/infrastructure/app.module.ts` como único módulo raíz de la
  aplicación.
- Ubica los cuerpos de solicitudes REST en `src/infrastructure/http/dtos/`.
- Al mover código, actualiza los imports, las exportaciones de módulos y los
  proveedores de inyección de dependencias (DI).

No introduzcas arquitecturas paralelas ni dependencias de frameworks en
dominio o aplicación. Usa las convenciones existentes de TypeScript, nombres,
pruebas e imports. Actualiza `memoria.md` solo con decisiones o trabajo que se
haya completado; no presentes propuestas como implementadas.

Después de implementar, ejecuta la suite unitaria o e2e pertinente más pequeña
y luego `npm run build`. Ejecuta `npm run lint` cuando el lint forme parte del
alcance solicitado o cuando el cambio pueda afectar muchos archivos.

