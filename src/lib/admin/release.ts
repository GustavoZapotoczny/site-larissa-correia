export const adminRelease = 'V25.12.1';

export function adminEnvironment(remote: boolean, privateOperations = false) {
  if (privateOperations) return 'Operação privada';
  return remote ? 'Homologação privada · Preview' : 'Ambiente local de testes';
}
