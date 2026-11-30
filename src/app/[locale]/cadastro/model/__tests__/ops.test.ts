import { describe, expect, it } from "vitest";
import { TipoTrava, type Horario } from "@/algoritmo/communs/interfaces/interfaces";
import {
  docente,
  form,
  turma,
} from "@/app/[locale]/atribuicoes/model/__tests__/fixtures";
import {
  createDocente,
  docenteToDraft,
  duplicateDocente,
  removeDocente,
  renameDocente,
  updateDocente,
} from "../docenteOps";
import {
  changeTurmaId,
  createTurma,
  duplicateTurma,
  removeTurma,
  turmaToDraft,
  updateTurma,
} from "../turmaOps";
import { recomputeAllConflicts } from "../conflicts";
import { diagnose, fixConflicts, fixOrphans, orphanReport, orphanTotal } from "../dataQuality";
import { inconsistentConflictIds } from "../conflicts";
import { docentesImpact, turmasImpact } from "../impact";
import { applyPatch, CadastroOpError, type CadastroState } from "../types";

const h = (dia: Horario["dia"], inicio: string, fim: string): Horario => ({ dia, inicio, fim });

function estado(): CadastroState {
  const ana = docente("Ana", {
    formularios: new Map([
      ["A-1", 1],
      ["B-1", 2],
    ]),
  });
  const bia = docente("Bia", { formularios: new Map([["A-1", 3]]) });
  const a = turma("A-1", { codigo: "A", horarios: [h("Seg.", "08:00", "10:00")] });
  const b = turma("B-1", { codigo: "B", horarios: [h("Seg.", "09:00", "11:00")] });
  const c = turma("C-1", { codigo: "C", horarios: [h("Ter.", "08:00", "10:00")] });
  const disciplinas = recomputeAllConflicts([a, b, c]);
  return {
    docentes: [ana, bia],
    disciplinas,
    formularios: [form("Ana", "A-1", 1), form("Ana", "B-1", 2), form("Bia", "A-1", 3)],
    atribuicoes: [
      { id_disciplina: "A-1", docentes: ["Ana", "Bia"] },
      { id_disciplina: "B-1", docentes: ["Ana"] },
      { id_disciplina: "C-1", docentes: [] },
    ],
    travas: [
      { id_disciplina: "A-1", nome_docente: "Ana", tipo_trava: TipoTrava.Cell, trava: true },
      { nome_docente: "Ana", tipo_trava: TipoTrava.Row, trava: true },
      { id_disciplina: "A-1", tipo_trava: TipoTrava.Column, trava: true },
    ],
  };
}

const draftTurma = (extra: Partial<ReturnType<typeof turmaToDraft>> = {}) => ({
  codigo: "D",
  turma: 1,
  nome: "Nova",
  cursos: "",
  ementa: "",
  nivel: "g",
  grupo: "",
  noturna: false,
  ingles: false,
  ativo: true,
  horarios: [h("Qua.", "08:00", "10:00")],
  ...extra,
});

function integro(s: CadastroState) {
  expect(orphanTotal(orphanReport(s))).toBe(0);
  expect(inconsistentConflictIds(s.disciplinas)).toEqual([]);
}

describe("docentes", () => {
  it("K-B7 / K1: excluir remove formulários, atribuições e travas", () => {
    const s = applyPatch(estado(), removeDocente(estado(), "Ana"));
    expect(s.docentes.map((d) => d.nome)).toEqual(["Bia"]);
    expect(s.formularios.every((f) => f.nome_docente !== "Ana")).toBe(true);
    expect(s.atribuicoes.flatMap((a) => a.docentes)).toEqual(["Bia"]);
    expect(s.travas.some((t) => t.nome_docente === "Ana")).toBe(false);
    expect(s.travas).toHaveLength(1); // a trava de coluna fica
    integro(s);
  });

  it("K-B12: criar exige nome único sem diferenciar maiúsculas e sincroniza Map e array", () => {
    expect(() =>
      createDocente(estado(), { nome: " ana ", ativo: true, formularios: [] }),
    ).toThrow(CadastroOpError);
    const s = applyPatch(
      estado(),
      createDocente(estado(), {
        nome: " Caio ",
        ativo: true,
        formularios: [{ id_disciplina: "C-1", prioridade: 1 }],
      }),
    );
    const caio = s.docentes.find((d) => d.nome === "Caio")!;
    expect(caio.formularios.get("C-1")).toBe(1);
    expect(s.formularios).toContainEqual(form("Caio", "C-1", 1));
    integro(s);
  });

  it("K-B12: atualizar preserva trava e substitui os formulários", () => {
    const base = estado();
    base.docentes[0] = { ...base.docentes[0], trava: true };
    const draft = { ...docenteToDraft(base.docentes[0], base.formularios), saldo: 3 };
    draft.formularios = [{ id_disciplina: "C-1", prioridade: 5 }];
    const s = applyPatch(base, updateDocente(base, "Ana", draft));
    const ana = s.docentes.find((d) => d.nome === "Ana")!;
    expect(ana.trava).toBe(true);
    expect(ana.saldo).toBe(3);
    expect([...ana.formularios]).toEqual([["C-1", 5]]);
    expect(s.formularios.filter((f) => f.nome_docente === "Ana")).toEqual([form("Ana", "C-1", 5)]);
    integro(s);
  });

  it("K4: renomear migra formulários, atribuições e travas", () => {
    const s = applyPatch(estado(), renameDocente(estado(), "Ana", "Ana Paula"));
    expect(s.docentes.map((d) => d.nome)).toEqual(["Ana Paula", "Bia"]);
    expect(s.atribuicoes[0].docentes).toEqual(["Ana Paula", "Bia"]);
    expect(s.travas.filter((t) => t.nome_docente === "Ana Paula")).toHaveLength(2);
    expect(s.formularios.filter((f) => f.nome_docente === "Ana Paula")).toHaveLength(2);
    integro(s);
  });

  it("K-B13: 'Substituir' (replace) migra tudo; 'Criar novo' mantém o original", () => {
    const base = estado();
    const draft = { ...docenteToDraft(base.docentes[0], base.formularios), nome: "Ana P" };
    const rep = applyPatch(base, updateDocente(base, "Ana", draft, "replace"));
    expect(rep.docentes.map((d) => d.nome)).toEqual(["Ana P", "Bia"]);
    expect(rep.atribuicoes[1].docentes).toEqual(["Ana P"]);
    integro(rep);

    const dup = applyPatch(base, updateDocente(base, "Ana", draft, "duplicate"));
    expect(dup.docentes.map((d) => d.nome)).toEqual(["Ana", "Bia", "Ana P"]);
    expect(dup.formularios.filter((f) => f.nome_docente === "Ana P")).toHaveLength(2);
    expect(dup.atribuicoes).toBe(base.atribuicoes);
    integro(dup);
  });

  it("duplicar copia formulários, não atribuições", () => {
    const s = applyPatch(estado(), duplicateDocente(estado(), "Bia", "Bia 2"));
    expect(s.docentes.find((d) => d.nome === "Bia 2")!.formularios.get("A-1")).toBe(3);
    expect(s.atribuicoes.flatMap((a) => a.docentes)).not.toContain("Bia 2");
  });
});

describe("turmas", () => {
  it("K-B8 / K2: excluir limpa conflitos, formulários (array e Maps), atribuições e travas", () => {
    const base = estado();
    expect(base.disciplinas.find((d) => d.id === "B-1")!.conflitos.has("A-1")).toBe(true);
    const s = applyPatch(base, removeTurma(base, "A-1"));
    expect(s.disciplinas.map((d) => d.id)).toEqual(["B-1", "C-1"]);
    expect(s.disciplinas.find((d) => d.id === "B-1")!.conflitos.size).toBe(0);
    expect(s.formularios.some((f) => f.id_disciplina === "A-1")).toBe(false);
    expect(s.docentes.find((d) => d.nome === "Ana")!.formularios.has("A-1")).toBe(false);
    expect(s.docentes.find((d) => d.nome === "Bia")!.formularios.size).toBe(0);
    expect(s.atribuicoes.some((a) => a.id_disciplina === "A-1")).toBe(false);
    expect(s.travas.some((t) => t.id_disciplina === "A-1")).toBe(false);
    integro(s);
  });

  it("K-B18: criar gera id, horario texto, conflitos nos dois sentidos e atribuição vazia", () => {
    const base = estado();
    const { id, patch } = createTurma(
      base,
      draftTurma({ horarios: [h("Seg.", "10:00", "12:00")] }),
      123,
    );
    expect(id).toBe("D-1-123");
    const s = applyPatch(base, patch);
    const nova = s.disciplinas.find((d) => d.id === id)!;
    expect(nova.horario).toBe("Seg. 10:00/12:00");
    expect(nova.prioridade).toBe(1);
    // B (09–11) sobrepõe; A (08–10) encosta (contado como conflito pela regra global)
    expect([...nova.conflitos].sort()).toEqual(["A-1", "B-1"]);
    expect(s.disciplinas.find((d) => d.id === "B-1")!.conflitos.has(id)).toBe(true);
    expect(s.atribuicoes).toContainEqual({ id_disciplina: id, docentes: [] });
    integro(s);
  });

  it("K-B18: código+número precisa ser único", () => {
    expect(() => createTurma(estado(), draftTurma({ codigo: "a" }))).toThrow(/classExists/);
  });

  it("K3: editar horários remove conflitos obsoletos", () => {
    const base = estado();
    const draft = { ...turmaToDraft(base.disciplinas[0]), horarios: [h("Sex.", "08:00", "10:00")] };
    const { patch } = updateTurma(base, "A-1", draft);
    const s = applyPatch(base, patch);
    expect(s.disciplinas.find((d) => d.id === "B-1")!.conflitos.has("A-1")).toBe(false);
    expect(s.disciplinas.find((d) => d.id === "A-1")!.conflitos.size).toBe(0);
    integro(s);
  });

  it("K-B18: editar preserva trava, espelho, uuid e prioridade", () => {
    const base = estado();
    base.disciplinas[0] = {
      ...base.disciplinas[0],
      trava: true,
      prioridade: 4,
      uuid: "u-1",
      espelho: { codigo: "P", id: "P,1", nome: "Pós" },
    };
    const { patch } = updateTurma(base, "A-1", { ...turmaToDraft(base.disciplinas[0]), nome: "X" });
    const a = patch.disciplinas!.find((d) => d.id === "A-1")!;
    expect(a).toMatchObject({ trava: true, prioridade: 4, uuid: "u-1", nome: "X" });
    expect(a.espelho?.codigo).toBe("P");
  });

  it("K5: trocar o id migra formulários, Maps, atribuições, travas e conflitos", () => {
    const base = estado();
    const s = applyPatch(base, changeTurmaId(base, "A-1", "A-9"));
    expect(s.formularios.filter((f) => f.id_disciplina === "A-9")).toHaveLength(2);
    expect(s.docentes.find((d) => d.nome === "Bia")!.formularios.get("A-9")).toBe(3);
    expect(s.atribuicoes.find((a) => a.id_disciplina === "A-9")!.docentes).toEqual(["Ana", "Bia"]);
    expect(s.travas.filter((t) => t.id_disciplina === "A-9")).toHaveLength(2);
    expect(s.disciplinas.find((d) => d.id === "B-1")!.conflitos.has("A-9")).toBe(true);
    integro(s);
  });

  it("K-B19: 'Substituir' com id novo migra tudo (decisão 10.2)", () => {
    const base = estado();
    const { patch } = updateTurma(
      base,
      "A-1",
      { ...turmaToDraft(base.disciplinas[0]), id: "A-2" },
      "replace",
    );
    const s = applyPatch(base, patch);
    expect(s.disciplinas.some((d) => d.id === "A-1")).toBe(false);
    expect(s.atribuicoes.find((a) => a.id_disciplina === "A-2")!.docentes).toHaveLength(2);
    integro(s);
  });

  it("K6: 'Criar novo' com o mesmo código+número é bloqueado", () => {
    const base = estado();
    expect(() =>
      updateTurma(base, "A-1", { ...turmaToDraft(base.disciplinas[0]), id: "A-2" }, "duplicate"),
    ).toThrow(/classExists/);
    const { id, patch } = updateTurma(
      base,
      "A-1",
      { ...turmaToDraft(base.disciplinas[0]), id: "A-2", turma: 2 },
      "duplicate",
    );
    const s = applyPatch(base, patch);
    expect(s.disciplinas.map((d) => d.id)).toContain("A-1");
    expect(s.atribuicoes).toContainEqual({ id_disciplina: id, docentes: [] });
    integro(s);
  });

  it("duplicar usa o próximo número livre e copia formulários", () => {
    const base = estado();
    const { id, patch } = duplicateTurma(base, "A-1", {}, 7);
    const s = applyPatch(base, patch);
    const copia = s.disciplinas.find((d) => d.id === id)!;
    expect(copia.turma).toBe(2);
    expect(s.formularios.filter((f) => f.id_disciplina === id)).toHaveLength(2);
    integro(s);
  });
});

describe("impacto e saúde", () => {
  it("conta referências", () => {
    expect(docentesImpact(estado(), ["Ana"])).toEqual({
      formularios: 2,
      atribuicoes: 2,
      travas: 2,
      conflitos: 0,
    });
    expect(turmasImpact(estado(), ["A-1"])).toEqual({
      formularios: 2,
      atribuicoes: 2,
      travas: 2,
      conflitos: 1,
    });
  });

  it("detecta e corrige órfãos e conflitos inconsistentes", () => {
    const base = estado();
    const sujo: CadastroState = {
      ...base,
      docentes: base.docentes.filter((d) => d.nome !== "Bia"),
      disciplinas: base.disciplinas.map((d) =>
        d.id === "C-1" ? { ...d, conflitos: new Set(["A-1"]) } : d,
      ),
    };
    const diags = diagnose(sujo);
    expect(diags.find((d) => d.id === "orphans")!.count).toBeGreaterThan(0);
    expect(diags.find((d) => d.id === "conflitosInconsistentes")!.keys).toContain("C-1");
    const limpo = applyPatch(applyPatch(sujo, fixOrphans(sujo)), fixConflicts(sujo));
    integro(limpo);
  });
});

describe("propriedade: sequências aleatórias mantêm integridade", () => {
  function rng(seed: number) {
    return () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
  }
  const dias: Horario["dia"][] = ["Seg.", "Ter.", "Qua."];

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("semente %i", (seed) => {
    const r = rng(seed);
    const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
    let s = estado();
    let n = 0;
    for (let step = 0; step < 60; step++) {
      const op = Math.floor(r() * 9);
      try {
        if (op === 0) {
          const hi = 8 + Math.floor(r() * 6);
          s = applyPatch(
            s,
            createTurma(
              s,
              draftTurma({
                codigo: `T${n++}`,
                horarios: [h(pick(dias), `${String(hi).padStart(2, "0")}:00`, `${hi + 2}:00`)],
              }),
              n,
            ).patch,
          );
        } else if (op === 1 && s.disciplinas.length) {
          s = applyPatch(s, removeTurma(s, pick(s.disciplinas).id));
        } else if (op === 2 && s.disciplinas.length) {
          const t = pick(s.disciplinas);
          const hi = 8 + Math.floor(r() * 6);
          s = applyPatch(
            s,
            updateTurma(s, t.id, {
              ...turmaToDraft(t),
              horarios: [h(pick(dias), `${String(hi).padStart(2, "0")}:00`, `${hi + 1}:30`)],
            }).patch,
          );
        } else if (op === 3 && s.disciplinas.length) {
          s = applyPatch(s, changeTurmaId(s, pick(s.disciplinas).id, `X${n++}`));
        } else if (op === 4) {
          const turmas = s.disciplinas.slice(0, 2).map((t, i) => ({
            id_disciplina: t.id,
            prioridade: i + 1,
          }));
          s = applyPatch(s, createDocente(s, { nome: `D${n++}`, ativo: true, formularios: turmas }));
        } else if (op === 5 && s.docentes.length) {
          s = applyPatch(s, removeDocente(s, pick(s.docentes).nome));
        } else if (op === 6 && s.docentes.length) {
          s = applyPatch(s, renameDocente(s, pick(s.docentes).nome, `R${n++}`));
        } else if (op === 7 && s.disciplinas.length && s.docentes.length) {
          const d = pick(s.docentes);
          const t = pick(s.disciplinas);
          s = {
            ...s,
            atribuicoes: s.atribuicoes.map((a) =>
              a.id_disciplina === t.id && !a.docentes.includes(d.nome)
                ? { ...a, docentes: [...a.docentes, d.nome] }
                : a,
            ),
            travas: [...s.travas, { id_disciplina: t.id, nome_docente: d.nome, trava: true }],
          };
        } else if (op === 8 && s.disciplinas.length) {
          s = applyPatch(s, duplicateTurma(s, pick(s.disciplinas).id, {}, n++).patch);
        }
      } catch (e) {
        if (!(e instanceof CadastroOpError)) throw e;
      }
      integro(s);
    }
  });
});
