import type {
  Docente,
  Formulario,
} from "@/algoritmo/communs/interfaces/interfaces";
import { rebuildDocenteMaps } from "./formularios";
import {
  CadastroOpError,
  type CadastroPatch,
  type CadastroState,
  type DocenteDraft,
  type IdentifierMode,
} from "./types";

function sameNameExists(
  docentes: Docente[],
  nome: string,
  ignore?: string | null,
): boolean {
  const alvo = nome.trim().toLowerCase();
  return docentes.some(
    (d) => d.nome.toLowerCase() === alvo && d.nome !== ignore,
  );
}

function buildDocente(draft: DocenteDraft, base?: Docente): Docente {
  const nome = draft.nome.trim();
  return {
    nome,
    saldo: draft.saldo,
    ativo: draft.ativo,
    formularios: new Map(
      draft.formularios.map((f) => [f.id_disciplina, f.prioridade]),
    ),
    trava: base?.trava ?? false,
    comentario: draft.comentario?.trim() || undefined,
    agrupar: draft.agrupar || undefined,
    nota: draft.nota,
  };
}

function draftForms(nome: string, draft: DocenteDraft): Formulario[] {
  return draft.formularios.map((f) => ({
    id_disciplina: f.id_disciplina,
    nome_docente: nome,
    prioridade: f.prioridade,
  }));
}

/** Converte um docente salvo em rascunho (formulários do array global, que é a fonte). */
export function docenteToDraft(
  docente: Docente,
  formularios: Formulario[],
): DocenteDraft {
  const doArray = formularios.filter((f) => f.nome_docente === docente.nome);
  const lista =
    doArray.length > 0 || docente.formularios.size === 0
      ? doArray.map((f) => ({
          id_disciplina: f.id_disciplina,
          prioridade: f.prioridade,
        }))
      : [...docente.formularios].map(([id_disciplina, prioridade]) => ({
          id_disciplina,
          prioridade,
        }));
  return {
    nome: docente.nome,
    saldo: docente.saldo,
    comentario: docente.comentario ?? "",
    agrupar: docente.agrupar ?? "",
    nota: docente.nota,
    ativo: docente.ativo,
    formularios: lista,
  };
}

/** K-B12: cria um docente (nome único sem diferenciar maiúsculas). */
export function createDocente(
  state: CadastroState,
  draft: DocenteDraft,
): CadastroPatch {
  const nome = draft.nome.trim();
  if (!nome) throw new CadastroOpError("nameRequired");
  if (sameNameExists(state.docentes, nome)) throw new CadastroOpError("nameExists");
  return {
    docentes: [...state.docentes, buildDocente(draft)],
    formularios: [...state.formularios, ...draftForms(nome, draft)],
  };
}

/**
 * Renomeia um docente mantendo TODAS as referências: docentes[].nome,
 * formularios[].nome_docente, atribuicoes[].docentes[] e travas[].nome_docente.
 */
export function renameDocente(
  state: CadastroState,
  oldNome: string,
  newNome: string,
): CadastroPatch {
  const nome = newNome.trim();
  if (!nome) throw new CadastroOpError("nameRequired");
  if (!state.docentes.some((d) => d.nome === oldNome)) {
    throw new CadastroOpError("notFound");
  }
  if (nome === oldNome) return {};
  if (sameNameExists(state.docentes, nome, oldNome)) {
    throw new CadastroOpError("nameExists");
  }
  return {
    docentes: state.docentes.map((d) =>
      d.nome === oldNome ? { ...d, nome } : d,
    ),
    formularios: state.formularios.map((f) =>
      f.nome_docente === oldNome ? { ...f, nome_docente: nome } : f,
    ),
    atribuicoes: state.atribuicoes.map((a) =>
      a.docentes.includes(oldNome)
        ? { ...a, docentes: a.docentes.map((n) => (n === oldNome ? nome : n)) }
        : a,
    ),
    travas: state.travas.map((c) =>
      c.nome_docente === oldNome ? { ...c, nome_docente: nome } : c,
    ),
  };
}

/**
 * Salva a edição de um docente. Se o nome mudou, `mode` decide (K-B13):
 *  - rename (padrão) e replace: renomeia com migração completa (corrige K4);
 *  - duplicate: mantém o original e cria outro com o nome novo.
 */
export function updateDocente(
  state: CadastroState,
  originalNome: string,
  draft: DocenteDraft,
  mode: IdentifierMode = "rename",
): CadastroPatch {
  const original = state.docentes.find((d) => d.nome === originalNome);
  if (!original) throw new CadastroOpError("notFound");
  const nome = draft.nome.trim();
  if (!nome) throw new CadastroOpError("nameRequired");

  if (nome !== originalNome && mode === "duplicate") {
    return createDocente(state, draft);
  }

  let base = state;
  if (nome !== originalNome) {
    base = { ...state, ...renameDocente(state, originalNome, nome) };
  }
  const atual = base.docentes.find((d) => d.nome === nome)!;
  const novo = buildDocente(draft, atual);
  const formularios = [
    ...base.formularios.filter((f) => f.nome_docente !== nome),
    ...draftForms(nome, draft),
  ];
  const patch: CadastroPatch = {
    docentes: base.docentes.map((d) => (d.nome === nome ? novo : d)),
    formularios,
  };
  if (base.atribuicoes !== state.atribuicoes) patch.atribuicoes = base.atribuicoes;
  if (base.travas !== state.travas) patch.travas = base.travas;
  return patch;
}

/** Cópia com outro nome; copia formulários, não atribuições nem travas. */
export function duplicateDocente(
  state: CadastroState,
  nome: string,
  newNome: string,
): CadastroPatch {
  const original = state.docentes.find((d) => d.nome === nome);
  if (!original) throw new CadastroOpError("notFound");
  return createDocente(state, {
    ...docenteToDraft(original, state.formularios),
    nome: newNome,
  });
}

/** Próximo nome livre para uma cópia ("Ana (cópia)", "Ana (cópia 2)"…). */
export function nextCopyName(
  docentes: Docente[],
  nome: string,
  suffix: string,
): string {
  let candidato = `${nome} (${suffix})`;
  let i = 2;
  while (sameNameExists(docentes, candidato)) {
    candidato = `${nome} (${suffix} ${i++})`;
  }
  return candidato;
}

/**
 * Exclui docentes com cascata (corrige K1): formulários, nome nas atribuições e travas
 * com `nome_docente` (Row, RowCell, Cell).
 */
export function removeDocentes(
  state: CadastroState,
  nomes: Iterable<string>,
): CadastroPatch {
  const alvo = new Set(nomes);
  if (alvo.size === 0) return {};
  return {
    docentes: state.docentes.filter((d) => !alvo.has(d.nome)),
    formularios: state.formularios.filter((f) => !alvo.has(f.nome_docente)),
    atribuicoes: state.atribuicoes.map((a) =>
      a.docentes.some((n) => alvo.has(n))
        ? { ...a, docentes: a.docentes.filter((n) => !alvo.has(n)) }
        : a,
    ),
    travas: state.travas.filter(
      (c) => !(c.nome_docente !== undefined && alvo.has(c.nome_docente)),
    ),
  };
}

export function removeDocente(state: CadastroState, nome: string): CadastroPatch {
  return removeDocentes(state, [nome]);
}

/** Ativa/desativa vários docentes. */
export function setDocentesAtivo(
  state: CadastroState,
  nomes: Iterable<string>,
  ativo: boolean,
): CadastroPatch {
  const alvo = new Set(nomes);
  return {
    docentes: state.docentes.map((d) =>
      alvo.has(d.nome) && d.ativo !== ativo ? { ...d, ativo } : d,
    ),
  };
}

/** Garante que os Maps dos docentes reflitam o array global (usado após operações em turmas). */
export function syncMaps(
  docentes: Docente[],
  formularios: CadastroState["formularios"],
  nomes: Iterable<string>,
): Docente[] {
  return rebuildDocenteMaps(docentes, formularios, nomes);
}
