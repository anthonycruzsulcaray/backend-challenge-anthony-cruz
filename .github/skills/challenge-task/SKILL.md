---
name: challenge-task
description: >
  Implementa o amplía un requisito del reto backend de cupos limitados. Úsala
  para cambios de promociones, reclamos, lista de espera, confirmaciones,
  cuarentena, reportes, PostgreSQL o Docker.
---

Sigue este flujo cuando te pidan implementar un requisito del reto:

1. Lee `memoria.md` y las secciones pertinentes de
   `Reto_Tecnico_Cupos_Limitados.pdf`.
2. Si el comportamiento del proveedor es pertinente, lee
   `provider/PROVIDER_README.md` y `provider/api_provider.yaml`.
3. Antes de editar, inspecciona el código y las pruebas de la funcionalidad
   existente.
4. Identifica la capa responsable y la implementación completa más acotada.
5. Pide aclaraciones solo si el requisito o una decisión importante está
   ambigua. No te detengas para validaciones locales rutinarias.

Sigue las instrucciones del repositorio en
`.github/copilot-instructions.md`:

- Mantén dominio y aplicación independientes de NestJS e infraestructura.
- Mantén los módulos NestJS en `src/infrastructure/modules/`.
- Ubica los tipos de solicitudes REST en `src/infrastructure/http/dtos/`.
- Conserva el modo estricto de TypeScript y las convenciones existentes.
- Usa consultas SQL parametrizadas para valores dinámicos.
- Cuando corresponda, mapea las variables de entorno en
  `src/app.properties.ts`.

Antes de informar que terminaste:

1. Actualiza las pruebas unitarias o e2e directamente relacionadas.
2. Ejecuta `npm test` o la suite unitaria específica más pequeña.
3. Ejecuta `npm run test:e2e` si cambió el comportamiento HTTP o de
   integración.
4. Ejecuta `npm run build`.
5. Por el momento, no crees ni uses servicios locales aislados para pruebas,
   no ejecutes pruebas de carga ni `npm run lint`.
6. Verifica los servicios Docker solo si el cambio requiere integración local
   y no implica crear servicios locales aislados para pruebas.
7. Actualiza `memoria.md` con el trabajo completado, lo que sigue en curso y
   los próximos pasos.

El agente puede ejecutar comandos locales para `npm start`, compilaciones,
pruebas unitarias y e2e sin pedir permiso. También puede consultar
documentación pública y direcciones del proyecto cuando sea necesario.

Nunca hagas commits, push, crees o abras pull requests ni hagas merge en
GitHub, aunque el usuario lo solicite o lo apruebe explícitamente.

