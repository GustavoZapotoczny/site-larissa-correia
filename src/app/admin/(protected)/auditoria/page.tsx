import Link from 'next/link';
import { z } from 'zod';
import { AdminButton, AdminEmpty, AdminField, AdminNotice, AdminTable, AdminTitle } from '@/components/admin/Primitives';
import { operationLabels as labels } from '@/lib/admin/operations';
import { agendaOperation, commandPermissions } from '@/lib/admin/agenda-contract';
import { authClient, requireAdmin } from '@/lib/admin/session';

export const metadata = { title: 'Auditoria' };

const filters = z.object({
  tipo: z.enum(['agenda', 'acesso','recepcao','espera']).catch('agenda').default('agenda'),
  operacao: agendaOperation.or(z.literal('')).catch('').default(''),
  referencia: z.string().trim().toLowerCase().regex(/^(?:[a-f0-9]{8,12})?$/).default(''),
  pagina: z.coerce.number().int().min(1).max(200).catch(1).default(1),
});
const history = z.object({
  more: z.boolean(),
  rows: z.array(z.object({
    key: z.string(), date: z.iso.datetime({ offset: true }), action: z.string(), outcome: z.string(),
    author: z.string(), operation: agendaOperation.nullable(), via: z.string().nullable(), reference: z.string().nullable(),
  })),
});

const dateLabel = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const auditKinds = {
  agenda:'Operações da agenda', acesso:'Acessos administrativos', recepcao:'Jornada da recepção', espera:'Lista de espera e encaixes',
};
const operationGroup = (value: z.infer<typeof agendaOperation>) =>
  commandPermissions[value].startsWith('waiting.') ? 'espera'
    : commandPermissions[value].startsWith('reception.') ? 'recepcao' : 'agenda';

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { config, token } = await requireAdmin('admin.audit');
  const params = filters.safeParse(await searchParams);
  const { tipo, operacao, referencia, pagina } = params.success ? params.data : filters.parse({});
  const { data, error } = params.success ? await authClient(config, token).rpc('admin_audit_history', {
    p_kind: tipo, p_operation: tipo !== 'acesso' && (!operacao || operationGroup(operacao)===tipo) ? operacao : '',
    p_reference: tipo !== 'acesso' ? referencia : '', p_page: pagina - 1,
  }) : { data: null, error: null };
  const logs = history.safeParse(data);

  function pageHref(number: number) {
    const query = new URLSearchParams({ tipo, operacao, referencia, pagina: String(number) });
    return '/admin/auditoria?' + query;
  }

  return <>
    <AdminTitle title="Auditoria" description="Consulte agenda, jornada, lista de espera e acessos ao ambiente local."/>
    <section className="adm-card adm-audit">
      <form method="get" className="adm-tools adm-filter" aria-label="Filtros da auditoria">
        <AdminField label="Tipo de evento" className="adm-compact">
          <select name="tipo" aria-label="Tipo de evento" defaultValue={tipo}>{Object.entries(auditKinds).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
        </AdminField>
        <AdminField label="Operação" className="adm-compact">
          <select name="operacao" aria-label="Operação" defaultValue={operacao}><option value="">Todas</option>
            {(['agenda','recepcao','espera'] as const).map((kind)=><optgroup key={kind} label={auditKinds[kind]}>
              {agendaOperation.options.filter((value)=>operationGroup(value)===kind).map((value)=><option key={value} value={value}>{labels[value]}</option>)}
            </optgroup>)}
          </select>
        </AdminField>
        <AdminField label="Referência do evento" className="adm-compact">
          <input name="referencia" aria-label="Referência do evento" defaultValue={referencia} placeholder="8 a 12 caracteres" maxLength={12} pattern="[a-fA-F0-9]{8,12}"/>
        </AdminField>
        <AdminButton type="submit">Filtrar</AdminButton>
        <Link href="/admin/auditoria" className="adm-button">Limpar filtros</Link>
      </form>
      {!params.success ? <AdminNotice kind="error">Confira a referência. Use de 8 a 12 caracteres hexadecimais.</AdminNotice>
        : error || !logs.success ? <AdminNotice kind="error">Não foi possível carregar a auditoria. Tente novamente.</AdminNotice>
          : !logs.data.rows.length ? <AdminEmpty title="Sem eventos para este filtro" description="Altere os filtros para consultar outros registros."/>
            : <>
              <AdminTable caption={auditKinds[tipo]}
                columns={['Data e hora', 'Operação', 'Autor', 'Resultado', 'Referência']}
                rows={logs.data.rows.map((log) => ({ id: log.key, cells: [
                  dateLabel.format(new Date(log.date)), log.operation
                    ? labels[log.operation] + (log.via === 'arraste' ? ' · arraste' : '')
                    : log.action === 'admin.access' ? 'Acesso administrativo' : log.action,
                  log.author, log.outcome, log.reference ?? '—',
                ] }))}/>
              {(pagina > 1 || logs.data.more) && <nav className="adm-audit-pagination" aria-label="Paginação da auditoria">
                {pagina > 1 && <Link className="adm-button" href={pageHref(pagina - 1)}>Anterior</Link>}
                <span>Página {pagina}</span>
                {logs.data.more && pagina < 200 && <Link className="adm-button" href={pageHref(pagina + 1)}>Próxima</Link>}
              </nav>}
            </>}
    </section>
  </>;
}
