import { describe, expect, it } from "vitest";
import { docente, form, turma } from "@/app/[locale]/atribuicoes/model/__tests__/fixtures";
import { validateDocente, validateTurma } from "../schema";
import { buildIndex, filterDocentes, filterTurmas, sortTurmas } from "../list";
import { newTurmaId } from "../ids";

const baseTurma = {
  codigo: "A",
  turma: 1,
  nome: "X",
  cursos: "",
  ementa: "",
  nivel: "",
  grupo: "",
  noturna: false,
  ingles: false,
  ativo: true,
  horarios: [{ dia: "Seg." as const, inicio: "08:00", fim: "10:00" }],
};

describe("validação", () => {
  it("docente: nome obrigatório, único e aviso de nome parecido", () => {
    const ctx = { docentes: [docente("José Silva")], disciplinas: [turma("A-1")] };
    expect(validateDocente({ nome: " ", ativo: true, formularios: [] }, ctx).errors.nome.key).toBe(
      "required",
    );
    expect(
      validateDocente({ nome: "josé silva", ativo: true, formularios: [] }, ctx).errors.nome.key,
    ).toBe("nameExists");
    const r = validateDocente({ nome: "Jose  Silva", ativo: true, formularios: [] }, ctx);
    expect(r.errors.nome).toBeUndefined();
    expect(r.warnings.nome.key).toBe("nameSimilar");
  });

  it("docente: saldo sem limite de casas, prioridade inteira ≥ 1, repetida é aviso", () => {
    const ctx = { docentes: [], disciplinas: [turma("A-1"), turma("B-1")] };
    const r = validateDocente(
      {
        nome: "A",
        saldo: 1.25,
        ativo: true,
        formularios: [
          { id_disciplina: "A-1", prioridade: 0 },
          { id_disciplina: "B-1", prioridade: 2 },
          { id_disciplina: "B-1", prioridade: 2 },
        ],
      },
      ctx,
    );
    expect(r.errors.saldo).toBeUndefined();
    expect(r.errors["formularios.0.prioridade"].key).toBe("positiveInteger");
    expect(r.errors["formularios.2.id_disciplina"].key).toBe("classAlreadyAdded");
    expect(r.warnings["formularios.1.prioridade"].key).toBe("priorityRepeated");
  });

  it("turma: horários inválidos, duplicados e sobrepostos (K10)", () => {
    const r = validateTurma(
      {
        ...baseTurma,
        turma: 1.5,
        carga: -1,
        horarios: [
          { dia: "Seg.", inicio: "08:00", fim: "10:00" },
          { dia: "Seg.", inicio: "08:00", fim: "10:00" },
          { dia: "Seg.", inicio: "09:00", fim: "11:00" },
          { dia: "Ter.", inicio: "10:00", fim: "09:00" },
        ],
      },
      { disciplinas: [] },
    );
    expect(r.errors.turma.key).toBe("positiveInteger");
    expect(r.errors.carga.key).toBe("nonNegative");
    expect(r.errors["horarios.1"].key).toBe("scheduleExists");
    expect(r.errors["horarios.2"].key).toBe("scheduleOverlap");
    expect(r.errors["horarios.3.fim"].key).toBe("invalidTime");
  });

  it("turma: exige 1 horário e código+número único", () => {
    const r = validateTurma(
      { ...baseTurma, horarios: [] },
      { disciplinas: [turma("A-1", { codigo: "a", turma: 1 })] },
    );
    expect(r.errors.horarios.key).toBe("scheduleRequired");
    expect(r.errors.turma.key).toBe("classExists");
  });
});

describe("lista", () => {
  const turmas = [
    turma("B-1", { codigo: "B", nome: "Álgebra", nivel: "p", cursos: "Cursos:<br>&emsp;Física" }),
    turma("A-1", { codigo: "A", nome: "Cálculo", nivel: "g", noturna: true }),
  ];
  const idx = buildIndex([form("Ana", "A-1", 1)]);

  it("busca sem acento e em cursos limpos", () => {
    expect(filterTurmas(turmas, { q: "algebra", filters: [], index: idx }).map((t) => t.id)).toEqual(["B-1"]);
    expect(filterTurmas(turmas, { q: "fisica", filters: [], index: idx })).toHaveLength(1);
  });

  it("filtros: OU na mesma categoria, E entre categorias", () => {
    expect(filterTurmas(turmas, { q: "", filters: ["nivel:pos", "nivel:graduacao"], index: idx })).toHaveLength(2);
    expect(
      filterTurmas(turmas, { q: "", filters: ["nivel:graduacao", "noturna"], index: idx }).map((t) => t.id),
    ).toEqual(["A-1"]);
    expect(filterTurmas(turmas, { q: "", filters: ["semInteressados"], index: idx }).map((t) => t.id)).toEqual([
      "B-1",
    ]);
    expect(
      filterDocentes([docente("Ana"), docente("Bia")], { q: "", filters: ["semFormularios"], index: idx }).map(
        (d) => d.nome,
      ),
    ).toEqual(["Bia"]);
  });

  it("ordena por código e por interessados", () => {
    expect(sortTurmas(turmas, "codigo", idx).map((t) => t.id)).toEqual(["A-1", "B-1"]);
    expect(sortTurmas(turmas, "-interessados", idx).map((t) => t.id)).toEqual(["A-1", "B-1"]);
  });

  it("newTurmaId evita colisão", () => {
    expect(newTurmaId("A", 1, ["A-1-5"], 5)).toBe("A-1-5-2");
  });
});

describe("nota do docente", () => {
  it("aceita qualquer número e ordena por nota", async () => {
    const { createDocente, docenteToDraft } = await import("../docenteOps");
    const s = { docentes: [], disciplinas: [], formularios: [], atribuicoes: [], travas: [] };
    const patch = createDocente(s, { nome: "Ana", nota: 8.75, saldo: 1.234, ativo: true, formularios: [] });
    const ana = patch.docentes![0];
    expect(ana.nota).toBe(8.75);
    expect(docenteToDraft(ana, []).nota).toBe(8.75);
    expect(validateDocente({ nome: "X", nota: Number.NaN, ativo: true, formularios: [] }, { docentes: [], disciplinas: [] }).errors.nota.key).toBe("number");
    const idx = buildIndex([]);
    const { sortDocentes } = await import("../list");
    expect(sortDocentes([docente("A", { nota: 5 }), docente("B"), docente("C", { nota: 9 })], "-nota", idx).map((d) => d.nome)).toEqual(["C", "A", "B"]);
  });
});
