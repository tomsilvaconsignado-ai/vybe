// Verificação de idade: envio das fotos pelo membro e análise pelo superadmin.
import { supabase, uploadToBucket } from './supabase';
import { caminhoDaFoto, type SituacaoIdade, type Triagem } from './idade';

const BUCKET = 'verificacao-idade';

export async function minhaVerificacao(): Promise<SituacaoIdade | null> {
  const { data } = await supabase.rpc('minha_verificacao_idade');
  return (data?.[0] as SituacaoIdade | undefined) ?? null;
}

/** Envia as duas fotos (sem metadados) e abre o pedido. Devolve a mensagem de erro, ou null. */
export async function enviarVerificacao(userId: string, documento: File, selfie: File, triagem: Triagem): Promise<string | null> {
  const doc = caminhoDaFoto(userId, 'documento', documento.type);
  const self = caminhoDaFoto(userId, 'selfie', selfie.type);
  for (const [caminho, arquivo] of [[doc, documento], [self, selfie]] as const) {
    const erro = await uploadToBucket(BUCKET, caminho, arquivo);
    if (erro) return 'Não foi possível enviar as fotos. Verifique sua conexão e tente de novo.';
  }
  const { error } = await supabase.rpc('idade_verificacao_enviar', {
    p_doc: doc, p_selfie: self, p_triagem: triagem, p_consentimento: true
  });
  return error ? error.message : null;
}

export interface PedidoIdade {
  id: string; user_id: string; username: string; display_name: string; avatar_url: string | null;
  nascimento_cadastro: string | null; doc_path: string; selfie_path: string; triagem: Triagem;
  enviado_em: string; tentativas: number;
}

export async function pedidosPendentes(): Promise<PedidoIdade[]> {
  const { data } = await supabase.rpc('admin_idade_pendentes');
  return (data ?? []) as PedidoIdade[];
}

/** Links de 5 minutos para ver as fotos (só o superadmin consegue gerar) */
export async function linksDasFotos(p: PedidoIdade): Promise<{ doc: string | null; selfie: string | null }> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls([p.doc_path, p.selfie_path], 300);
  return { doc: data?.[0]?.signedUrl ?? null, selfie: data?.[1]?.signedUrl ?? null };
}

/** Decide e apaga as fotos na hora. Se a remoção falhar, a limpeza diária apaga depois. */
export async function decidirPedido(id: string, aprovar: boolean, nascimento: string | null, motivo: string | null): Promise<string | null> {
  const { data, error } = await supabase.rpc('admin_idade_decidir', {
    p_id: id, p_aprovar: aprovar, p_nascimento: nascimento, p_motivo: motivo
  });
  if (error) return error.message;
  const arquivos = (data?.[0] ?? null) as { doc_path: string; selfie_path: string } | null;
  if (arquivos) {
    const { error: erroApagar } = await supabase.storage.from(BUCKET).remove([arquivos.doc_path, arquivos.selfie_path]);
    if (!erroApagar) await supabase.rpc('admin_idade_imagens_apagadas', { p_id: id });
  }
  return null;
}
