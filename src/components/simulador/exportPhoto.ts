import { clinica } from '@/content/clinica';
import { simulate, type Photo } from './processPhoto';

const disclaimer = 'Simulação ilustrativa. Não representa previsão de resultado clínico.';

export async function downloadComparison(photo: Photo, strength: number) {
  const { width, height } = photo.original;
  const exportWidth = Math.max(800, Math.min(1600, width * 2));
  const padding = Math.round(exportWidth * .04);
  const panelWidth = (exportWidth - padding * 3) / 2;
  const panelHeight = panelWidth * height / width;
  const panelTop = 124;
  const canvas = document.createElement('canvas');
  canvas.width = exportWidth;
  canvas.height = Math.ceil(panelHeight + panelTop + 88);
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  let uri: string | undefined;
  try {
    const ctx = canvas.getContext('2d');
    const image = source.getContext('2d');
    if (!ctx || !image) throw new Error('Canvas indisponível');

    ctx.fillStyle = '#fbf8f2';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#332c25';
    ctx.font = 'bold 34px Georgia';
    ctx.fillText(clinica.marca, padding, 55);
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText('Original', padding, 106);
    ctx.fillText('Simulação', padding * 2 + panelWidth, 106);

    image.putImageData(photo.original, 0, 0);
    ctx.drawImage(source, padding, panelTop, panelWidth, panelHeight);
    const rendered = image.createImageData(width, height);
    rendered.data.set(photo.original.data);
    simulate(photo, strength, rendered);
    image.putImageData(rendered, 0, 0);
    ctx.drawImage(source, padding * 2 + panelWidth, panelTop, panelWidth, panelHeight);
    ctx.fillStyle = '#332c25';
    ctx.font = '22px sans-serif';
    ctx.fillText(disclaimer, padding, canvas.height - 36);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Falha ao exportar')), 'image/png');
    });
    uri = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = uri;
    link.download = clinica.marca.toLowerCase().replaceAll(' ', '-') + '-simulacao.png';
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    source.width = source.height = canvas.width = canvas.height = 0;
    if (uri) {
      const temporaryUrl = uri;
      setTimeout(() => URL.revokeObjectURL(temporaryUrl), 1000);
    }
  }
}
