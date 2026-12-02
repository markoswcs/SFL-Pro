-- SFL Pro: resumo do dia de farm (lucro e prejuízo).
-- Uma foto das moedas e do FLOWER na primeira leitura de cada dia (UTC) e, quando o dia vira,
-- o resumo fechado do dia anterior. Rodar de novo é seguro.
CREATE TABLE IF NOT EXISTS public.sflpro_daily (
  farm_id BIGINT NOT NULL,
  day DATE NOT NULL,
  coins NUMERIC NOT NULL DEFAULT 0,
  balance NUMERIC NOT NULL DEFAULT 0,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  report JSONB,
  PRIMARY KEY (farm_id, day)
);

ALTER TABLE public.sflpro_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sflpro_daily FROM anon, authenticated;
