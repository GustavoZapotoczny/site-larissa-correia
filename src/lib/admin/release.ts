export const adminRelease = 'V25.10.4';

export function adminEnvironment(remote: boolean) {
  return remote ? 'Homologação privada · Preview' : 'Ambiente local de testes';
}
