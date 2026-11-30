import type {
  Disciplina,
  Docente,
  Formulario,
} from "@/algoritmo/communs/interfaces/interfaces";
import { tipoNivel, textoBuscaEspelho } from "@/context/Global/utils";
import { formatCursos } from "@/app/[locale]/atribuicoes/model/text";
import { normalizeName } from "./ids";

/**
 * Busca, filtros e ordenação das listas (puro). Filtros são strings: "ativo", "nivel:pos",
 * "grupo:X", "diag:orphans"... Filtros de categorias diferentes se combinam com E; valores da
 * mesma categoria (ex.: dois níveis) com OU.
 */
export type Tipo = "docente" | "turma";

export const DOCENTE_FILTERS = [
  "ativo",
  "inativo",
  "semFormularios",
  "saldoNeg",
  "saldoPos",
] as const;
export const TURMA_FILTERS = [
  "ativa",
  "inativa",
  "noturna",
  "ingles",
  "espelho",
  "semHorario",
  "semInteressados",
  "comConflito",
] as const;

export const DOCENTE_SORTS = ["nome", "saldo", "nota", "formularios"] as const;
export const TURMA_SORTS = ["codigo", "nome", "nivel", "carga", "interessados"] as const;

export interface ListIndex {
  formsPorDocente: Map<string, number>;
  interessadosPorTurma: Map<string, number>;
}

export function buildIndex(formularios: Formulario[]): ListIndex {
  const formsPorDocente = new Map<string, number>();
  const interessadosPorTurma = new Map<string, number>();
  for (const f of formularios) {
    formsPorDocente.set(f.nome_docente, (formsPorDocente.get(f.nome_docente) ?? 0) + 1);
    interessadosPorTurma.set(
      f.id_disciplina,
      (interessadosPorTurma.get(f.id_disciplina) ?? 0) + 1,
    );
  }
  return { formsPorDocente, interessadosPorTurma };
}

function norm(s: string | undefined | null): string {
  return normalizeName(s ?? "");
}

function category(f: string): string {
  const i = f.indexOf(":");
  if (i !== -1) return f.slice(0, i);
  if (f === "ativo" || f === "inativo" || f === "ativa" || f === "inativa") return "status";
  if (f === "saldoNeg" || f === "saldoPos") return "saldo";
  return f;
}

/** Agrupa filtros por categoria: OU dentro, E entre categorias. */
function matchAll<T>(item: T, filters: string[], test: (item: T, f: string) => boolean) {
  const porCat = new Map<string, string[]>();
  for (const f of filters) {
    const c = category(f);
    porCat.set(c, [...(porCat.get(c) ?? []), f]);
  }
  for (const fs of porCat.values()) {
    if (!fs.some((f) => test(item, f))) return false;
  }
  return true;
}

export function docenteNumForms(d: Docente, idx: ListIndex): number {
  return idx.formsPorDocente.get(d.nome) ?? d.formularios?.size ?? 0;
}

export function filterDocentes(
  docentes: Docente[],
  opts: {
    q: string;
    filters: string[];
    index: ListIndex;
    diag?: (id: string) => Set<string>;
  },
): Docente[] {
  const q = norm(opts.q);
  return docentes.filter((d) => {
    if (q && !norm(`${d.nome} ${d.comentario ?? ""}`).includes(q)) return false;
    return matchAll(d, opts.filters, (doc, f) => {
      if (f === "ativo") return doc.ativo;
      if (f === "inativo") return !doc.ativo;
      if (f === "semFormularios") return docenteNumForms(doc, opts.index) === 0;
      if (f === "saldoNeg") return (doc.saldo ?? 0) < 0;
      if (f === "saldoPos") return (doc.saldo ?? 0) > 0;
      if (f.startsWith("agrupar:")) return (doc.agrupar || "") === f.slice(8);
      if (f.startsWith("diag:")) return opts.diag?.(f.slice(5)).has(doc.nome) ?? true;
      return true;
    });
  });
}

export function turmaSearchText(t: Disciplina): string {
  return [t.nome, t.codigo, t.id, formatCursos(t.cursos), t.grupo, textoBuscaEspelho(t)].join(
    " ",
  );
}

export function filterTurmas(
  turmas: Disciplina[],
  opts: {
    q: string;
    filters: string[];
    index: ListIndex;
    diag?: (id: string) => Set<string>;
  },
): Disciplina[] {
  const q = norm(opts.q);
  return turmas.filter((t) => {
    if (q && !norm(turmaSearchText(t)).includes(q)) return false;
    return matchAll(t, opts.filters, (tu, f) => {
      if (f === "ativa") return tu.ativo;
      if (f === "inativa") return !tu.ativo;
      if (f === "noturna") return tu.noturna;
      if (f === "ingles") return tu.ingles;
      if (f === "espelho") return !!tu.espelho;
      if (f === "semHorario") return !tu.horarios || tu.horarios.length === 0;
      if (f === "semInteressados") return (opts.index.interessadosPorTurma.get(tu.id) ?? 0) === 0;
      if (f === "comConflito") return (tu.conflitos?.size ?? 0) > 0;
      if (f.startsWith("nivel:")) return tipoNivel(tu) === f.slice(6);
      if (f.startsWith("grupo:")) return (tu.grupo || "") === f.slice(6);
      if (f.startsWith("diag:")) return opts.diag?.(f.slice(5)).has(tu.id) ?? true;
      return true;
    });
  });
}

/** `sort` = chave, com "-" na frente para decrescente. */
export function parseSort(sort: string | null | undefined, fallback: string) {
  const s = sort || fallback;
  return s.startsWith("-") ? { key: s.slice(1), desc: true } : { key: s, desc: false };
}

const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

export function sortDocentes(
  docentes: Docente[],
  sort: string | null | undefined,
  idx: ListIndex,
): Docente[] {
  const { key, desc } = parseSort(sort, "nome");
  const dir = desc ? -1 : 1;
  return [...docentes].sort((a, b) => {
    let r = 0;
    if (key === "saldo") r = (a.saldo ?? 0) - (b.saldo ?? 0);
    else if (key === "nota") r = (a.nota ?? -Infinity) - (b.nota ?? -Infinity) || 0;
    else if (key === "formularios") r = docenteNumForms(a, idx) - docenteNumForms(b, idx);
    return (r || collator.compare(a.nome, b.nome)) * dir;
  });
}

const NIVEL_ORDEM = { graduacao: 0, ambos: 1, pos: 2, outro: 3 } as const;

export function sortTurmas(
  turmas: Disciplina[],
  sort: string | null | undefined,
  idx: ListIndex,
): Disciplina[] {
  const { key, desc } = parseSort(sort, "codigo");
  const dir = desc ? -1 : 1;
  const porCodigo = (a: Disciplina, b: Disciplina) =>
    collator.compare(a.codigo, b.codigo) || a.turma - b.turma;
  return [...turmas].sort((a, b) => {
    let r = 0;
    if (key === "nome") r = collator.compare(a.nome, b.nome);
    else if (key === "nivel") r = NIVEL_ORDEM[tipoNivel(a)] - NIVEL_ORDEM[tipoNivel(b)];
    else if (key === "carga") r = (a.carga ?? 0) - (b.carga ?? 0);
    else if (key === "interessados")
      r =
        (idx.interessadosPorTurma.get(a.id) ?? 0) - (idx.interessadosPorTurma.get(b.id) ?? 0);
    return (r || porCodigo(a, b)) * dir;
  });
}

/** Grupos existentes (para o filtro e o Autocomplete do editor). */
export function gruposExistentes(turmas: Disciplina[]): string[] {
  return [...new Set(turmas.map((t) => t.grupo).filter(Boolean))].sort(collator.compare);
}
