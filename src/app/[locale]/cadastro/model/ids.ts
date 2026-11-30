/**
 * Id de uma turma nova. Formato único (decisão 10.3: mantém o formato que a tela já usava,
 * `${codigo}-${numero}-${timestamp}`), com sufixo se por acaso o id já existir.
 */
export function newTurmaId(
  codigo: string,
  numero: number,
  existentes: Iterable<string>,
  now: number = Date.now(),
): string {
  const usados = new Set(existentes);
  const base = `${codigo.trim()}-${numero}-${now}`;
  if (!usados.has(base)) return base;
  let i = 2;
  while (usados.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/** Normaliza para comparar nomes "quase iguais": sem acento, caixa ou espaços extras. */
export function normalizeName(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Chave código+número de uma turma (comparação sem diferenciar maiúsculas). */
export function codigoNumeroKey(codigo: string, numero: number): string {
  return `${codigo.trim().toLowerCase()}#${numero}`;
}
