'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/components/home/Icon';
import { FalhaAgenda } from '@/lib/agendamento/protocolo-api';
import type { DadosContato, DateKey, Horario, ModoFormulario, Motivo, ResultadoSolicitacao, ServicoAgendamento } from '@/lib/agendamento/types';
import { contatoSchema, contatoVazio } from '@/lib/agendamento/validation';
import { DateStep, TimeStep } from './AvailabilitySteps';
import { ContactStep, ReasonStep, type ErrosContato } from './BookingFields';
import { BookingProgress, BookingSummary, RequestReceipt, ReviewStep } from './BookingSummary';

const titulosDemo = [
  ['Qual é o motivo da avaliação?', 'Escolha o assunto que deseja conversar durante a avaliação.'],
  ['Escolha a data', 'Selecione um dia disponível no calendário ilustrativo.'],
  ['Escolha o horário', 'Selecione um horário ilustrativo para a data escolhida.'],
  ['Dados de contato', 'Preencha os campos com dados fictícios para continuar.'],
  ['Revise sua solicitação', 'Confira as escolhas e edite o que for necessário.'],
  ['Simule a solicitação', 'O envio é ilustrativo. Nenhuma consulta será reservada.'],
];

const titulosTeste = [
  titulosDemo[0],
  ['Escolha a data', 'Selecione um dia disponível na agenda de testes.'],
  ['Escolha o horário', 'Selecione um horário disponível para a data escolhida.'],
  titulosDemo[3],
  titulosDemo[4],
  ['Envie a solicitação de teste', 'O pedido será gravado na base de testes com o status Solicitado.'],
];

type Rascunho = { motivoId: string; data: DateKey | null; horario: Horario | null; contato: DadosContato };
const vazio: Rascunho = { motivoId: '', data: null, horario: null, contato: contatoVazio };

export function BookingWizard({ hoje, limite, motivos, motivoInicial, servico, modo }: {
  hoje: DateKey; limite: DateKey; motivos: readonly Motivo[]; motivoInicial: string; servico: ServicoAgendamento; modo: ModoFormulario;
}) {
  const [rascunho, setRascunho] = useState<Rascunho>({ ...vazio, motivoId: motivoInicial });
  const [etapa, setEtapa] = useState(0);
  const [encerrado, setEncerrado] = useState(false);
  const [mensagem, setMensagem] = useState<string>();
  const [erros, setErros] = useState<ErrosContato>({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSolicitacao>();
  const demo = modo === 'demonstracao';
  const titulos = demo ? titulosDemo : titulosTeste;
  const chaveSolicitacao = useRef<string | undefined>(undefined);
  const envio = useRef<AbortController | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const focoPendente = useRef(false);

  const limpar = useCallback((encerrar: boolean, motivoId = '') => {
    envio.current?.abort();
    envio.current = null;
    chaveSolicitacao.current = undefined;
    focoPendente.current = true;
    setEnviando(false);
    setResultado(undefined);
    setRascunho({ ...vazio, motivoId });
    setEncerrado(encerrar);
    setMensagem(undefined);
    setErros({});
    setEtapa(0);
  }, []);

  useEffect(() => {
    function aoRestaurar(event: PageTransitionEvent) {
      if (event.persisted) limpar(false, motivoInicial);
    }
    window.addEventListener('pageshow', aoRestaurar);
    return () => {
      envio.current?.abort();
      window.removeEventListener('pageshow', aoRestaurar);
    };
  }, [limpar, motivoInicial]);
  useEffect(() => {
    if (focoPendente.current) {
      focoPendente.current = false;
      titulo.current?.focus();
    }
  }, [etapa, encerrado, resultado]);

  function abrirEtapa(proxima: number) {
    focoPendente.current = true;
    setMensagem(undefined);
    setErros({});
    setEtapa(proxima);
  }

  function mudarMotivo(motivoId: string) {
    if (motivoId !== rascunho.motivoId) chaveSolicitacao.current = undefined;
    setRascunho((atual) => atual.motivoId === motivoId ? atual : { ...atual, motivoId, data: null, horario: null });
    setMensagem(undefined);
  }

  function mudarData(data: DateKey) {
    if (data !== rascunho.data) chaveSolicitacao.current = undefined;
    setRascunho((atual) => atual.data === data ? atual : { ...atual, data, horario: null });
    setMensagem(undefined);
  }

  function mudarHorario(horario: Horario) {
    if (horario.id !== rascunho.horario?.id) chaveSolicitacao.current = undefined;
    setRascunho((atual) => ({ ...atual, horario }));
    setMensagem(undefined);
  }

  function mudarContato(contato: DadosContato) {
    chaveSolicitacao.current = undefined;
    setRascunho((atual) => ({ ...atual, contato }));
    setErros((atuais) => {
      const restantes = { ...atuais };
      for (const chave of Object.keys(atuais) as (keyof DadosContato)[]) {
        if (rascunho.contato[chave] !== contato[chave]) delete restantes[chave];
      }
      return restantes;
    });
    setMensagem(undefined);
  }

  async function solicitar() {
    if (envio.current || !rascunho.data || !rascunho.horario || !rascunho.motivoId) return;
    const contato = contatoSchema.safeParse(rascunho.contato);
    if (!contato.success) {
      abrirEtapa(3);
      return;
    }

    const controller = new AbortController();
    envio.current = controller;
    setEnviando(true);
    setMensagem(undefined);
    try {
      if (!demo) chaveSolicitacao.current ??= crypto.randomUUID();
      const resposta = await servico.solicitar({
        motivoId: rascunho.motivoId, data: rascunho.data,
        horarioId: rascunho.horario.id, contato: contato.data,
      }, controller.signal, chaveSolicitacao.current);
      if (controller.signal.aborted) return;
      focoPendente.current = true;
      setResultado(resposta);
      setRascunho((atual) => ({ ...atual, contato: contatoVazio }));
    } catch (erro: unknown) {
      if (controller.signal.aborted) return;
      if (!(erro instanceof FalhaAgenda)) {
        setMensagem(demo ? 'Não foi possível concluir a simulação. Tente novamente.'
          : 'Não foi possível enviar a solicitação. Tente novamente.');
        return;
      }
      if (erro.codigo === 'horario_indisponivel' || erro.codigo === 'data_invalida') {
        const outraData = erro.codigo === 'data_invalida';
        chaveSolicitacao.current = undefined;
        setRascunho((atual) => ({ ...atual, data: outraData ? null : atual.data, horario: null }));
        abrirEtapa(outraData ? 1 : 2);
      } else if (erro.codigo === 'servico_indisponivel') {
        chaveSolicitacao.current = undefined;
        setRascunho((atual) => ({ ...atual, motivoId: '', data: null, horario: null }));
        abrirEtapa(0);
      } else if (erro.codigo === 'contato_invalido') {
        abrirEtapa(3);
      } else if (erro.codigo === 'idempotencia_conflito') {
        chaveSolicitacao.current = undefined;
        abrirEtapa(4);
      }
      setMensagem(erro.message);
    } finally {
      if (envio.current === controller) {
        envio.current = null;
        setEnviando(false);
      }
    }
  }

  function continuar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (etapa === 0 && !motivos.some(({ id }) => id === rascunho.motivoId)) {
      setMensagem('Selecione um motivo para continuar.');
      document.getElementById('agenda-motivo')?.focus();
      return;
    }
    if (etapa === 1 && !rascunho.data) {
      setMensagem('Selecione uma data disponível para continuar.');
      return;
    }
    if (etapa === 2 && !rascunho.horario) {
      setMensagem('Selecione um horário disponível para continuar.');
      return;
    }
    if (etapa === 3) {
      const contato = contatoSchema.safeParse(rascunho.contato);
      if (!contato.success) {
        const invalidos = contato.error.flatten().fieldErrors;
        setErros(invalidos);
        setMensagem('Revise os campos destacados para continuar.');
        const primeiro = (['nome', 'telefone', 'email', 'ciente'] as const).find((campo) => invalidos[campo]);
        requestAnimationFrame(() => document.getElementById('agenda-' + primeiro)?.focus());
        return;
      }
    }
    if (etapa === 5) {
      void solicitar();
      return;
    }
    abrirEtapa(etapa + 1);
  }

  const resumo = {
    motivo: motivos.find(({ id }) => id === rascunho.motivoId)?.label,
    data: rascunho.data, horario: rascunho.horario,
  };

  return (
    <section className="frame agenda-shell" aria-labelledby="agenda-flow-title">
      <header className="agenda-shell-header">
        <div>
          <h2 id="agenda-flow-title">Solicitação de avaliação</h2>
          <p>{demo ? 'Preencha as seis etapas do fluxo ilustrativo.' : 'Preencha as seis etapas usando dados fictícios.'}</p>
        </div>
        <span className="agenda-demo-badge">{demo ? 'Demonstração' : 'Ambiente de testes'}</span>
      </header>

      {!encerrado && <BookingProgress etapa={etapa}/>}

      {encerrado ? (
        <div className="agenda-finished">
          <h3 tabIndex={-1} ref={titulo}>{demo ? 'Demonstração encerrada' : 'Formulário encerrado'}</h3>
          <p>{demo ? 'Os dados desta sessão foram descartados.' : 'Os campos desta página foram limpos.'}</p>
          <div className="agenda-receipt-actions">
            <button type="button" className="button" onClick={() => limpar(false)}>Iniciar novamente</button>
            <Link className="button secondary" href="/contato">Ver canais de contato</Link>
          </div>
        </div>
      ) : resultado ? (
        <div className="agenda-finished">
          <h3 tabIndex={-1} ref={titulo}>{resultado.modo === 'demonstracao' ? 'Simulação concluída' : 'Solicitação registrada'}</h3>
          <RequestReceipt resultado={resultado} resumo={resumo} reiniciar={() => limpar(false)}/>
        </div>
      ) : (
        <>
          <form className="agenda-form" aria-labelledby="agenda-stage-title" onSubmit={continuar} autoComplete="off" noValidate>
            <div className="agenda-workflow">
              <div className="agenda-stage" key={etapa}>
                <h3 ref={titulo} id="agenda-stage-title" tabIndex={-1}>{titulos[etapa][0]}</h3>
                <p className="agenda-stage-description">{titulos[etapa][1]}</p>

                {etapa === 0 && <ReasonStep motivos={motivos} valor={rascunho.motivoId} selecionar={mudarMotivo} erro={rascunho.motivoId ? undefined : mensagem}/>}
                {etapa === 1 && <DateStep hoje={hoje} limite={limite} motivoId={rascunho.motivoId} selecionada={rascunho.data}
                  servico={servico} selecionar={mudarData} modo={modo}/>}
                {etapa === 2 && rascunho.data && <TimeStep data={rascunho.data} selecionado={rascunho.horario} motivoId={rascunho.motivoId}
                  servico={servico} selecionar={mudarHorario} voltar={() => abrirEtapa(1)} modo={modo}/>}
                {etapa === 3 && <ContactStep contato={rascunho.contato} alterar={mudarContato} erros={erros} modo={modo}/>}
                {etapa === 4 && <ReviewStep resumo={resumo} contato={rascunho.contato} editar={abrirEtapa} modo={modo}/>}
                {etapa === 5 && (
                  <div className="agenda-panel-feedback">
                    <p><Icon name="info" size={21}/> {demo ? 'Ao simular, você verá o resumo final com as escolhas desta sessão.'
                      : 'O envio gera um protocolo de teste. A solicitação não confirma uma consulta.'}</p>
                    {enviando && <p role="status" className="agenda-feedback"><span className="agenda-spinner" aria-hidden="true"/>{demo ? 'Simulando envio…' : 'Enviando solicitação de teste…'}</p>}
                  </div>
                )}
                {mensagem && <p id="agenda-step-error" role="alert" className="agenda-alert"><Icon name="info" size={19}/>{mensagem}</p>}
              </div>
              <BookingSummary resumo={resumo} modo={modo}/>
            </div>

            <div className="agenda-actions">
              <button type="button" className="button secondary agenda-back" disabled={etapa === 0 || enviando}
                onClick={() => abrirEtapa(etapa - 1)}><span><Icon name="arrow" size={18}/></span> Voltar</button>
              <button type="button" className="agenda-text-button agenda-cancel" disabled={enviando && !demo} onClick={() => dialogo.current?.showModal()}>
                {demo ? 'Cancelar demonstração' : 'Encerrar formulário'}
              </button>
              <button type="submit" className="button agenda-next" disabled={enviando}>
                {etapa === 5 ? (demo ? 'Simular envio' : 'Enviar solicitação') : 'Continuar'} <Icon name="arrow" size={18}/>
              </button>
            </div>
            <p className="agenda-notice"><Icon name="info" size={22}/>
              <span>{demo ? 'Datas e horários são ilustrativos no fuso de São Paulo. Use dados fictícios. A demonstração não gera uma reserva.'
                : 'Agenda isolada no fuso de São Paulo. Use apenas dados fictícios. Este teste não confirma uma consulta.'}</span>
            </p>
          </form>
          <dialog ref={dialogo} className="agenda-dialog" aria-labelledby="agenda-cancel-title" aria-describedby="agenda-cancel-description">
            <h3 id="agenda-cancel-title">{demo ? 'Encerrar a demonstração?' : 'Encerrar este formulário?'}</h3>
            <p id="agenda-cancel-description">{demo ? 'Suas escolhas e os dados preenchidos nesta sessão serão descartados.'
              : 'Os campos desta página serão limpos. Um pedido já gravado no banco de testes continuará registrado.'}</p>
            <div className="agenda-dialog-actions">
              <button type="button" className="button secondary" onClick={() => dialogo.current?.close()}>Continuar preenchendo</button>
              <button type="button" className="button" onClick={() => { dialogo.current?.close(); limpar(true); }}>{demo ? 'Encerrar demonstração' : 'Encerrar formulário'}</button>
            </div>
          </dialog>
        </>
      )}
    </section>
  );
}
