/**
 * Reordena o mínimo para que um mesmo autor não apareça mais de `max` vezes seguidas:
 * quando o próximo estouraria o limite, puxa para cima o primeiro item de outro autor.
 * Sem outro autor disponível (fim da lista), mantém a ordem.
 */
export function espalharAutores<T>(itens: T[], autor: (item: T) => string, max = 2): T[] {
  const resto = [...itens];
  const saida: T[] = [];
  while (resto.length) {
    const ultimos = saida.slice(-max).map(autor);
    const estoura = (a: string) => ultimos.length === max && ultimos.every(u => u === a);
    const i = Math.max(0, resto.findIndex(item => !estoura(autor(item))));
    saida.push(resto.splice(i, 1)[0]);
  }
  return saida;
}
