# SFL Pro 🌻

App web instalável (PWA) para jogadores de **Sunflower Land**: timers de tudo o que está crescendo na fazenda, mercado com preços em reais e **notificações push em tempo real**, escolhendo categoria por categoria e item por item o que avisar.

Cada jogador informa seu **Farm ID** e sua própria **Community API Key**. A chave fica salva no navegador e é enviada ao proxy para as consultas do app. As notificações em segundo plano ainda usam a chave configurada no servidor Supabase.

## Funcionalidades

- **Fazenda:** perfil com a foto do bumpkin, Farm ID e link da ilha para copiar, saldos (FLOWER em R$/US$/€), calculadora de FLOWER, dias restantes de VIP e quanto custa renovar, progresso da expansão da ilha com os recursos necessários, próximo item a ficar pronto e timers de plantações, estufa, frutas, flores, árvores, pedras, ferro, ouro, crimstone, sunstone, petróleo, sal, animais, colmeias, composteiras, cozinha, máquina de plantio, galpão de cura, caixa de criação e baú diário, com anel de progresso, quantidade estimada pelos seus boosts e há quanto tempo cada item está pronto. Também mostra a próxima abertura da Floating Island e os mutantes do capítulo atual e do próximo.
- **Mercado:** preços do P2P com busca e favoritos, valor do seu inventário, suas vendas (com o FLOWER recebido, já sem taxa) e novidades oficiais.
- **Alertas:** push com o app fechado (o servidor relê a fazenda a cada 2 min e envia em até 10 s depois que algo fica pronto, com a imagem do item): colheitas com a quantidade, animais acordando e pedindo carinho, vendas no mercado com o FLOWER recebido e abertura da Floating Island, aviso no segundo exato com o app aberto, e liga/desliga por categoria e por item.
- **Yakkamon:** troque o app para o novo jogo da mesma equipe no topo da tela. **Lutas** diz quem levar contra cada rival ou combate de ginásio (com a tabela de tipos), **Guia** responde buscas como “quem ganha do Moogma” ou “onde capturar Conkar”, e a **Yakkapedia** traz as 39 espécies. O **Início** mostra o que vale hoje no jogo e o seu time, e há o ranking público. Os dados ficam em `src/data/yakkamon.json` e são refeitos com `node scripts/yakkamon-data.mjs`; textos e tabelas fixas estão em `src/lib/yakkaGuide.js`. Ícones dos elementos em `src/assets/types` (arte do jogo, Phosphor MIT, Font Awesome CC BY 4.0 e Lorc/game-icons.net CC BY 3.0). O jogo ainda não tem API de jogador; quando tiver, timers e avisos entram ali.
- **Detalhes ao tocar:** cada timer, o VIP, a expansão e o saldo abrem uma gaveta com tudo detalhado.
- **Português e inglês**, escolhido no primeiro acesso e trocável nos ajustes (as notificações seguem o idioma).
- **Instalável:** funciona offline com o último estado, atalhos e badge com a quantidade de itens prontos.
- Imagens: arte oficial do repositório do jogo, com a sfl.world como reserva.

## Como funciona

```
Navegador (Vite + React, PWA)
  ├─ /api/sfl  → função da Vercel: proxy para sfl.world e api.sunflower-land.com (repassa a chave do jogador; respostas privadas sem cache compartilhado)
  └─ push-api  → edge function Supabase: inscreve/desinscreve o aparelho e salva preferências
Supabase
  ├─ pg_cron (a cada 15 s) → push-tick: lê as fazendas em lote (getFarms), guarda os timers e envia os pushes
  └─ tabelas sflpro_* sem acesso público (só as funções, com service role)
```

As regras de tempo ficam em `supabase/functions/_shared/farm-timers.js` e são usadas pelo app e pelo servidor.

## Rodar localmente

```bash
npm install
cp .env.example .env.local   # opcional para as variáveis públicas do app
npm run dev
```

Testes das regras de tempo: `npm test`.

## Publicar

### Vercel (site)

1. Importe o repositório na Vercel. O `vercel.json` já define build e rotas.
2. Cada jogador informa sua Community API Key na tela de ajustes do app.

### Supabase (notificações)

1. **Banco:** abra o **SQL Editor** do projeto, cole todo o arquivo `supabase/migrations/20261023000000_sflpro_push_v2.sql` e rode. Ele apaga as tabelas antigas, cria as novas e agenda o cron. Depois cole e rode também `supabase/migrations/20261026000000_sflpro_push_v3.sql` (colunas de quantidade e dados extras, cron a cada 10 segundos). Os dois podem rodar de novo sem problema.
2. **Segredos das funções:** em **Edge Functions → Secrets**, crie `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` (`mailto:seu@email`). Os valores VAPID estão em `supabase/.env`, que fica só no seu computador. Não existe chave compartilhada do jogo: cada jogador cadastra a própria Community API Key no app, e o servidor só lê cada fazenda com a chave dela.
3. **Funções:** o workflow `.github/workflows/deploy-functions.yml` publica `push-api` e `push-tick` a cada push na `main` que mexa em `supabase/functions`. Ele precisa do segredo `SUPABASE_ACCESS_TOKEN` no GitHub (**Settings → Secrets and variables → Actions**).

Para gerar um par VAPID novo: `npx web-push generate-vapid-keys`. A chave pública também vai em `src/config.js` (ou `VITE_VAPID_PUBLIC_KEY`).

---

Projeto de fã, sem vínculo oficial com Sunflower Land. Feito por markoswcs.

## Apoie

Visite a fazenda do criador (Farm ID 2601876753363557) ou envie qualquer valor para a carteira `0xDf1AE08B654e3d5a592b37C730baCa1D82d32720`.
