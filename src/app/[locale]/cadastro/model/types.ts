import type {
  Atribuicao,
  Celula,
  Disciplina,
  Docente,
  Formulario,
  Horario,
} from "@/algoritmo/communs/interfaces/interfaces";

/** Coleções globais que o cadastro lê e altera. */
export interface CadastroState {
  docentes: Docente[];
  disciplinas: Disciplina[];
  formularios: Formulario[];
  atribuicoes: Atribuicao[];
  travas: Celula[];
}

/** Só as coleções alteradas por uma operação. */
export type CadastroPatch = Partial<CadastroState>;

export const COLLECTIONS = [
  "docentes",
  "disciplinas",
  "formularios",
  "atribuicoes",
  "travas",
] as const satisfies readonly (keyof CadastroState)[];

/** Aplica um patch a um estado (puro). */
export function applyPatch(
  state: CadastroState,
  patch: CadastroPatch,
): CadastroState {
  return { ...state, ...patch };
}

/** Valores gravados de "agrupar" (permanecem em português). */
export const AGRUPAR_VALUES = ["Indiferente", "Agrupar", "Espalhar"] as const;

/** Valores gravados dos dias (permanecem em português). */
export const DIAS: Exclude<Horario["dia"], "">[] = [
  "Seg.",
  "Ter.",
  "Qua.",
  "Qui.",
  "Sex.",
  "Sáb.",
];

/** Chave i18n de cada dia (mesmas chaves de `Components.Turma` / WeekDays). */
export const DIA_KEY: Record<Exclude<Horario["dia"], "">, string> = {
  "Seg.": "mon",
  "Ter.": "tue",
  "Qua.": "wed",
  "Qui.": "thu",
  "Sex.": "fri",
  "Sáb.": "sat",
};

export interface FormularioDraft {
  id_disciplina: string;
  prioridade: number;
}

/** Dados editáveis de um docente. */
export interface DocenteDraft {
  nome: string;
  saldo?: number;
  comentario?: string;
  agrupar?: string;
  nota?: number;
  ativo: boolean;
  formularios: FormularioDraft[];
}

/** Dados editáveis de uma turma. */
export interface TurmaDraft {
  /** Só na edição: o id pode ser alterado (dispara o fluxo de impacto). */
  id?: string;
  codigo: string;
  turma: number;
  nome: string;
  cursos: string;
  ementa: string;
  nivel: string;
  grupo: string;
  carga?: number;
  noturna: boolean;
  ingles: boolean;
  ativo: boolean;
  horarios: Horario[];
}

/** Como tratar a mudança de identificador (nome do docente ou id da turma). */
export type IdentifierMode = "rename" | "duplicate" | "replace";

/** Erro de regra de negócio, com chave i18n (em `Pages.Cadastro.errors`). */
export class CadastroOpError extends Error {
  constructor(
    public code:
      | "nameRequired"
      | "nameExists"
      | "classExists"
      | "idExists"
      | "notFound"
      | "scheduleRequired",
    public params: Record<string, string | number> = {},
  ) {
    super(code);
    this.name = "CadastroOpError";
  }
}
