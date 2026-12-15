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

export type AdminIconName = ComponentProps<typeof Icon>['name'];

export function PanelHeading({ title, icon, action }: { title:string; icon:AdminIconName; action?:ReactNode }) {
  return <div className="adm-panel-heading"><h2><Icon name={icon} size={21}/>{title}</h2>{action}</div>;
}

export function AdminIdentity({ title, icon, children }: { title:string; icon:AdminIconName; children:ReactNode }) {
  return <div className="adm-card adm-identity"><div className="adm-identity-icon"><Icon name={icon} size={27}/></div>
    <div><strong>{title}</strong><div className="adm-identity-meta">{children}</div></div>
  </div>;
}

export function AdminTabs<T extends string>({ label, items, value, onChange }: {
  label:string; items:readonly { value:T; label:string }[]; value:T; onChange:(value:T)=>void;
}) {
  return <div className="adm-segmented" role="group" aria-label={label}>
    {items.map((item)=><AdminButton key={item.value} aria-pressed={value===item.value}
      onClick={()=>onChange(item.value)}>{item.label}</AdminButton>)}
  </div>;
}

export function MetricGrid({ values }: { values: { label: string; value: string | number; icon?:AdminIconName; tone?:'warning'|'success'; detail?:string }[] }) {
  return <dl className="adm-metrics">
    {values.map(({ label, value, icon, tone, detail }) => <div className="adm-card adm-metric" key={label} data-tone={tone} data-icon={!!icon}>
      {icon&&<span className="adm-metric-icon"><Icon name={icon} size={22}/></span>}
      <dt>{label}</dt><dd>{value}{detail&&<small>{detail}</small>}</dd>
    </div>)}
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

export function AdminTable({ caption, columns, rows, numeric = [] }: {
  caption: string; columns: string[]; rows: { id: string; cells: ReactNode[] }[]; numeric?:readonly number[];
}) {
  return <div className="adm-table-wrap" tabIndex={0} role="region" aria-label={caption}>
    <table className="adm-table">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{columns.map((column,index) => <th key={column} scope="col" data-numeric={numeric.includes(index)}>{column}</th>)}</tr></thead>
      <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => <td key={columns[index]} data-numeric={numeric.includes(index)}>{cell}</td>)}</tr>)}</tbody>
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
