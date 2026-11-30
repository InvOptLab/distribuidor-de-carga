import type { Disciplina } from "@/algoritmo/communs/interfaces/interfaces";
import {
  dropConflictRefs,
  horarioText,
  recomputeConflicts,
} from "./conflicts";
import { docentesComFormulario, rebuildDocenteMaps } from "./formularios";
import { codigoNumeroKey, newTurmaId } from "./ids";
import {
  CadastroOpError,
  type CadastroPatch,
  type CadastroState,
  type IdentifierMode,
  type TurmaDraft,
} from "./types";

function codigoNumeroExists(
  disciplinas: Disciplina[],
  codigo: string,
  numero: number,
  ignoreId?: string | null,
): boolean {
  const key = codigoNumeroKey(codigo, numero);
  return disciplinas.some(
    (d) => d.id !== ignoreId && codigoNumeroKey(d.codigo, d.turma) === key,
  );
}

function assertCodigoNumero(
  disciplinas: Disciplina[],
  draft: TurmaDraft,
  ignoreId?: string | null,
) {
  if (codigoNumeroExists(disciplinas, draft.codigo, draft.turma, ignoreId)) {
    throw new CadastroOpError("classExists", {
      number: draft.turma,
      code: draft.codigo.trim(),
    });
  }
}

/** Converte uma turma salva em rascunho. */
export function turmaToDraft(turma: Disciplina): TurmaDraft {
  return {
    id: turma.id,
    codigo: turma.codigo,
    turma: turma.turma,
    nome: turma.nome,
    cursos: turma.cursos ?? "",
    ementa: turma.ementa ?? "",
    nivel: turma.nivel ?? "",
    grupo: turma.grupo ?? "",
    carga: turma.carga,
    noturna: turma.noturna,
    ingles: turma.ingles,
    ativo: turma.ativo,
    horarios: (turma.horarios ?? []).map((h) => ({ ...h })),
  };
}

/** K-B18: preserva trava, espelho, uuid e prioridade (sem campo na tela; padrão 1). */
function buildTurma(id: string, draft: TurmaDraft, base?: Disciplina): Disciplina {
  const horarios = draft.horarios.map((h) => ({ ...h }));
  return {
    ...(base ?? {}),
    id,
    codigo: draft.codigo.trim(),
    turma: draft.turma,
    nome: draft.nome.trim(),
    horario: horarioText(horarios),
    horarios,
    cursos: draft.cursos.trim(),
    ementa: draft.ementa.trim(),
    nivel: draft.nivel.trim(),
    prioridade: base?.prioridade ?? 1,
    noturna: draft.noturna,
    ingles: draft.ingles,
    ativo: draft.ativo,
    conflitos: base?.conflitos ?? new Set<string>(),
    trava: base?.trava ?? false,
    grupo: draft.grupo.trim(),
    carga: draft.carga,
  } as Disciplina;
}

function validateRequired(draft: TurmaDraft) {
  if (!draft.codigo.trim() || !draft.nome.trim()) {
    throw new CadastroOpError("nameRequired");
  }
  if (draft.horarios.length === 0) throw new CadastroOpError("scheduleRequired");
}

/** Cria uma turma: id no formato único, código+número único, conflitos e atribuição vazia. */
export function createTurma(
  state: CadastroState,
  draft: TurmaDraft,
  now: number = Date.now(),
): { patch: CadastroPatch; id: string } {
  validateRequired(draft);
  assertCodigoNumero(state.disciplinas, draft);
  const id = newTurmaId(
    draft.codigo,
    draft.turma,
    state.disciplinas.map((d) => d.id),
    now,
  );
  const nova = buildTurma(id, draft);
  const disciplinas = recomputeConflicts(id, [...state.disciplinas, nova]);
  return {
    id,
    patch: {
      disciplinas,
      atribuicoes: [
        ...state.atribuicoes.filter((a) => a.id_disciplina !== id),
        { id_disciplina: id, docentes: [] },
      ],
    },
  };
}

/**
 * Troca o id de uma turma mantendo TODAS as referências: disciplinas, `conflitos` das outras,
 * formulários (array e Maps), atribuições e travas.
 */
export function changeTurmaId(
  state: CadastroState,
  oldId: string,
  newId: string,
): CadastroPatch {
  const id = newId.trim();
  if (!state.disciplinas.some((d) => d.id === oldId)) {
    throw new CadastroOpError("notFound");
  }
  if (!id) throw new CadastroOpError("nameRequired");
  if (id === oldId) return {};
  if (state.disciplinas.some((d) => d.id === id)) {
    throw new CadastroOpError("idExists", { id });
  }
  const afetados = docentesComFormulario(
    state.docentes,
    state.formularios,
    new Set([oldId]),
  );
  const formularios = state.formularios.map((f) =>
    f.id_disciplina === oldId ? { ...f, id_disciplina: id } : f,
  );
  return {
    disciplinas: state.disciplinas.map((d) => {
      if (d.id === oldId) return { ...d, id };
      if (!d.conflitos?.has(oldId)) return d;
      const conflitos = new Set(d.conflitos);
      conflitos.delete(oldId);
      conflitos.add(id);
      return { ...d, conflitos };
    }),
    formularios,
    docentes: rebuildDocenteMaps(state.docentes, formularios, afetados),
    atribuicoes: state.atribuicoes.map((a) =>
      a.id_disciplina === oldId ? { ...a, id_disciplina: id } : a,
    ),
    travas: state.travas.map((c) =>
      c.id_disciplina === oldId ? { ...c, id_disciplina: id } : c,
    ),
  };
}

/**
 * Salva a edição de uma turma. Recalcula conflitos removendo e reinserindo (corrige K3).
 * Se o id mudou, `mode` decide (K-B19):
 *  - rename (padrão) e replace: troca o id com migração completa (corrige K5);
 *  - duplicate: mantém a original e cria outra — exige código+número únicos (corrige K6).
 */
export function updateTurma(
  state: CadastroState,
  originalId: string,
  draft: TurmaDraft,
  mode: IdentifierMode = "rename",
): { patch: CadastroPatch; id: string } {
  const original = state.disciplinas.find((d) => d.id === originalId);
  if (!original) throw new CadastroOpError("notFound");
  validateRequired(draft);
  const id = (draft.id ?? originalId).trim() || originalId;

  if (id !== originalId && mode === "duplicate") {
    if (state.disciplinas.some((d) => d.id === id)) {
      throw new CadastroOpError("idExists", { id });
    }
    assertCodigoNumero(state.disciplinas, draft);
    const nova = buildTurma(id, draft, {
      ...original,
      conflitos: new Set(),
      trava: false,
    });
    const copias = state.formularios
      .filter((f) => f.id_disciplina === originalId)
      .map((f) => ({ ...f, id_disciplina: id }));
    const formularios = [...state.formularios, ...copias];
    return {
      id,
      patch: {
        disciplinas: recomputeConflicts(id, [...state.disciplinas, nova]),
        atribuicoes: [...state.atribuicoes, { id_disciplina: id, docentes: [] }],
        formularios,
        docentes: rebuildDocenteMaps(
          state.docentes,
          formularios,
          copias.map((f) => f.nome_docente),
        ),
      },
    };
  }

  assertCodigoNumero(state.disciplinas, draft, originalId);
  const base: CadastroState =
    id !== originalId
      ? { ...state, ...changeTurmaId(state, originalId, id) }
      : state;
  const atual = base.disciplinas.find((d) => d.id === id)!;
  const nova = buildTurma(id, draft, atual);
  const disciplinas = recomputeConflicts(
    id,
    base.disciplinas.map((d) => (d.id === id ? nova : d)),
  );
  const patch: CadastroPatch = { disciplinas };
  for (const k of ["formularios", "docentes", "atribuicoes", "travas"] as const) {
    if (base[k] !== state[k]) (patch as Record<string, unknown>)[k] = base[k];
  }
  return { id, patch };
}

/** Próximo número de turma livre para o código (usado por "Duplicar"). */
export function nextTurmaNumero(
  disciplinas: Disciplina[],
  codigo: string,
  from: number,
): number {
  let n = Math.max(1, from + 1);
  while (codigoNumeroExists(disciplinas, codigo, n)) n++;
  return n;
}

/**
 * Duplica uma turma (número + 1 por padrão): copia formulários (array e Maps) e cria a
 * atribuição vazia. Não copia atribuições nem travas.
 */
export function duplicateTurma(
  state: CadastroState,
  id: string,
  overrides: Partial<TurmaDraft> = {},
  now: number = Date.now(),
): { patch: CadastroPatch; id: string } {
  const original = state.disciplinas.find((d) => d.id === id);
  if (!original) throw new CadastroOpError("notFound");
  const draft: TurmaDraft = {
    ...turmaToDraft(original),
    turma: nextTurmaNumero(state.disciplinas, original.codigo, original.turma),
    ...overrides,
    id: undefined,
  };
  assertCodigoNumero(state.disciplinas, draft);
  const novoId = newTurmaId(
    draft.codigo,
    draft.turma,
    state.disciplinas.map((d) => d.id),
    now,
  );
  // espelho/uuid identificam a turma original: não vão para a cópia
  const { espelho: _e, uuid: _u, ...resto } = original;
  const nova = buildTurma(novoId, draft, {
    ...resto,
    conflitos: new Set(),
    trava: false,
  } as Disciplina);
  const copias = state.formularios
    .filter((f) => f.id_disciplina === id)
    .map((f) => ({ ...f, id_disciplina: novoId }));
  const formularios = [...state.formularios, ...copias];
  return {
    id: novoId,
    patch: {
      disciplinas: recomputeConflicts(novoId, [...state.disciplinas, nova]),
      atribuicoes: [...state.atribuicoes, { id_disciplina: novoId, docentes: [] }],
      formularios,
      docentes: rebuildDocenteMaps(
        state.docentes,
        formularios,
        copias.map((f) => f.nome_docente),
      ),
    },
  };
}

/**
 * Exclui turmas com cascata (corrige K2): id fora de `conflitos` das outras; formulários
 * (array e Maps); atribuições; travas com `id_disciplina` (Column, ColumnCell, Cell).
 */
export function removeTurmas(
  state: CadastroState,
  ids: Iterable<string>,
): CadastroPatch {
  const alvo = new Set(ids);
  if (alvo.size === 0) return {};
  const afetados = docentesComFormulario(state.docentes, state.formularios, alvo);
  let disciplinas = state.disciplinas.filter((d) => !alvo.has(d.id));
  for (const id of alvo) disciplinas = dropConflictRefs(id, disciplinas);
  const formularios = state.formularios.filter((f) => !alvo.has(f.id_disciplina));
  return {
    disciplinas,
    formularios,
    docentes: rebuildDocenteMaps(state.docentes, formularios, afetados),
    atribuicoes: state.atribuicoes.filter((a) => !alvo.has(a.id_disciplina)),
    travas: state.travas.filter(
      (c) => !(c.id_disciplina !== undefined && alvo.has(c.id_disciplina)),
    ),
  };
}

export function removeTurma(state: CadastroState, id: string): CadastroPatch {
  return removeTurmas(state, [id]);
}

export function setTurmasAtivo(
  state: CadastroState,
  ids: Iterable<string>,
  ativo: boolean,
): CadastroPatch {
  const alvo = new Set(ids);
  return {
    disciplinas: state.disciplinas.map((d) =>
      alvo.has(d.id) && d.ativo !== ativo ? { ...d, ativo } : d,
    ),
  };
}

export function setTurmasGrupo(
  state: CadastroState,
  ids: Iterable<string>,
  grupo: string,
): CadastroPatch {
  const alvo = new Set(ids);
  const g = grupo.trim();
  return {
    disciplinas: state.disciplinas.map((d) =>
      alvo.has(d.id) && d.grupo !== g ? { ...d, grupo: g } : d,
    ),
  };
}
