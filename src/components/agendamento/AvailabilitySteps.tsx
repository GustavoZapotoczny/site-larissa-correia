'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/home/Icon';
import {
  dataPorExtenso, diaDaSemana, diasDoMes, inicioDoMes, mesDe, nomeDoMes, somarDias, somarMeses,
} from '@/lib/agendamento/calendar';
import { FalhaAgenda } from '@/lib/agendamento/protocolo-api';
import type { DateKey, Horario, ModoFormulario, ServicoAgendamento } from '@/lib/agendamento/types';

function useDisponibilidade<T>(carregar: (signal: AbortSignal) => Promise<T>) {
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<{
    carregar: typeof carregar;
    tentativa: number;
    estado: { tipo: 'pronto'; dados: T } | { tipo: 'erro'; mensagem?: string };
  }>();

  useEffect(() => {
    const controller = new AbortController();
    carregar(controller.signal).then((dados) => {
      if (!controller.signal.aborted) setResultado({ carregar, tentativa, estado: { tipo: 'pronto', dados } });
    }).catch((erro: unknown) => {
      if (!controller.signal.aborted) setResultado({
        carregar, tentativa, estado: { tipo: 'erro', mensagem: erro instanceof FalhaAgenda ? erro.message : undefined },
      });
    });
    return () => controller.abort();
  }, [carregar, tentativa]);

  const estado = resultado?.carregar === carregar && resultado.tentativa === tentativa
    ? resultado.estado : { tipo: 'carregando' } as const;
  return { estado, recarregar: () => setTentativa((atual) => atual + 1) };
}

function DisponibilidadePendente({ texto }: { texto: string }) {
  return <p className="agenda-feedback" role="status"><span className="agenda-spinner" aria-hidden="true"/>{texto}</p>;
}

function FalhaDisponibilidade({ texto, recarregar }: { texto: string; recarregar: () => void }) {
  return (
    <div className="agenda-panel-feedback">
      <p role="alert">{texto}</p>
      <button className="button secondary" type="button" onClick={recarregar}>Tentar novamente</button>
    </div>
  );
}

const semana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function DateStep({ hoje, limite, selecionada, motivoId, servico, selecionar, modo }: {
  hoje: DateKey; limite: DateKey; selecionada: DateKey | null; motivoId: string;
  servico: ServicoAgendamento; selecionar: (data: DateKey) => void; modo: ModoFormulario;
}) {
  const demo = modo === 'demonstracao';
  const primeiroMes = mesDe(hoje);
  const ultimoMes = mesDe(limite);
  const [mes, setMes] = useState(mesDe(selecionada ?? hoje));
  const [foco, setFoco] = useState(selecionada ?? hoje);
  const focoPendente = useRef(false);
  const grade = useRef<HTMLTableElement>(null);
  const carregar = useCallback((signal: AbortSignal) => servico.consultarDias({ mes, motivoId }, signal),
    [servico, mes, motivoId]);
  const { estado, recarregar } = useDisponibilidade(carregar);
  const pronto = estado.tipo === 'pronto';

  useEffect(() => {
    if (pronto && focoPendente.current) {
      focoPendente.current = false;
      grade.current?.querySelector<HTMLButtonElement>(`[data-date="${foco}"]`)?.focus();
    }
  }, [foco, pronto]);

  function mudarMes(delta: number) {
    const alvo = somarMeses(mes, delta);
    if (alvo < primeiroMes || alvo > ultimoMes) return;
    const dados = diasDoMes(alvo);
    setMes(alvo);
    setFoco(alvo === primeiroMes ? hoje : dados[Math.min(Number(foco.slice(-2)), dados.length) - 1]);
  }

  function teclar(event: KeyboardEvent<HTMLButtonElement>, data: DateKey) {
    const dia = diaDaSemana(data);
    const deslocamentos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -dia, End: 6 - dia };
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      const direcao = event.key === 'PageUp' ? -1 : 1;
      const alvo = somarMeses(mes, direcao);
      if (alvo >= primeiroMes && alvo <= ultimoMes) {
        focoPendente.current = true;
        mudarMes(direcao);
      }
      return;
    }
    if (!Object.hasOwn(deslocamentos, event.key)) return;
    event.preventDefault();
    const alvo = somarDias(data, deslocamentos[event.key]);
    const novoMes = mesDe(alvo);
    if (novoMes < primeiroMes || novoMes > ultimoMes || data === alvo) return;
    focoPendente.current = true;
    setMes(novoMes);
    setFoco(alvo);
  }

  const deslocamento = diaDaSemana(inicioDoMes(mes));
  const dias = estado.tipo === 'pronto' ? estado.dados : [];
  const totalCelulas = Math.ceil((deslocamento + dias.length) / 7) * 7;
  const linhas = Array.from({ length: totalCelulas / 7 }, (_, linha) =>
    Array.from({ length: 7 }, (_, coluna) => dias[linha * 7 + coluna - deslocamento]));

  return (
    <div className="agenda-dates">
      <div className="agenda-calendar">
        <div className="agenda-month">
          <button type="button" aria-label="Mês anterior" disabled={mes <= primeiroMes} onClick={() => mudarMes(-1)}>
            <span><Icon name="chevron" size={18}/></span>
          </button>
          <p aria-live="polite">{nomeDoMes(mes)}</p>
          <button type="button" aria-label="Próximo mês" disabled={mes >= ultimoMes} onClick={() => mudarMes(1)}>
            <Icon name="chevron" size={18}/>
          </button>
        </div>
        {estado.tipo === 'carregando' && <DisponibilidadePendente texto={demo ? 'Carregando datas ilustrativas…' : 'Consultando datas…'}/>}
        {estado.tipo === 'erro' && <FalhaDisponibilidade texto={estado.mensagem ?? 'Não foi possível carregar as datas.'} recarregar={recarregar}/>}
        {pronto && (
          <table className="agenda-days" aria-label={`Calendário: ${nomeDoMes(mes)}`} ref={grade}>
            <thead><tr>{semana.map((dia) => <th scope="col" key={dia}>{dia}</th>)}</tr></thead>
            <tbody>
              {linhas.map((linha, indice) => (
                <tr key={indice}>
                  {linha.map((dia, coluna) => (
                    <td key={coluna}>
                      {dia && (
                        <button type="button" data-date={dia.data} tabIndex={foco === dia.data ? 0 : -1}
                          aria-label={dataPorExtenso(dia.data, true)}
                          aria-current={dia.data === hoje ? 'date' : undefined}
                          aria-disabled={!dia.disponivel} aria-pressed={selecionada === dia.data}
                          onFocus={() => setFoco(dia.data)}
                          onKeyDown={(event) => teclar(event, dia.data)}
                          onClick={() => dia.disponivel && selecionar(dia.data)}>
                          {Number(dia.data.slice(-2))}
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pronto && !dias.some((dia) => dia.disponivel) &&
          <p className="muted" role="status">Nenhuma data disponível neste mês. Escolha outro mês.</p>}
      </div>
      <ul className="agenda-calendar-legend">
        <li><span data-legenda="selecionada"/>Selecionada</li>
        <li><span data-legenda="disponivel"/>Disponível</li>
        <li><span data-legenda="indisponivel"/>Indisponível</li>
        <li><span data-legenda="hoje"/>Hoje</li>
      </ul>
    </div>
  );
}

export function TimeStep({ data, selecionado, motivoId, servico, selecionar, voltar, modo }: {
  data: DateKey; selecionado: Horario | null; motivoId: string; servico: ServicoAgendamento;
  selecionar: (hora: Horario) => void; voltar: () => void; modo: ModoFormulario;
}) {
  const carregar = useCallback((signal: AbortSignal) => servico.consultarHorarios({ data, motivoId }, signal),
    [servico, data, motivoId]);
  const { estado, recarregar } = useDisponibilidade(carregar);

  if (estado.tipo === 'carregando') return <DisponibilidadePendente texto={modo === 'demonstracao' ? 'Carregando horários ilustrativos…' : 'Consultando horários…'}/>;
  if (estado.tipo === 'erro') return <FalhaDisponibilidade texto={estado.mensagem ?? 'Não foi possível carregar os horários.'} recarregar={recarregar}/>;
  if (!estado.dados.some((horario) => horario.vagasRestantes > 0)) {
    return (
      <div className="agenda-panel-feedback">
        <p role="status">Nenhum horário disponível para esta data.</p>
        <button type="button" className="button secondary" onClick={voltar}>Escolher outra data</button>
      </div>
    );
  }

  const periodos = [
    { nome: 'Manhã', icon: 'sun', horarios: estado.dados.filter(({ inicio }) => inicio < '12:00') },
    { nome: 'Tarde', icon: 'sun', horarios: estado.dados.filter(({ inicio }) => inicio >= '12:00') },
  ];

  return (
    <div className="agenda-times">
      <p className="agenda-time-date"><Icon name="calendar" size={20}/>{dataPorExtenso(data, true)}</p>
      <div className="agenda-periods">
        {periodos.filter(({ horarios }) => horarios.length > 0).map(({ nome, icon, horarios }) => (
          <fieldset key={nome}>
            <legend><Icon name={icon} size={21}/>{nome}</legend>
            <div className="agenda-slot-grid">
              {horarios.map((horario) => (
                <button type="button" key={horario.id} aria-pressed={horario.id === selecionado?.id}
                  disabled={horario.vagasRestantes <= 0}
                  onClick={() => selecionar(horario)}>{horario.inicio}</button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </div>
  );
}
