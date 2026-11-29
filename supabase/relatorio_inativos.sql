-- RELATÓRIO (somente leitura): quem não acessa há mais de 15 dias. NÃO apaga nem altera nada.
-- Como usar: painel do Supabase > SQL Editor > colar tudo > Run.
-- "Último acesso" é a data mais recente entre login, presença no app e atividade do perfil.
-- Administradores ficam de fora.
WITH acesso AS (
  SELECT p.id,
         p.created_at,
         GREATEST(
           p.created_at,
           COALESCE(u.last_sign_in_at, p.created_at),
           COALESCE(up.last_seen_at, p.created_at),
           COALESCE(p.last_active_at, p.created_at)
         ) AS ultimo_acesso
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  LEFT JOIN public.user_presence up ON up.user_id = p.id
  WHERE NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = p.id)
),
faixas AS (
  SELECT CASE
           WHEN ultimo_acesso >= now() - INTERVAL '15 days' THEN '1) acessou nos últimos 15 dias (fica)'
           WHEN ultimo_acesso >= now() - INTERVAL '30 days' THEN '2) parado de 16 a 30 dias'
           WHEN ultimo_acesso >= now() - INTERVAL '60 days' THEN '3) parado de 31 a 60 dias'
           WHEN ultimo_acesso >= now() - INTERVAL '90 days' THEN '4) parado de 61 a 90 dias'
           ELSE '5) parado há mais de 90 dias'
         END AS faixa,
         id, created_at
  FROM acesso
)
SELECT f.faixa,
       count(*) AS usuarios,
       count(*) FILTER (WHERE f.created_at >= now() - INTERVAL '30 days') AS cadastrados_ha_menos_de_30_dias,
       count(*) FILTER (WHERE EXISTS (
         SELECT 1 FROM storage.objects o WHERE o.owner_id = f.id::text)) AS com_arquivos_enviados,
       pg_size_pretty(COALESCE(sum((
         SELECT sum((o.metadata->>'size')::bigint) FROM storage.objects o WHERE o.owner_id = f.id::text)), 0)) AS espaco_dos_arquivos
FROM faixas f
GROUP BY f.faixa
ORDER BY f.faixa;
