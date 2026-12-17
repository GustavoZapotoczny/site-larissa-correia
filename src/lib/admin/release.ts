export const adminRelease = 'V25.12.1';

export function adminEnvironment(remote: boolean) {
  return remote ? 'Homologação privada · Preview' : 'Ambiente local de testes';
}
