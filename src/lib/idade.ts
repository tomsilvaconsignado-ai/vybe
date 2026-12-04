// Verificação de idade (exigida só para a videochamada): regras puras, sem rede, para testar.

export type StatusIdade = 'pendente' | 'aprovada' | 'recusada' | 'expirada';
export interface SituacaoIdade { status: StatusIdade; motivo?: string | null; enviado_em?: string; analisado_em?: string | null }

/** Triagem feita no aparelho (biblioteca Human). Só dica para quem analisa; quem decide é uma pessoa. */
export interface Triagem {
  rostosDoc?: number;
  rostosSelfie?: number;
  semelhanca?: number;      // 0 a 1
  idadeEstimada?: number;
  vivo?: boolean;           // a selfie veio da câmera ao vivo
}

export function idadeEm(nascimento: string, hoje = new Date()): number {
  const [a, m, d] = nascimento.split('-').map(Number);
  let idade = hoje.getFullYear() - a;
  const mes = hoje.getMonth() + 1;
  if (mes < m || (mes === m && hoje.getDate() < d)) idade--;
  return idade;
}

/** null quando não há data no cadastro para comparar */
export function datasConferem(doDocumento: string, doCadastro: string | null | undefined): boolean | null {
  if (!doCadastro) return null;
  return doDocumento === doCadastro.slice(0, 10);
}

const EXTENSOES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function caminhoDaFoto(userId: string, tipo: 'documento' | 'selfie', mime: string): string {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${userId}/${tipo}-${id}.${EXTENSOES[mime] ?? 'jpg'}`;
}

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

export function resumoDaTriagem(t: Triagem | null | undefined): string[] {
  if (!t || Object.keys(t).length === 0) return ['Checagem automática não rodou neste aparelho.'];
  const linhas: string[] = [];
  if (t.rostosDoc !== undefined) {
    linhas.push(t.rostosDoc === 0 ? 'Atenção: nenhum rosto no documento.' : `${plural(t.rostosDoc, 'rosto', 'rostos')} no documento.`);
  }
  if (t.rostosSelfie !== undefined) {
    linhas.push(t.rostosSelfie === 1 ? '1 rosto na selfie.' : `Atenção: ${plural(t.rostosSelfie, 'rosto', 'rostos')} na selfie.`.replace('0 rostos', 'nenhum rosto'));
  }
  if (t.semelhanca !== undefined) linhas.push(`Semelhança entre os rostos: ${Math.round(t.semelhanca * 100)}%.`);
  if (t.idadeEstimada !== undefined) linhas.push(`Idade estimada pela selfie: cerca de ${Math.round(t.idadeEstimada)} anos.`);
  if (t.vivo === false) linhas.push('Atenção: a selfie não veio da câmera ao vivo.');
  return linhas;
}

export function textoDoStatus(s: Pick<SituacaoIdade, 'status' | 'motivo'> | null): { titulo: string; texto: string } {
  switch (s?.status) {
    case 'pendente':
      return { titulo: 'Em análise', texto: 'Recebemos suas fotos. A análise é feita por uma pessoa e você recebe um aviso quando terminar.' };
    case 'aprovada':
      return { titulo: 'Idade verificada', texto: 'A videochamada está liberada para você. Suas fotos já foram apagadas.' };
    case 'recusada':
      return { titulo: 'Verificação recusada', texto: `Motivo: ${s.motivo ?? 'não informado'}. Você pode enviar de novo.` };
    case 'expirada':
      return { titulo: 'Pedido expirado', texto: 'O pedido não foi analisado a tempo e as fotos foram apagadas. Envie de novo.' };
    default:
      return { titulo: 'Idade não verificada', texto: 'Para usar a videochamada, confirme que você tem 18 anos ou mais com um documento com foto.' };
  }
}
