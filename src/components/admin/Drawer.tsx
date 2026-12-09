'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from '@/components/home/Icon';
import { AdminButton } from './Primitives';

export function AdminDrawer({ title, open, close, children }: {
  title: string; open: boolean; close: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (open && !panel.open) panel.showModal();
    if (!open && panel.open) panel.close();
  }, [open]);
  return <dialog ref={dialog} className="adm-drawer" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <header><h2 id={titleId}>{title}</h2>
      <AdminButton aria-label="Fechar painel" onClick={close}><Icon name="close" size={19}/></AdminButton>
    </header>
    {children}
  </dialog>;
}
