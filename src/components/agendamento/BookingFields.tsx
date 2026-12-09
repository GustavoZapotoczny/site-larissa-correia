import { Icon } from '@/components/home/Icon';
import { mascaraTelefone } from '@/lib/agendamento/validation';
import type { DadosContato, ModoFormulario, Motivo } from '@/lib/agendamento/types';

export function ReasonStep({ motivos, valor, selecionar, erro }: {
  motivos: readonly Motivo[]; valor: string; selecionar: (id: string) => void; erro?: string;
}) {
  return (
    <div className="agenda-fields">
      <label htmlFor="agenda-motivo">Motivo da avaliação</label>
      <select id="agenda-motivo" value={valor} aria-required="true" aria-invalid={!!erro}
        aria-describedby={erro ? 'agenda-step-error agenda-reason-note' : 'agenda-reason-note'}
        onChange={(event) => selecionar(event.currentTarget.value)}>
        <option value="" disabled>Selecione um motivo</option>
        <optgroup label="Motivos gerais">
          {motivos.filter(({ procedimento }) => !procedimento).map(({ id, label }) =>
            <option key={id} value={id}>{label}</option>)}
        </optgroup>
        <optgroup label="Temas para conversar na avaliação">
          {motivos.filter(({ procedimento }) => procedimento).map(({ id, label }) =>
            <option key={id} value={id}>{label}</option>)}
        </optgroup>
      </select>
      <p id="agenda-reason-note" className="agenda-field-note">
        A escolha indica o assunto da avaliação. A disponibilidade e a indicação de procedimentos dependem de confirmação pela clínica.
      </p>
    </div>
  );
}

export type ErrosContato = Partial<Record<keyof DadosContato, string[]>>;

export function ContactStep({ contato, erros, alterar, modo }: {
  contato: DadosContato; erros: ErrosContato; alterar: (dados: DadosContato) => void; modo: ModoFormulario;
}) {
  const campos = [
    { chave: 'nome', label: 'Nome completo', type: 'text', max: 100, placeholder: 'Ex.: Pessoa Exemplo' },
    { chave: 'telefone', label: 'Telefone ou WhatsApp', type: 'tel', max: 24, placeholder: '(10) 00000-0000' },
    { chave: 'email', label: 'E-mail (opcional)', type: 'email', max: 180, placeholder: 'pessoa@example.invalid' },
  ] as const;

  return (
    <div className="agenda-fields agenda-contact-fields">
      <button type="button" className="button secondary agenda-fill" onClick={() => alterar({
        ...contato, nome: 'Pessoa Exemplo', telefone: '(10) 00000-0000', email: 'pessoa@example.invalid',
      })}>Preencher dados fictícios</button>
      {campos.map(({ chave, label, type, max, placeholder }) => {
        const id = 'agenda-' + chave;
        const erro = erros[chave]?.[0];
        return (
          <div className="agenda-field" key={chave}>
            <label htmlFor={id}>{label}</label>
            <input id={id} type={type} autoComplete="off" maxLength={max} value={contato[chave]} placeholder={placeholder}
              aria-required={chave === 'email' ? undefined : true}
              aria-invalid={!!erro} aria-describedby={erro ? id + '-erro' : undefined}
              onChange={(event) => {
                const valor = event.currentTarget.value;
                alterar({ ...contato, [chave]: chave === 'telefone' ? mascaraTelefone(valor) : valor });
              }}/>
            {erro && <p id={id + '-erro'} className="agenda-field-error">{erro}</p>}
          </div>
        );
      })}
      <div className="agenda-privacy">
        <p id="agenda-privacy-text"><Icon name="info" size={20}/> {modo === 'demonstracao'
          ? 'Use dados fictícios. As informações ficam somente em memória nesta página. Ao concluir ou cancelar, os dados de contato são descartados.'
          : 'Use somente dados fictícios. Ao enviar, os dados de contato e as escolhas são gravados no banco isolado para validar o fluxo, até a reposição da base de testes. Nenhuma mensagem é enviada.'}</p>
        <label className="agenda-checkbox">
          <input id="agenda-ciente" type="checkbox" checked={contato.ciente} aria-required="true"
            aria-invalid={!!erros.ciente}
            aria-describedby={erros.ciente ? 'agenda-privacy-text agenda-ciente-erro' : 'agenda-privacy-text'}
            onChange={(event) => alterar({ ...contato, ciente: event.currentTarget.checked })}/>
          Li o aviso de privacidade {modo === 'demonstracao' ? 'da demonstração' : 'do teste'}.
        </label>
        {erros.ciente && <p id="agenda-ciente-erro" className="agenda-field-error">{erros.ciente[0]}</p>}
      </div>
    </div>
  );
}
