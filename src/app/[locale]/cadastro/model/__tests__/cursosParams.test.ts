import { describe, expect, it } from "vitest";
import { cursosToList, isCursosHtml, listToCursos } from "../cursos";
import { readParams } from "../../state/useCadastroParams";

describe("cursos", () => {
  it("lê o HTML importado sem o rótulo", () => {
    const v = "Cursos:<br>&emsp;BMACC,&emsp;BMA<br>&emsp;LMA,&emsp;BCDados";
    expect(isCursosHtml(v)).toBe(true);
    expect(cursosToList(v)).toEqual(["BMACC", "BMA", "LMA", "BCDados"]);
    expect(cursosToList("Curso:<br>&emsp;BCC - A")).toEqual(["BCC - A"]);
  });

  it("texto simples ida e volta", () => {
    expect(cursosToList("A, B ,C")).toEqual(["A", "B", "C"]);
    expect(listToCursos(["A", " B ", ""])).toBe("A, B");
    expect(cursosToList("")).toEqual([]);
  });
});

describe("parâmetros da URL", () => {
  it("padrões e filtros", () => {
    expect(readParams(new URLSearchParams(""))).toEqual({
      tipo: "docente",
      q: "",
      filters: [],
      sort: null,
      view: "cards",
      edit: null,
    });
    const p = readParams(new URLSearchParams("tipo=turma&f=ativa,nivel:pos&view=table&edit=new&sort=-carga"));
    expect(p).toMatchObject({ tipo: "turma", filters: ["ativa", "nivel:pos"], view: "table", edit: "new", sort: "-carga" });
  });
});
