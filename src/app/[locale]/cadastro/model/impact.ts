import type { CadastroState } from "./types";

/** O que uma exclusão/renomeação toca (mostrado no ImpactDialog). */
export interface Impact {
  formularios: number;
  atribuicoes: number;
  travas: number;
  conflitos: number;
}

export const EMPTY_IMPACT: Impact = {
  formularios: 0,
  atribuicoes: 0,
  travas: 0,
  conflitos: 0,
};

/**
 * Docentes: formulários deles, turmas em que aparecem na solução atual e travas com o nome.
 */
export function docentesImpact(
  state: CadastroState,
  nomes: Iterable<string>,
): Impact {
  const alvo = new Set(nomes);
  let atribuicoes = 0;
  for (const a of state.atribuicoes) {
    for (const n of a.docentes) if (alvo.has(n)) atribuicoes++;
  }
  return {
    formularios: state.formularios.filter((f) => alvo.has(f.nome_docente)).length,
    atribuicoes,
    travas: state.travas.filter(
      (c) => c.nome_docente !== undefined && alvo.has(c.nome_docente),
    ).length,
    conflitos: 0,
  };
}

/**
 * Turmas: formulários, docentes atribuídos na solução atual, travas e turmas que guardam o id
 * em `conflitos` (fora do próprio conjunto).
 */
export function turmasImpact(
  state: CadastroState,
  ids: Iterable<string>,
): Impact {
  const alvo = new Set(ids);
  let atribuicoes = 0;
  for (const a of state.atribuicoes) {
    if (alvo.has(a.id_disciplina)) atribuicoes += a.docentes.length;
  }
  let conflitos = 0;
  for (const d of state.disciplinas) {
    if (alvo.has(d.id)) continue;
    for (const id of alvo) if (d.conflitos?.has(id)) conflitos++;
  }
  return {
    formularios: state.formularios.filter((f) => alvo.has(f.id_disciplina)).length,
    atribuicoes,
    travas: state.travas.filter(
      (c) => c.id_disciplina !== undefined && alvo.has(c.id_disciplina),
    ).length,
    conflitos,
  };
}

export function isEmptyImpact(i: Impact): boolean {
  return i.formularios + i.atribuicoes + i.travas + i.conflitos === 0;
}
