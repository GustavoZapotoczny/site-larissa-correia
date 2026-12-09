import { clinica } from '@/content/clinica';
import { Icon } from './Icon';

const generalQuestions = [
  ['A avaliação tem custo?', 'Essa informação será confirmada diretamente com a clínica.'],
  ['Clareamento deixa os dentes sensíveis?', 'A sensibilidade varia de pessoa para pessoa. A equipe pode orientar sobre riscos e cuidados após avaliar seu caso.'],
  ['Quanto tempo dura um clareamento?', 'O tempo depende da técnica indicada e das características de cada paciente.'],
  ['Atende convênio?', 'Consulte a clínica para confirmar convênios e formas de pagamento.'],
  ['Atende crianças?', 'Confirme a disponibilidade de atendimento infantil diretamente com a clínica.'],
];

const contactQuestions = [
  ['Como agendo uma avaliação?', clinica.whatsapp
    ? 'Escolha o motivo do atendimento e continue pelo WhatsApp.'
    : 'Quando o canal de agendamento estiver disponível, escolha o motivo do atendimento e continue pelo WhatsApp.'],
  ['Onde encontro o endereço e os horários?', 'Consulte o bloco Localização e horários nesta página. Os dados são exibidos conforme a confirmação da clínica.'],
];

export function ClinicFaq({ contact = false }: { contact?: boolean }) {
  const questions = contact ? [...contactQuestions, ...generalQuestions] : generalQuestions;
  return (
    <section className="section faq" id="duvidas" aria-labelledby="faq-title">
      <div className="frame split faq-layout" data-reveal>
        <div>
          <p className="eyebrow">Perguntas frequentes</p>
          <h2 id="faq-title">Dúvidas? Vamos conversar.</h2>
        </div>
        <div className="faq-items">
          {questions.map(([question, answer]) => <details key={question} name="clinic-faq">
            <summary>{question}<span className="faq-toggle"><Icon name="plus" size={17}/></span></summary>
            <p className="muted">{answer}</p>
          </details>)}
        </div>
      </div>
    </section>
  );
}
