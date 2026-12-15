import { makeIconPdf } from '@/lib/admin/document-pdf';
import { adminError } from '@/lib/admin/http';
import { getAccess } from '@/lib/admin/session';

export async function GET() {
  const access = await getAccess();
  if (access.kind !== 'autorizado' || !access.config.remote || !access.profile.homologacao) {
    return adminError(404, 'Área indisponível.');
  }
  const pdf = await makeIconPdf({ title: 'Documento de exemplo', stamp: 'Fictício · Sem validade formal', version: 1,
    sections: [{ title: 'Ensaio do Portal', fields: [['Paciente', 'Paciente Fictício ICON'], ['Finalidade', 'Teste de visualização e download']] }] });
  return new Response(new Uint8Array(pdf), { headers: {
    'Cache-Control': 'private, no-store', 'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="icon-portal-ensaio.pdf"', 'X-Content-Type-Options': 'nosniff',
  } });
}
