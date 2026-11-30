import type {
  Disciplina,
  Horario,
} from "@/algoritmo/communs/interfaces/interfaces";
import { disciplinasConflitam, horariosSobrepoem } from "@/context/Global/utils";

/** Ids das outras turmas que chocam com `turma` (O(T)). */
export function conflictsOf(
  turma: Pick<Disciplina, "id" | "horarios">,
  disciplinas: Disciplina[],
): string[] {
  if (!turma.horarios?.length) return [];
  const ids: string[] = [];
  for (const d of disciplinas) {
    if (d.id === turma.id) continue;
    if (disciplinasConflitam(turma as Disciplina, d)) ids.push(d.id);
  }
  return ids;
}

/** Choques detalhados (para a seção Conflitos do editor). */
export interface ConflictDetail {
  turma: Disciplina;
  horarios: { meu: Horario; outro: Horario }[];
}

export function conflictDetails(
  horarios: Horario[],
  disciplinas: Disciplina[],
  ignoreId?: string | null,
): ConflictDetail[] {
  if (horarios.length === 0) return [];
  const out: ConflictDetail[] = [];
  for (const d of disciplinas) {
    if (ignoreId && d.id === ignoreId) continue;
    const pares: ConflictDetail["horarios"] = [];
    for (const meu of horarios) {
      for (const outro of d.horarios ?? []) {
        if (horariosSobrepoem(meu, outro)) pares.push({ meu, outro });
      }
    }
    if (pares.length > 0) out.push({ turma: d, horarios: pares });
  }
  return out;
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

/**
 * Recalcula os conflitos de uma turma nos dois sentidos: REMOVE o id de todas as turmas e
 * reinsere só onde `disciplinasConflitam` (corrige K3). Só recria os objetos alterados.
 */
export function recomputeConflicts(
  turmaId: string,
  disciplinas: Disciplina[],
): Disciplina[] {
  const alvo = disciplinas.find((d) => d.id === turmaId);
  const chocam = new Set(alvo ? conflictsOf(alvo, disciplinas) : []);
  return disciplinas.map((d) => {
    if (d.id === turmaId) {
      return sameSet(d.conflitos ?? new Set(), chocam)
        ? d
        : { ...d, conflitos: chocam };
    }
    const tem = d.conflitos?.has(turmaId) ?? false;
    const deve = chocam.has(d.id);
    if (tem === deve) return d;
    const conflitos = new Set(d.conflitos ?? []);
    if (deve) conflitos.add(turmaId);
    else conflitos.delete(turmaId);
    return { ...d, conflitos };
  });
}

/** Remove um id do conjunto `conflitos` de todas as turmas. */
export function dropConflictRefs(
  id: string,
  disciplinas: Disciplina[],
): Disciplina[] {
  return disciplinas.map((d) => {
    if (!d.conflitos?.has(id)) return d;
    const conflitos = new Set(d.conflitos);
    conflitos.delete(id);
    return { ...d, conflitos };
  });
}

/** Recalcula os conflitos de todas as turmas (O(T²)); usado pela correção da saúde dos dados. */
export function recomputeAllConflicts(disciplinas: Disciplina[]): Disciplina[] {
  return disciplinas.map((d) => {
    const chocam = new Set(conflictsOf(d, disciplinas));
    return sameSet(d.conflitos ?? new Set(), chocam)
      ? d
      : { ...d, conflitos: chocam };
  });
}

/** Turmas cujo `conflitos` difere do recálculo. */
export function inconsistentConflictIds(disciplinas: Disciplina[]): string[] {
  return disciplinas
    .filter(
      (d) => !sameSet(d.conflitos ?? new Set(), new Set(conflictsOf(d, disciplinas))),
    )
    .map((d) => d.id);
}

/** Dois horários da MESMA turma se sobrepõem (estritamente; encostar não conta). */
export function horariosOverlapStrict(a: Horario, b: Horario): boolean {
  return a.dia === b.dia && a.inicio < b.fim && a.fim > b.inicio;
}

/** Texto gravado em `horario` a partir de `horarios`. */
export function horarioText(horarios: Horario[]): string {
  return horarios.map((h) => `${h.dia} ${h.inicio}/${h.fim}`).join(", ");
}
