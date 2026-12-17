import { afterEach, describe, expect, it, vi } from 'vitest';
import appProperties from '../../src/app.properties.ts';

describe('Configuración de la aplicación', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('usa los valores de entorno configurados para integraciones', () => {
    vi.stubEnv('CONFIRMATION_PROVIDER_URL', 'https://provider.example');
    vi.stubEnv('QUARANTINE_SECONDS', '120');

    const configuration = appProperties();

    expect(configuration.confirmationProvider).toEqual({
      url: 'https://provider.example',
      timeoutMs: 15000,
    });
    expect(configuration.quarantineSeconds).toBe(120);
  });
});
