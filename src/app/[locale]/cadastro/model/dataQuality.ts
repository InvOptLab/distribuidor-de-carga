import { inconsistentConflictIds, recomputeAllConflicts } from "./conflicts";
import { rebuildDocenteMaps } from "./formularios";
import { codigoNumeroKey, normalizeName } from "./ids";
import type { CadastroPatch, CadastroState } from "./types";

export type DiagnosticId =
  | "docentesSemFormulario"
  | "turmasSemInteressados"
  | "turmasSemHorario"
  | "turmasSemCarga"
  | "orphans"
  | "conflitosInconsistentes"
  | "codigoNumeroDuplicado"
  | "nomesParecidos"
  | "cursosHtml";

export interface Diagnostic {
  id: DiagnosticId;
  count: number;
  /** Lista onde "Ver" aplica o filtro; null quando não há itens a mostrar. */
  tipo: "docente" | "turma" | null;
  /** Nomes (docente) ou ids (turma) envolvidos. */
  keys: string[];
  /** Correção disponível. */
  fix?: "orphans" | "conflicts";
  /** Informativo (não conta no chip do cabeçalho). */
  info?: boolean;
}

export interface OrphanReport {
  formularios: number;
  atribuicoes: number;
  travas: number;
  maps: number;
}

export function orphanReport(state: CadastroState): OrphanReport {
  const docentes = new Set(state.docentes.map((d) => d.nome));
  const turmas = new Set(state.disciplinas.map((d) => d.id));
  let atribuicoes = 0;
  for (const a of state.atribuicoes) {
    if (!turmas.has(a.id_disciplina)) atribuicoes += 1;
    else for (const n of a.docentes) if (!docentes.has(n)) atribuicoes++;
  }
  let maps = 0;
  const doArray = new Map<string, Map<string, number>>();
  for (const f of state.formularios) {
    if (!doArray.has(f.nome_docente)) doArray.set(f.nome_docente, new Map());
    doArray.get(f.nome_docente)!.set(f.id_disciplina, f.prioridade);
  }
  for (const d of state.docentes) {
    const esperado = doArray.get(d.nome) ?? new Map<string, number>();
    for (const [id, p] of d.formularios ?? []) {
      if (!turmas.has(id) || esperado.get(id) !== p) maps++;
    }
    for (const id of esperado.keys()) {
      if (turmas.has(id) && !d.formularios?.has(id)) maps++;
    }
  }
  return {
    formularios: state.formularios.filter(
      (f) => !docentes.has(f.nome_docente) || !turmas.has(f.id_disciplina),
    ).length,
    atribuicoes,
    travas: state.travas.filter(
      (c) =>
        (c.id_disciplina !== undefined && !turmas.has(c.id_disciplina)) ||
        (c.nome_docente !== undefined && !docentes.has(c.nome_docente)),
    ).length,
    maps,
  };
}

export function orphanTotal(r: OrphanReport): number {
  return r.formularios + r.atribuicoes + r.travas + r.maps;
}

/** Limpeza das referências órfãs (com prévia e desfazer na UI). */
export function fixOrphans(state: CadastroState): CadastroPatch {
  const docentes = new Set(state.docentes.map((d) => d.nome));
  const turmas = new Set(state.disciplinas.map((d) => d.id));
  const formularios = state.formularios.filter(
    (f) => docentes.has(f.nome_docente) && turmas.has(f.id_disciplina),
  );
  return {
    formularios,
    docentes: rebuildDocenteMaps(state.docentes, formularios, docentes),
    atribuicoes: state.atribuicoes
      .filter((a) => turmas.has(a.id_disciplina))
      .map((a) =>
        a.docentes.every((n) => docentes.has(n))
          ? a
          : { ...a, docentes: a.docentes.filter((n) => docentes.has(n)) },
      ),
    travas: state.travas.filter(
      (c) =>
        (c.id_disciplina === undefined || turmas.has(c.id_disciplina)) &&
        (c.nome_docente === undefined || docentes.has(c.nome_docente)),
    ),
  };
}

export function fixConflicts(state: CadastroState): CadastroPatch {
  return { disciplinas: recomputeAllConflicts(state.disciplinas) };
}

const HTML_RE = /<[^>]+>|&[a-z#0-9]+;/i;

/** Diagnósticos de saúde dos dados (somente leitura). */
export function diagnose(state: CadastroState): Diagnostic[] {
  const comForm = new Set(state.formularios.map((f) => f.nome_docente));
  const interessados = new Set(state.formularios.map((f) => f.id_disciplina));

  const docentesSemFormulario = state.docentes
    .filter((d) => d.ativo && !comForm.has(d.nome))
    .map((d) => d.nome);
  const turmasSemInteressados = state.disciplinas
    .filter((d) => d.ativo && !interessados.has(d.id))
    .map((d) => d.id);
  const turmasSemHorario = state.disciplinas
    .filter((d) => !d.horarios || d.horarios.length === 0)
    .map((d) => d.id);
  const turmasSemCarga = state.disciplinas
    .filter((d) => d.carga === undefined || d.carga === null)
    .map((d) => d.id);

  const orphans = orphanReport(state);
  const inconsistentes = inconsistentConflictIds(state.disciplinas);

  const porChave = new Map<string, string[]>();
  for (const d of state.disciplinas) {
    const k = codigoNumeroKey(d.codigo, d.turma);
    porChave.set(k, [...(porChave.get(k) ?? []), d.id]);
  }
  const duplicados = [...porChave.values()].filter((ids) => ids.length > 1).flat();

  const porNome = new Map<string, string[]>();
  for (const d of state.docentes) {
    const k = normalizeName(d.nome);
    porNome.set(k, [...(porNome.get(k) ?? []), d.nome]);
  }
  const parecidos = [...porNome.values()].filter((n) => n.length > 1).flat();

  const cursosHtml = state.disciplinas
    .filter((d) => HTML_RE.test(d.cursos ?? ""))
    .map((d) => d.id);

  return [
    { id: "orphans", count: orphanTotal(orphans), tipo: null, keys: [], fix: "orphans" },
    {
      id: "conflitosInconsistentes",
      count: inconsistentes.length,
      tipo: "turma",
      keys: inconsistentes,
      fix: "conflicts",
    },
    { id: "codigoNumeroDuplicado", count: duplicados.length, tipo: "turma", keys: duplicados },
    { id: "nomesParecidos", count: parecidos.length, tipo: "docente", keys: parecidos },
    {
      id: "docentesSemFormulario",
      count: docentesSemFormulario.length,
      tipo: "docente",
      keys: docentesSemFormulario,
    },
    {
      id: "turmasSemInteressados",
      count: turmasSemInteressados.length,
      tipo: "turma",
      keys: turmasSemInteressados,
    },
    { id: "turmasSemHorario", count: turmasSemHorario.length, tipo: "turma", keys: turmasSemHorario },
    { id: "turmasSemCarga", count: turmasSemCarga.length, tipo: "turma", keys: turmasSemCarga },
    { id: "cursosHtml", count: cursosHtml.length, tipo: "turma", keys: cursosHtml, info: true },
  ];
}

/** Total de problemas (sem os informativos) para o chip do cabeçalho. */
export function problemCount(diags: Diagnostic[]): number {
  return diags.filter((d) => !d.info).reduce((s, d) => s + d.count, 0);
}

/** Itens com algum problema (⚠ nos cards). */
export function problemKeys(diags: Diagnostic[]): {
  docentes: Set<string>;
  turmas: Set<string>;
} {
  const docentes = new Set<string>();
  const turmas = new Set<string>();
  for (const d of diags) {
    if (d.info) continue;
    const alvo = d.tipo === "docente" ? docentes : d.tipo === "turma" ? turmas : null;
    if (alvo) for (const k of d.keys) alvo.add(k);
  }
  return { docentes, turmas };
}
