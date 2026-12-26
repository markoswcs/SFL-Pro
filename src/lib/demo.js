// Fazenda de exemplo: uma foto real, sem dados pessoais, com todos os horários
// empurrados para agora. Assim os timers aparecem crescendo, e não vencidos.
const DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}(?=$|T)/;

export function shiftDates(value, delta) {
  const days = Math.round(delta / DAY) * DAY;
  const text = s => s.replace(ISO_DAY, d => new Date(Date.parse(d) + days).toISOString().slice(0, 10));
  const walk = v => {
    // Datas em milissegundos, de 2020 a 2033. Quantidades do jogo ficam longe dessa faixa.
    if (typeof v === 'number') return v > 1.58e12 && v < 2e12 ? v + delta : v;
    if (typeof v === 'string') return text(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [text(k), walk(x)]));
    return v;
  };
  return walk(value);
}

const enteredAt = Date.now();
export async function loadDemoFarm(name) {
  const { default: demo } = await import('../../fixtures/demo-farm.json');
  return { ...shiftDates(demo.farm, enteredAt - demo.takenAt), username: name };
}
