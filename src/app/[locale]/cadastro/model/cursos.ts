import { decodeEntities } from "@/app/[locale]/atribuicoes/model/text";

const BR = /<br\s*\/?>/i;

/** O valor importado ainda está em HTML (`Cursos:<br>&emsp;BMA,&emsp;LMA`). */
export function isCursosHtml(cursos: string | undefined | null): boolean {
  return !!cursos && (/<[^>]+>/.test(cursos) || /&[a-z#0-9]+;/i.test(cursos));
}

/** Lista de cursos (texto limpo) a partir do valor gravado, em HTML ou texto. */
export function cursosToList(cursos: string | undefined | null): string[] {
  if (!cursos) return [];
  let s = cursos;
  if (isCursosHtml(s)) {
    // Remove o rótulo "Curso(s):" antes do primeiro <br>
    const i = s.search(BR);
    if (i !== -1 && /:\s*$/.test(s.slice(0, i))) s = s.slice(s.slice(i).match(BR)![0].length + i);
    return s
      .split(/<br\s*\/?>|,/i)
      .map((p) => decodeEntities(p.replace(/<[^>]*>/g, "")).replace(/[<>]/g, "").trim())
      .filter(Boolean);
  }
  return s
    .split(/[,\n;]/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Valor gravado a partir da lista editada (texto simples). */
export function listToCursos(list: string[]): string {
  return list.map((c) => c.trim()).filter(Boolean).join(", ");
}
