import type {
  Docente,
  Formulario,
} from "@/algoritmo/communs/interfaces/interfaces";

/**
 * `Docente.formularios` (Map) é derivado do array global: reconstrói o Map dos docentes
 * indicados a partir de `formularios`. A estrutura persistida não muda.
 */
export function rebuildDocenteMaps(
  docentes: Docente[],
  formularios: Formulario[],
  nomes: Iterable<string>,
): Docente[] {
  const alvo = new Set(nomes);
  if (alvo.size === 0) return docentes;
  const maps = new Map<string, Map<string, number>>();
  for (const nome of alvo) maps.set(nome, new Map());
  for (const f of formularios) {
    maps.get(f.nome_docente)?.set(f.id_disciplina, f.prioridade);
  }
  return docentes.map((d) =>
    alvo.has(d.nome) ? { ...d, formularios: maps.get(d.nome)! } : d,
  );
}

/** Nomes dos docentes que têm formulário (no array OU no Map) para alguma das turmas. */
export function docentesComFormulario(
  docentes: Docente[],
  formularios: Formulario[],
  ids: Set<string>,
): Set<string> {
  const nomes = new Set<string>();
  for (const f of formularios) if (ids.has(f.id_disciplina)) nomes.add(f.nome_docente);
  for (const d of docentes) {
    for (const id of d.formularios?.keys() ?? []) {
      if (ids.has(id)) {
        nomes.add(d.nome);
        break;
      }
    }
  }
  return nomes;
}
