import Link from 'next/link';
import { Icon } from '@/components/home/Icon';
import { dataPorExtenso } from '@/lib/agendamento/calendar';
import type { DadosContato, DateKey, EstadoAgendamento, Horario, ModoFormulario, ResultadoSolicitacao } from '@/lib/agendamento/types';

export const etapasAgenda = ['Motivo', 'Data', 'Horário', 'Contato', 'Revisão', 'Solicitação'] as const;

export function BookingProgress({ etapa }: { etapa: number }) {
  return (
    <ol className="agenda-progress" aria-label="Etapas da solicitação">
      {etapasAgenda.map((nome, indice) => (
        <li key={nome} aria-current={indice === etapa ? 'step' : undefined} data-completa={indice < etapa}>
          <span className="agenda-step-number" aria-hidden="true">{indice + 1}</span>
          <span>{nome}</span>
        </li>
      ))}
    </ol>
  );
}

export type ResumoAgenda = { motivo?: string; data: DateKey | null; horario: Horario | null };

function itensResumo({ motivo, data, horario }: ResumoAgenda, modo: ModoFormulario) {
  const demo = modo === 'demonstracao';
  return [
    { label: 'Motivo da avaliação', value: motivo ?? 'A selecionar', icon: 'tooth' },
    { label: demo ? 'Data ilustrativa' : 'Data', value: data ? dataPorExtenso(data) : 'A selecionar', icon: 'calendar' },
    { label: demo ? 'Horário ilustrativo' : 'Horário', value: horario?.inicio ?? 'A selecionar', icon: 'clock' },
  ];
}

export function BookingSummary({ resumo, modo }: { resumo: ResumoAgenda; modo: ModoFormulario }) {
  return (
    <aside className="agenda-summary" aria-labelledby="agenda-summary-title">
      <h3 id="agenda-summary-title">Resumo da solicitação</h3>
      <p>{modo === 'demonstracao' ? 'Confira os dados da avaliação ilustrativa.' : 'Confira os dados da avaliação de teste.'}</p>
      <dl>
        {itensResumo(resumo, modo).map(({ label, value, icon }) => (
          <div className="agenda-summary-item" key={label}>
            <dt><span className="agenda-summary-icon"><Icon name={icon} size={22}/></span>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="agenda-status-note"><Icon name="info" size={18}/> Solicitação não confirmada</p>
    </aside>
  );
}

export function ReviewStep({ resumo, contato, editar, modo }: {
  resumo: ResumoAgenda; contato: DadosContato; editar: (etapa: number) => void; modo: ModoFormulario;
}) {
  const itens = itensResumo(resumo, modo);
  return (
    <div className="agenda-review">
      <dl>
        {itens.map(({ label, value, icon }, index) => (
          <div key={label} className="agenda-review-item">
            <dt><Icon name={icon} size={20}/>{label}</dt>
            <dd>
              <span>{value}</span>
              <button type="button" className="agenda-text-button" onClick={() => editar(index)}>
                Editar <span className="sr-only">{label.toLocaleLowerCase('pt-BR')}</span>
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <div className="agenda-review-contact">
        <div>
          <h4>Dados de contato</h4>
          <dl>
            <div><dt>Nome completo</dt><dd>{contato.nome.trim()}</dd></div>
            <div><dt>Telefone ou WhatsApp</dt><dd>{contato.telefone}</dd></div>
            <div><dt>E-mail</dt><dd>{contato.email.trim() || 'Não informado'}</dd></div>
          </dl>
        </div>
        <button type="button" className="agenda-text-button" onClick={() => editar(3)}>Editar contato</button>
      </div>
    </div>
  );
}

const estados: Record<EstadoAgendamento, string> = {
  solicitado: 'Solicitado',
  confirmado: 'Confirmado',
  remarcado: 'Remarcado',
  cancelado: 'Cancelado',
  recusado: 'Recusado',
  expirado: 'Expirado',
  concluido: 'Concluído',
  'nao-compareceu': 'Não compareceu',
};

export function RequestReceipt({ resultado, resumo, reiniciar }: {
  resultado: ResultadoSolicitacao; resumo: ResumoAgenda; reiniciar: () => void;
}) {
  const demo = resultado.modo === 'demonstracao';
  return (
    <div className="agenda-receipt">
      <span className="agenda-receipt-icon" aria-hidden="true"><Icon name="check" size={32}/></span>
      <p>{demo
        ? 'Você concluiu o fluxo ilustrativo. Nenhuma consulta foi reservada e nenhum dado foi enviado.'
        : 'O pedido está registrado na base de testes. Em um agendamento futuro, a confirmação dependerá do retorno da clínica.'}</p>
      {resultado.modo === 'servidor' && (
        <dl className="agenda-protocol">
          <div><dt>Protocolo</dt><dd>{resultado.protocolo}</dd></div>
          <div><dt>Status</dt><dd>{estados[resultado.estado]}</dd></div>
        </dl>
      )}
      <dl className="agenda-receipt-details">
        {itensResumo(resumo, demo ? 'demonstracao' : 'teste').map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="agenda-receipt-actions">
        <button type="button" className="button secondary" onClick={reiniciar}>
          {demo ? 'Iniciar nova simulação' : 'Iniciar novo teste'}
        </button>
        <Link className="button secondary" href="/contato">Ver canais de contato <Icon name="arrow" size={18}/></Link>
      </div>
    </div>
  );
}
