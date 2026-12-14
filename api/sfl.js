// Proxy do mesmo domínio para as APIs do jogo, que não liberam CORS para o navegador.
// Community API: cada jogador usa a própria chave, que o app guarda no aparelho e manda
// no header x-api-key; aqui ela só é repassada. Não existe chave do servidor.
// As outras APIs são públicas; as respostas delas ficam em cache na borda da Vercel
// (a API limita ~1 requisição a cada 5 s por IP).
const ALLOWED_HOSTS = new Set(['sfl.world', 'api.sunflower-land.com', 'api.yakkamon.com']);

function cacheSeconds(url) {
  if (url.hostname === 'api.yakkamon.com') return 120;
  if (url.pathname.startsWith('/img/')) return 60 * 60 * 24 * 7;
  if (url.hostname === 'sfl.world') return 60;
  return 180;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método não permitido' });

  let target;
  try {
    target = new URL(String(req.query.url ?? ''));
  } catch {
    return res.status(400).json({ error: 'URL inválida' });
  }
  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
    return res.status(400).json({ error: 'Destino não permitido' });
  }

  const headers = { Accept: 'application/json', 'User-Agent': 'SFLPro/2.0 (+https://github.com/markoswcs/SuperSFL)' };
  const community = target.hostname === 'api.sunflower-land.com';
  if (community) {
    // A chave é do jogador: vem do app no header e é repassada como está.
    const key = String(req.headers['x-api-key'] ?? '').trim();
    if (!key || key.length > 200) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(401).json({ error: 'Informe sua API Key nos ajustes.' });
    }
    headers['x-api-key'] = key;
  }

  try {
    let upstream = await fetch(target, { headers, signal: AbortSignal.timeout(15_000) });
    // Bateu no limite por IP: espera o intervalo pedido pela API e tenta uma vez.
    if (upstream.status === 429) {
      await new Promise(r => setTimeout(r, 5_500));
      upstream = await fetch(target, { headers, signal: AbortSignal.timeout(15_000) });
    }
    // Imagens (usadas para montar o ícone da notificação) passam como binário.
    const isImage = (upstream.headers.get('content-type') ?? '').startsWith('image/');
    const body = isImage ? Buffer.from(await upstream.arrayBuffer()) : await upstream.text();
    const ttl = cacheSeconds(target);
    // Resposta da Community API depende da chave de quem pediu: nunca vai para o
    // cache compartilhado da borda, senão um jogador sem chave receberia a foto
    // guardada da consulta de outro.
    res.setHeader('Cache-Control', community || !upstream.ok ? 'private, no-store' : `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}`);
    res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json');
    return res.status(upstream.status).send(body);
  } catch (error) {
    return res.status(502).json({ error: 'Falha ao falar com a API do jogo', detail: String(error?.message ?? error) });
  }
}
