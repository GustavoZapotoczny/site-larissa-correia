import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const assets = [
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

  const bytes = await readFile(join(process.cwd(), 'node_modules/@mediapipe/face_mesh', asset));
  const type = asset.endsWith('.js') ? 'text/javascript' :
    asset.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';

  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400' },
  });
}
