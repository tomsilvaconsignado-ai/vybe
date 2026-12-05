// Sites com lista de salas online (vitrine com miniaturas). Cada um só aparece se o link de afiliado
// dele estiver na lista de parceiros (app_settings 'public.ao_vivo').
import {
  afiliadoDoLink, campanhaDoLink, enderecoCam4, enderecoDasSalas, salasCam4, salasValidas,
  type FonteDeSalas, type Genero, type Parceiro, type Sala
} from './aoVivo';

export interface Filtros { genero: Genero | null; regiao: boolean; pagina: number; porPagina: number }

export interface Fonte {
  parceiro: FonteDeSalas;
  titulo: string;
  /** rótulo do filtro de região (ligado por padrão) */
  regiao: string;
  generos: Genero[];
  endereco: (f: Filtros) => string;
  ler: (json: unknown) => Sala[];
}

export function fontesDosParceiros(parceiros: Parceiro[]): Fonte[] {
  const fontes: Fonte[] = [];
  for (const p of parceiros) {
    if (p.id === 'chaturbate') {
      const campanha = campanhaDoLink(p.url);
      if (campanha) fontes.push({
        parceiro: 'chaturbate', titulo: 'Ao vivo agora no Chaturbate', regiao: 'América do Sul', generos: ['f', 'c', 'm', 't'],
        endereco: f => enderecoDasSalas(campanha, { genero: f.genero, sulAmerica: f.regiao, pagina: f.pagina, porPagina: f.porPagina }),
        ler: salasValidas
      });
    }
    if (p.id === 'cam4') {
      const afiliado = afiliadoDoLink(p.url);
      if (afiliado) fontes.push({
        parceiro: 'cam4', titulo: 'Ao vivo agora no CAM4', regiao: 'Brasil', generos: ['f', 'm', 't'],
        endereco: f => enderecoCam4(afiliado, { genero: f.genero, brasil: f.regiao, pagina: f.pagina, porPagina: f.porPagina }),
        ler: salasCam4
      });
    }
  }
  return fontes;
}
