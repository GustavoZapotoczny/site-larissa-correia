import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { Icon } from '@/components/home/Icon';

export function AdminMark() {
  return <div className="adm-mark" aria-label="ICON Management"><strong>ICON</strong><span>MANAGEMENT SYSTEM</span></div>;
}

export function AdminButton({ className, tone = 'secondary', type = 'button', ...props }: ComponentProps<'button'> & {
  tone?: 'primary' | 'secondary' | 'plain';
}) {
  return <button type={type} className={['adm-button', 'adm-' + tone, className].filter(Boolean).join(' ')} {...props}/>;
}

export function AdminTitle({ title, description, action, category }: {
  title: string; description: string; action?: ReactNode; category?: string;
}) {
  return <header className="adm-heading">
    <div>
      <p className="adm-eyebrow">{category ?? 'ICON · Gestão integrada'}</p>
      <h1>{title}</h1>
      <p className="adm-description">{description}</p>
    </div>
    {action}
  </header>;
}

export function AdminField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <label className={className ? 'adm-field ' + className : 'adm-field'}><span>{label}</span>{children}</label>;
}

export function AdminInput({ format = 'text', ...props }: Omit<ComponentProps<'input'>, 'type'> & {
  format?: 'text' | 'email' | 'password' | 'search' | 'date' | 'time' | 'money';
}) {
  return format === 'money'
    ? <input type="text" inputMode="decimal" pattern="[0-9]+(,[0-9]{1,2})?" {...props}/>
    : <input type={format} {...props}/>;
}

export function MetricGrid({ values }: { values: { label: string; value: string | number }[] }) {
  return <dl className="adm-metrics">
    {values.map(({ label, value }) => <div className="adm-card adm-metric" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

export function AdminNotice({ children, kind = 'info' }: { children: ReactNode; kind?: 'info' | 'error' | 'success' }) {
  return <p className="adm-notice" data-kind={kind} role={kind === 'error' ? 'alert' : kind === 'success' ? 'status' : undefined}>
    <Icon name={kind === 'success' ? 'check' : 'info'} size={18}/>{children}
  </p>;
}

export function AdminEmpty({ title, description }: { title: string; description: string }) {
  return <div className="adm-empty"><Icon name="plan" size={22}/><strong>{title}</strong><p>{description}</p></div>;
}

export function AdminTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: { id: string; cells: ReactNode[] }[] }) {
  return <div className="adm-table-wrap" tabIndex={0} role="region" aria-label={caption}>
    <table className="adm-table">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => <td key={columns[index]}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

export function PlannedModule({ title, description, phase, category, categories }: {
  title: string; description: string; phase: string; category: string; categories?: readonly string[];
}) {
  return <>
    <nav className="adm-breadcrumb" aria-label="Caminho da página"><Link href="/admin">Visão geral</Link><span aria-hidden="true">/</span><span>{category}</span></nav>
    <AdminTitle title={title} description={description}/>
    <section className="adm-card adm-planned">
      <span className="adm-emblem"><Icon name="clock" size={24}/></span>
      <div>
        <span className="adm-badge">Planejado · {phase}</span>
        <h2>Disponível em uma próxima etapa</h2>
        <p>Esta área já tem lugar no menu. Os dados e as ações serão habilitados após a implementação e a revisão das permissões.</p>
        {categories && <ul className="adm-plan-categories">{categories.map((item) => <li key={item}>{item}</li>)}</ul>}
      </div>
    </section>
  </>;
}
