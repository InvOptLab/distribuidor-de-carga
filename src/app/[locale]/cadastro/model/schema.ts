import { z } from "zod";
import type {
  Disciplina,
  Docente,
} from "@/algoritmo/communs/interfaces/interfaces";
import { horariosOverlapStrict } from "./conflicts";
import { codigoNumeroKey, normalizeName } from "./ids";
import { DIAS, type DocenteDraft, type TurmaDraft } from "./types";

/**
 * Validação com zod. As mensagens são CHAVES i18n (em `Pages.Cadastro.validation`), com
 * parâmetros opcionais. Erros bloqueiam o salvar; avisos não.
 */
export interface FieldIssue {
  key: string;
  params?: Record<string, string | number>;
}
export type FieldIssues = Record<string, FieldIssue>;

export interface ValidationResult {
  errors: FieldIssues;
  warnings: FieldIssues;
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const HorarioDraftSchema = z
  .object({
    dia: z.enum(DIAS as [string, ...string[]], { message: "dayRequired" }),
    inicio: z.string().regex(TIME_RE, "timeFormat"),
    fim: z.string().regex(TIME_RE, "timeFormat"),
  })
  .refine((h) => h.inicio < h.fim, { message: "invalidTime", path: ["fim"] });

export const DocenteDraftSchema = z.object({
  nome: z.string().trim().min(1, "required"),
  saldo: z
    .number({ message: "number" })
    .finite("number")
    .optional(),
  nota: z.number({ message: "number" }).finite("number").optional(),
  comentario: z.string().optional(),
  agrupar: z.string().optional(),
  ativo: z.boolean(),
  formularios: z.array(
    z.object({
      id_disciplina: z.string().min(1, "selectClass"),
      prioridade: z
        .number({ message: "positiveInteger" })
        .int("positiveInteger")
        .min(1, "positiveInteger"),
    }),
  ),
});

export const TurmaDraftSchema = z
  .object({
    id: z.string().trim().min(1, "required").optional(),
    codigo: z.string().trim().min(1, "required"),
    turma: z
      .number({ message: "positiveInteger" })
      .int("positiveInteger")
      .min(1, "positiveInteger"),
    nome: z.string().trim().min(1, "required"),
    cursos: z.string(),
    ementa: z.string(),
    nivel: z.string(),
    grupo: z.string(),
    carga: z
      .number({ message: "number" })
      .finite("number")
      .min(0, "nonNegative")
      .optional(),
    noturna: z.boolean(),
    ingles: z.boolean(),
    ativo: z.boolean(),
    horarios: z.array(HorarioDraftSchema).min(1, "scheduleRequired"),
  })
  .superRefine((t, ctx) => {
    t.horarios.forEach((h, i) => {
      for (let j = 0; j < i; j++) {
        const o = t.horarios[j];
        if (o.dia === h.dia && o.inicio === h.inicio && o.fim === h.fim) {
          ctx.addIssue({ code: "custom", message: "scheduleExists", path: ["horarios", i] });
          return;
        }
        if (horariosOverlapStrict(o as never, h as never)) {
          ctx.addIssue({ code: "custom", message: "scheduleOverlap", path: ["horarios", i] });
          return;
        }
      }
    });
  });

function collect(result: { success: boolean; error?: z.ZodError }): FieldIssues {
  const out: FieldIssues = {};
  if (result.success || !result.error) return out;
  for (const issue of result.error.issues) {
    const path = issue.path.join(".");
    if (!out[path]) out[path] = { key: issue.message };
  }
  return out;
}

export function validateDocente(
  draft: DocenteDraft,
  ctx: { docentes: Docente[]; disciplinas: Disciplina[]; originalNome?: string | null },
): ValidationResult {
  const errors = collect(DocenteDraftSchema.safeParse(draft));
  const warnings: FieldIssues = {};
  const nome = draft.nome.trim();
  if (nome && !errors.nome) {
    const lower = nome.toLowerCase();
    const igual = ctx.docentes.find(
      (d) => d.nome.toLowerCase() === lower && d.nome !== ctx.originalNome,
    );
    if (igual) errors.nome = { key: "nameExists" };
    else {
      const norm = normalizeName(nome);
      const parecido = ctx.docentes.find(
        (d) => d.nome !== ctx.originalNome && normalizeName(d.nome) === norm,
      );
      if (parecido) warnings.nome = { key: "nameSimilar", params: { name: parecido.nome } };
    }
  }
  const ids = new Set(ctx.disciplinas.map((d) => d.id));
  const vistos = new Set<string>();
  const prioridades = new Map<number, number>();
  draft.formularios.forEach((f, i) => {
    if (vistos.has(f.id_disciplina)) {
      errors[`formularios.${i}.id_disciplina`] ??= { key: "classAlreadyAdded" };
    } else if (f.id_disciplina && !ids.has(f.id_disciplina)) {
      errors[`formularios.${i}.id_disciplina`] ??= { key: "classNotFound" };
    }
    vistos.add(f.id_disciplina);
    prioridades.set(f.prioridade, (prioridades.get(f.prioridade) ?? 0) + 1);
  });
  // Decisão 10.4: prioridade repetida é permitida, com aviso
  draft.formularios.forEach((f, i) => {
    if ((prioridades.get(f.prioridade) ?? 0) > 1 && !errors[`formularios.${i}.prioridade`]) {
      warnings[`formularios.${i}.prioridade`] = { key: "priorityRepeated" };
    }
  });
  return { errors, warnings };
}

export function validateTurma(
  draft: TurmaDraft,
  ctx: { disciplinas: Disciplina[]; originalId?: string | null },
): ValidationResult {
  const errors = collect(TurmaDraftSchema.safeParse(draft));
  const warnings: FieldIssues = {};
  if (!errors.codigo && !errors.turma) {
    const key = codigoNumeroKey(draft.codigo, draft.turma);
    const existe = ctx.disciplinas.some(
      (d) => d.id !== ctx.originalId && codigoNumeroKey(d.codigo, d.turma) === key,
    );
    if (existe) {
      errors.turma = {
        key: "classExists",
        params: { number: draft.turma, code: draft.codigo.trim() },
      };
    }
  }
  if (ctx.originalId && draft.id !== undefined && !errors.id) {
    const id = draft.id.trim();
    if (id !== ctx.originalId && ctx.disciplinas.some((d) => d.id === id)) {
      errors.id = { key: "idExists", params: { id } };
    }
  }
  return { errors, warnings };
}

/** Ordem de exibição dos campos (para o resumo de erros e o foco no primeiro erro). */
export const DOCENTE_FIELD_ORDER = ["nome", "saldo", "nota", "formularios"];
export const TURMA_FIELD_ORDER = ["id", "codigo", "turma", "nome", "carga", "horarios"];

export function orderedIssues(issues: FieldIssues, order: string[]): [string, FieldIssue][] {
  const rank = (p: string) => {
    const i = order.findIndex((o) => p === o || p.startsWith(`${o}.`));
    return i === -1 ? order.length : i;
  };
  return Object.entries(issues).sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}
