"use client";

import { useCallback, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Tipo } from "../model/list";

export type ViewMode = "cards" | "table";

export interface CadastroParams {
  tipo: Tipo;
  q: string;
  filters: string[];
  sort: string | null;
  view: ViewMode;
  /** Id da turma, nome do docente ou "new". */
  edit: string | null;
}

export const NEW = "new";

/** Lê os parâmetros (puro, para testes). */
export function readParams(params: URLSearchParams): CadastroParams {
  const tipo = params.get("tipo") === "turma" ? "turma" : "docente";
  const f = params.get("f");
  return {
    tipo,
    q: params.get("q") ?? "",
    filters: f ? f.split(",").filter(Boolean) : [],
    sort: params.get("sort"),
    view: params.get("view") === "table" ? "table" : "cards",
    edit: params.get("edit"),
  };
}

/**
 * Estado da tela na URL: `?tipo=&q=&f=&sort=&view=&edit=<id>|new`. Abrir o editor usa `push`
 * (o Voltar do navegador fecha o editor); o resto usa `replace`. Recarregar reabre o item.
 */
export function useCadastroParams() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const ref = useRef(search);
  ref.current = search;

  const params = useMemo(
    () => readParams(new URLSearchParams(search.toString())),
    [search],
  );

  const update = useCallback(
    (changes: Partial<Record<keyof CadastroParams, string | null>>, push = false) => {
      const next = new URLSearchParams(ref.current.toString());
      for (const [key, value] of Object.entries(changes)) {
        const k = key === "filters" ? "f" : key;
        if (value === null || value === "" || value === undefined) next.delete(k);
        else next.set(k, value);
      }
      // Valores padrão ficam fora da URL
      if (next.get("tipo") === "docente") next.delete("tipo");
      if (next.get("view") === "cards") next.delete("view");
      const qs = next.toString();
      if (qs === ref.current.toString()) return;
      const url = qs ? `${pathname}?${qs}` : pathname;
      if (push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [pathname, router],
  );

  return {
    params,
    setTipo: useCallback(
      (tipo: Tipo) =>
        update({ tipo, edit: null, filters: null, sort: null, q: null }),
      [update],
    ),
    setQuery: useCallback((q: string) => update({ q }), [update]),
    setFilters: useCallback(
      (filters: string[]) => update({ filters: filters.join(",") }),
      [update],
    ),
    setSort: useCallback((sort: string | null) => update({ sort }), [update]),
    setView: useCallback((view: ViewMode) => update({ view }), [update]),
    openEditor: useCallback(
      (edit: string, tipo?: Tipo) =>
        update(tipo ? { edit, tipo } : { edit }, true),
      [update],
    ),
    closeEditor: useCallback(() => update({ edit: null }), [update]),
    update,
  };
}
