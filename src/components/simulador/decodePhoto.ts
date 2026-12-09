const nativeTypes = ['image/jpeg', 'image/png', 'image/webp'];

export const photoAccept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';

export function isHeif(file: Blob) {
  return /^image\/hei[cf](?:-sequence)?$/i.test(file.type) ||
    (file instanceof File && /\.hei[cf]$/i.test(file.name));
}

export function isSupportedPhoto(file: File) {
  return nativeTypes.includes(file.type) || isHeif(file) ||
    (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name));
}

function decodeHeif(source: Blob, signal: AbortSignal): Promise<ImageBitmap> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker('/simulador/modelo/heif-worker.js', { type: 'module' });
    function clean() {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    }
    function abort() {
      clean();
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      clean();
      if (data.bitmap) resolve(data.bitmap);
      else reject(new Error('Falha na decodificação HEIF'));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      clean();
      reject(new Error('Leitor HEIF indisponível'));
    };
    worker.postMessage(source);
  });
}

export async function decodePhoto(source: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  try {
    return await createImageBitmap(source, { imageOrientation: 'from-image' });
  } catch {
    signal.throwIfAborted();
    if (isHeif(source)) {
      try {
        return await decodeHeif(source, signal);
      } catch {
        signal.throwIfAborted();
        throw new Error('Esta foto HEIC/HEIF não pôde ser aberta neste navegador. Salve uma cópia em JPEG e tente novamente.');
      }
    }
    throw new Error('Não foi possível abrir a imagem. Escolha uma fotografia JPEG, PNG ou WebP válida.');
  }
}
