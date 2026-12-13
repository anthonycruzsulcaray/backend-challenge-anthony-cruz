import { readFileSync } from 'node:fs';

export const openApiYaml = readFileSync(
  new URL('../../../reto_tecnico_cupones.yaml', import.meta.url),
  'utf8',
);
