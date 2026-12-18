-- Chave da Community API por fazenda: cada pessoa usa a própria chave (VIP + Bumpkin 50+).
-- A chave fica só no banco e só as edge functions (service role) leem ela: nunca volta
-- ao navegador, nunca vai para o app e nunca aparece em log. Sem chave guardada, a fazenda
-- NÃO é lida pelo servidor: não existe chave compartilhada, cada jogador usa a própria.
-- Pode ser colado inteiro no SQL Editor do Supabase; rodar de novo é seguro.

CREATE TABLE IF NOT EXISTS public.sflpro_farm_keys (
  farm_id BIGINT PRIMARY KEY REFERENCES public.sflpro_farms(farm_id) ON DELETE CASCADE,
  api_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sflpro_farm_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sflpro_farm_keys FROM anon, authenticated;
