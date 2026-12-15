export const adminRelease = 'V25.10.5';

export function adminEnvironment(remote: boolean) {
  return remote ? 'Homologação privada · Preview' : 'Ambiente local de testes';
}
