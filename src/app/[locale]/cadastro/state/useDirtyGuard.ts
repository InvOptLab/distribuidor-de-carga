"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export interface PendingNavigation {
  /** Executa a ação adiada (depois de salvar ou descartar). */
  proceed: () => void;
  /** Desiste (botão "Voltar"). */
  cancel?: () => void;
}

/**
 * Confirmação ao sair com alterações não salvas (KU1): `guard(acao)` executa na hora se não
 * há alterações; senão abre o diálogo Salvar / Descartar / Voltar. Também protege recarregar
 * ou fechar a aba (beforeunload) e cliques em links internos (sair da rota).
 */
export function useDirtyGuard(save: () => Promise<boolean>) {
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const [pending, setPending] = useState<PendingNavigation | null>(null);
  const [saving, setSaving] = useState(false);

  const guard = useCallback((action: () => void, cancel?: () => void) => {
    if (!dirtyRef.current) {
      action();
      return;
    }
    setPending({ proceed: action, cancel });
  }, []);

  const discard = useCallback(() => {
    const p = pending;
    setPending(null);
    setDirty(false);
    dirtyRef.current = false;
    p?.proceed();
  }, [pending]);

  const back = useCallback(() => {
    const p = pending;
    setPending(null);
    p?.cancel?.();
  }, [pending]);

  const saveAndContinue = useCallback(async () => {
    const p = pending;
    setSaving(true);
    try {
      const ok = await save();
      setPending(null);
      if (ok) {
        setDirty(false);
        dirtyRef.current = false;
        p?.proceed();
      } else {
        p?.cancel?.();
      }
    } finally {
      setSaving(false);
    }
  }, [pending, save]);

  // Recarregar / fechar a aba
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // Links internos (navbar etc.): intercepta antes do roteador do Next
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setPending({ proceed: () => router.push(url.pathname + url.search + url.hash) });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirty, router]);

  return {
    dirty,
    setDirty,
    guard,
    dialog: {
      open: !!pending,
      saving,
      save: saveAndContinue,
      discard,
      back,
    },
  };
}
