import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const heif = 'libheif-bundle.mjs';
const worker = 'heif-worker.js';
const assets = [
  heif,
  worker,
  'face_mesh.js',
  'face_mesh.binarypb',
  'face_mesh_solution_packed_assets.data',
  'face_mesh_solution_packed_assets_loader.js',
  'face_mesh_solution_simd_wasm_bin.data',
  'face_mesh_solution_simd_wasm_bin.js',
  'face_mesh_solution_simd_wasm_bin.wasm',
  'face_mesh_solution_wasm_bin.js',
  'face_mesh_solution_wasm_bin.wasm',
];

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return assets.map((asset) => ({ asset }));
}

export async function GET(_: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  if (!assets.includes(asset)) return new Response(null, { status: 404 });

  const folder = asset === heif ? 'node_modules/libheif-js/libheif-wasm' :
    asset === worker ? 'src/components/simulador' : 'node_modules/@mediapipe/face_mesh';
  const bytes = await readFile(join(process.cwd(), folder, asset));
  const type = /\.m?js$/.test(asset) ? 'text/javascript' :
    asset.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';

  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400' },
  });
}
