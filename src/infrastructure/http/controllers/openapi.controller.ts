import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { Controller, Get, Header, StreamableFile } from '@nestjs/common';
import { openApiYaml } from '../openapi.document.ts';

const require = createRequire(import.meta.url);
const swaggerCss = require.resolve('swagger-ui-dist/swagger-ui.css');
const swaggerScript = require.resolve('swagger-ui-dist/swagger-ui-bundle.js');

@Controller()
export class OpenApiController {
  @Get('docs')
  @Header('Content-Type', 'text/html; charset=utf-8')
  getUi(): string {
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>API de cupos limitados</title>
  <link rel="stylesheet" href="/docs/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/docs/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({ url: '/openapi.yaml', dom_id: '#swagger-ui', validatorUrl: null });
  </script>
</body>
</html>`;
  }

  @Get('docs/swagger-ui.css')
  @Header('Content-Type', 'text/css; charset=utf-8')
  getUiStyles(): StreamableFile {
    return new StreamableFile(createReadStream(swaggerCss));
  }

  @Get('docs/swagger-ui-bundle.js')
  @Header('Content-Type', 'application/javascript; charset=utf-8')
  getUiScript(): StreamableFile {
    return new StreamableFile(createReadStream(swaggerScript));
  }

  @Get('openapi.yaml')
  @Header('Content-Type', 'application/yaml; charset=utf-8')
  getYaml(): string {
    return openApiYaml;
  }
}
