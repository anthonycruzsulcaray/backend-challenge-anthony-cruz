# Proveedor de confirmaciones (sandbox)

Requisito: Docker 24 o superior.

## 1. Verificación de la imagen

Antes de ejecutar nada, se puede comprobar que el archivo descargado es el original y revisar qué contiene.

**Integridad del archivo.** La huella debe coincidir con la de `provider-image.tar.sha256`:

```bash
sha256sum provider-image.tar                       # Linux
shasum -a 256 provider-image.tar                   # macOS
Get-FileHash provider-image.tar -Algorithm SHA256  # Windows (PowerShell)
```

Huella esperada: `5d7d398a1a13085743a90351c96218a2b9a00502ff6c4afd32b265155253e734`

**Contenido de la imagen.** Después de cargarla (`docker load -i provider-image.tar`), puede inspeccionarse sin ejecutarla:

```bash
docker image inspect cupos-provider:1.0 --format '{{.Config.User}} {{.Config.Entrypoint}} {{.Config.ExposedPorts}}'
docker history cupos-provider:1.0
```

La imagen contiene un único binario, sin sistema operativo base (`scratch`), una sola capa, usuario sin privilegios (65534) y solo expone el puerto 9000. No escribe en disco ni inicia conexiones de red. El `docker-compose.yml` lo ejecuta además con sistema de archivos de solo lectura, sin capacidades del kernel y sin posibilidad de escalar privilegios.

## 2. Puesta en marcha

```bash
docker load -i provider-image.tar   # una sola vez
docker compose up -d
```

El servicio queda en `http://localhost:9000` (desde otro contenedor del compose: `http://provider:9000`).

Prueba rápida:

```bash
curl -X POST http://localhost:9000/v1/confirmations \
  -H 'Content-Type: application/json' \
  -d '{"claim_ref":"demo-1","user_id":"u-1","promo_id":"promo-1"}'
```

## 3. Datos del entorno

Este entorno no conserva datos. Al reiniciar el contenedor se borran las confirmaciones registradas.

## 4. Documentación

La documentación de la API está en `Provider_API_Documentation.pdf` y el contrato en `api_provider.yaml`.
