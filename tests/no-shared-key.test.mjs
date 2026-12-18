import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Regra do Markos: ninguém usa a chave de outro. Sem chave reserva/compartilhada
// no servidor — cada fazenda só é lida com a API Key pessoal daquele jogador.
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('edge functions não leem nenhuma chave compartilhada do ambiente', () => {
  for (const path of [
    'supabase/functions/_shared/server.ts',
    'supabase/functions/push-api/index.ts',
    'supabase/functions/push-tick/index.ts',
  ]) {
    assert.doesNotMatch(read(path), /SFL_API_KEY/, path);
  }
});

test('fazenda sem chave pessoal não é lida: fetchFarm recusa e fetchFarms pula', () => {
  const server = read('supabase/functions/_shared/server.ts');
  assert.match(server, /'no-key'/);
  assert.match(server, /noKey\.push/);
  assert.doesNotMatch(server, /headersFor\(key \|\| undefined\)/);
});

test('ativar notificações registra a chave pessoal antes do subscribe', () => {
  const push = read('src/lib/push.js');
  const save = push.indexOf('await saveFarmKey(farmId, apiKey);');
  const subscribe = push.indexOf("action: 'subscribe'");
  assert.ok(save > -1 && subscribe > -1 && save < subscribe);
  assert.match(push, /push\.noKey/);
});
