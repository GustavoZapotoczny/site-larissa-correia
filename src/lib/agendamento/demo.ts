import { diaDaSemana, diasDoMes } from './calendar';
import { agendamentoDemo, type AgendaCenario, type DateKey, type Horario, type ServicoAgendamento } from './types';
import { contatoSchema } from './validation';

const perfilIlustrativo = {
  janelas: [{ inicio: 9 * 60, fim: 11 * 60 }, { inicio: 14 * 60, fim: 16 * 60 }],
  duracaoMinutos: 30,
  intervaloMinutos: 0,
  capacidade: 1,
};

function aguardar(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const abortar = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abortar);
      resolve();
    }, ms);
    signal.addEventListener('abort', abortar, { once: true });
  });
}

function horariosDoDia(data: DateKey): Horario[] {
  const { janelas, duracaoMinutos, intervaloMinutos, capacidade } = perfilIlustrativo;
  return janelas.flatMap(({ inicio, fim }) => {
    const horarios: Horario[] = [];
    for (let minuto = inicio; minuto + duracaoMinutos <= fim; minuto += duracaoMinutos + intervaloMinutos) {
      const inicio = `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;
      horarios.push({
        id: `${data}/${inicio}`, inicio, duracaoMinutos,
        padraoIntervaloMinutos: intervaloMinutos, vagasRestantes: inicio === '15:30' ? 0 : capacidade,
      });
    }
    return horarios;
  });
}

export function criarServicoDemo(hoje: DateKey, limite: DateKey, cenario?: AgendaCenario): ServicoAgendamento {
  if (!agendamentoDemo) throw new Error('O serviço demonstrativo requer o ambiente de desenvolvimento.');

  let falharDisponibilidade = cenario === 'falha-disponibilidade';
  let falharEnvio = cenario === 'falha-envio';

  function disponivel(data: DateKey) {
    const semana = diaDaSemana(data);
    const dia = Number(data.slice(-2));
    return data >= hoje && data <= limite && semana > 0 && semana < 6 && dia % 9 !== 0;
  }

  return {
    async consultarDias({ mes }, signal) {
      await aguardar(270, signal);
      if (falharDisponibilidade) {
        falharDisponibilidade = false;
        throw new Error('Falha ilustrativa de disponibilidade.');
      }
      return diasDoMes(mes).map((data) => ({ data, disponivel: disponivel(data) }));
    },
    async consultarHorarios({ data }, signal) {
      await aguardar(290, signal);
      return cenario === 'sem-horarios' || !disponivel(data) ? [] : horariosDoDia(data);
    },
    async solicitar({ data, horarioId, contato }, signal) {
      await aguardar(550, signal);
      if (falharEnvio) {
        falharEnvio = false;
        throw new Error('Falha ilustrativa de envio.');
      }
      if (!contatoSchema.safeParse(contato).success || !disponivel(data) ||
          !horariosDoDia(data).some((hora) => hora.id === horarioId && hora.vagasRestantes > 0)) {
        throw new Error('Dados inválidos para a simulação.');
      }
      return { modo: 'demonstracao' };
    },
  };
}
