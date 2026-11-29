// Limites de envio. Vídeo é o que mais consome o tráfego do Supabase, por isso tem teto próprio.
export const MAX_VIDEO_MB = 10;

const MB = 1024 * 1024;

/** Limite em MB para o arquivo: o da tela, e nunca mais que MAX_VIDEO_MB se for vídeo. */
export const limiteEmMB = (tipo: string, limiteDaTela: number): number =>
  tipo.startsWith('video/') ? Math.min(MAX_VIDEO_MB, limiteDaTela) : limiteDaTela;

/** Mensagem de erro quando o arquivo passa do limite; null quando está dentro. */
export function erroDeTamanho(arquivo: { name: string; type: string; size: number }, limiteDaTela: number): string | null {
  const limite = limiteEmMB(arquivo.type, limiteDaTela);
  if (arquivo.size <= limite * MB) return null;
  return `"${arquivo.name}" tem ${(arquivo.size / MB).toFixed(1).replace('.', ',')} MB; o limite é ${limite} MB.`;
}
