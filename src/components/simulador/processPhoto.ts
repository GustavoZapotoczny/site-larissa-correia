import type { FaceMesh, NormalizedLandmark, NormalizedLandmarkListList } from '@mediapipe/face_mesh';

const assetBase = '/simulador/modelo/';
const innerLip = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const noTeeth = 'Não conseguimos identificar dentes visíveis. Tente uma foto frontal, bem iluminada, com o sorriso aberto.';
type Point = { x: number; y: number };
type DentalMask = { offsets: Uint32Array; weights: Float32Array; area: { x: number; y: number; w: number; h: number } };
export type Photo = { original: ImageData; mask?: DentalMask; notice?: string };

let library: Promise<typeof FaceMesh> | undefined;
let pendingDetection = Promise.resolve();

function loadLibrary() {
  if (!library) {
    library = new Promise<typeof FaceMesh>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = assetBase + 'face_mesh.js';
      script.onload = () => {
        const constructor = (window as Window & { FaceMesh?: typeof FaceMesh }).FaceMesh;
        if (constructor) resolve(constructor);
        else reject(new Error('Face Mesh indisponível'));
        script.remove();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error('Face Mesh indisponível'));
      };
      document.head.append(script);
    }).catch((error) => {
      library = undefined;
      throw error;
    });
  }
  return library;
}

function context(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas indisponível');
  return ctx;
}

async function detect(canvas: HTMLCanvasElement) {
  const Constructor = await loadLibrary();
  const mesh = new Constructor({ locateFile: (file) => assetBase + file });
  let faces: NormalizedLandmarkListList = [];
  try {
    mesh.setOptions({ maxNumFaces: 2, minDetectionConfidence: .6 });
    mesh.onResults((result) => { faces = result.multiFaceLandmarks ?? []; });
    await mesh.send({ image: canvas });
    return faces;
  } finally {
    await mesh.close();
  }
}

function dentalMask(image: ImageData, face: NormalizedLandmark[]): DentalMask | undefined {
  const contour: Point[] = innerLip.map((i) => ({ x: face[i].x * image.width, y: face[i].y * image.height }));
  const x = Math.max(0, Math.floor(Math.min(...contour.map((p) => p.x))));
  const y = Math.max(0, Math.floor(Math.min(...contour.map((p) => p.y))));
  const w = Math.min(image.width, Math.ceil(Math.max(...contour.map((p) => p.x)))) - x;
  const h = Math.min(image.height, Math.ceil(Math.max(...contour.map((p) => p.y)))) - y;
  if (w < 22 || h < 8 || h / w < .09) return;

  const region = context(w, h);
  region.beginPath();
  contour.forEach((p, index) => index ? region.lineTo(p.x - x, p.y - y) : region.moveTo(p.x - x, p.y - y));
  region.closePath();
  region.fill();
  const alpha = region.getImageData(0, 0, w, h).data;

  const offsets: number[] = [];
  const weights: number[] = [];
  let inside = 0;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const a = alpha[(row * w + col) * 4 + 3] / 255;
      if (a < .12) continue;
      inside++;
      const pos = ((y + row) * image.width + x + col) * 4;
      const [r, g, b] = [image.data[pos], image.data[pos + 1], image.data[pos + 2]];
      const luminance = .2126 * r + .7152 * g + .0722 * b;
      // Warm enamel may be yellow. Strong red relative to green usually indicates soft tissue.
      const whiteness = clamp((luminance - 81) / 65) *
        clamp((g / Math.max(r, 1) - .65) / .23) *
        clamp((b / Math.max(g, 1) - .49) / .33) *
        clamp((48 - Math.max(0, r - g)) / 25);
      if (whiteness * a < .16) continue;
      offsets.push(pos);
      weights.push(whiteness * a);
    }
  }
  if (offsets.length < Math.max(26, inside * .13) || !weights.some((weight) => weight >= .45)) return;
  return { offsets: Uint32Array.from(offsets), weights: Float32Array.from(weights), area: { x, y, w, h } };
}

export async function readPhoto(source: Blob, demo = false): Promise<Photo> {
  const bitmap = await createImageBitmap(source);
  const ratio = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  const ctx = context(Math.max(1, Math.round(bitmap.width * ratio)), Math.max(1, Math.round(bitmap.height * ratio)));
  try {
    ctx.drawImage(bitmap, 0, 0, ctx.canvas.width, ctx.canvas.height);
  } finally {
    bitmap.close();
  }
  const original = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  let faces: NormalizedLandmarkListList;
  try {
    const detection = pendingDetection.then(() => detect(ctx.canvas));
    pendingDetection = detection.then(() => undefined, () => undefined);
    faces = await detection;
  } catch {
    return { original, notice: 'A análise local não está disponível neste navegador. Tente novamente em um navegador com WebGL.' };
  } finally {
    ctx.canvas.width = ctx.canvas.height = 0;
  }
  if (faces.length > 1) return { original, notice: 'Identificamos mais de uma pessoa. Escolha uma foto com apenas um rosto.' };
  if (faces.length === 0) return { original, notice: 'Não encontramos um rosto. Tente outra foto frontal com boa iluminação.' };
  const mask = dentalMask(original, faces[0]);
  if (!mask) return { original, notice: noTeeth };
  if (!demo) return { original, mask };

  // Frame only the synthetic example around the smile after detection.
  const { x, y, w, h } = mask.area;
  const width = Math.min(original.width, Math.round(w * 1.35));
  const height = Math.min(original.height, Math.round(width / 1.62));
  const left = Math.max(0, Math.min(original.width - width, Math.round(x + w / 2 - width / 2)));
  const top = Math.max(0, Math.min(original.height - height, Math.round(y + h / 2 - height / 2)));
  const crop = context(width, height);
  crop.putImageData(original, -left, -top);
  const cropped = crop.getImageData(0, 0, width, height);
  const face = faces[0].map((p) => ({ ...p, x: (p.x * original.width - left) / width, y: (p.y * original.height - top) / height }));
  return { original: cropped, mask: dentalMask(cropped, face) };
}

export function simulate(photo: Photo, strength: number, output: ImageData) {
  const { original, mask } = photo;
  if (!mask) return;
  const source = original.data;
  const target = output.data;
  const { offsets, weights } = mask;
  for (let i = 0; i < offsets.length; i++) {
    const p = offsets[i];
    const r = source[p], g = source[p + 1], b = source[p + 2];
    const amount = strength * weights[i];
    const lift = Math.max(0, 232 - (.2126 * r + .7152 * g + .0722 * b)) * .26;
    target[p] = r + lift * amount * .52;
    target[p + 1] = g + (lift * .76 + Math.max(0, r - g) * .40) * amount;
    target[p + 2] = b + (lift + Math.max(0, (r + g) / 2 - b) * .72) * amount;
  }
}
