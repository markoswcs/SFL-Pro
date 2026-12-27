// Guia do Yakkamon: tabelas fixas e textos do app, conferidos em 22/12/2026 (acesso antecipado).
// Fontes: docs.yakkamon.com (oficial), primerascripto.com/pt/yakkamon e yakkamonworld.com (comunidade).
// Custos usam os ids de `items` em src/data/yakkamon.json, mais 'coins'.
const L = (pt, en) => ({ pt, en });
const DAY = 86_400_000;

export const GUIDE_DATE = '2026-12-22';
export const SOURCES = [
  ['docs.yakkamon.com', 'https://docs.yakkamon.com/'],
  ['PrimerasCripto', 'https://primerascripto.com/pt/yakkamon/'],
  ['YakkamonWorld', 'https://yakkamonworld.com/'],
];

export const TYPE = {
  normal: { ...L('Normal', 'Normal'), color: '#b3a289' }, grass: { ...L('Planta', 'Grass'), color: '#46bb48' }, water: { ...L('Água', 'Water'), color: '#45a9e2' },
  fire: { ...L('Fogo', 'Fire'), color: '#e2604f' }, rock: { ...L('Pedra', 'Rock'), color: '#8f8578' }, wind: { ...L('Vento', 'Wind'), color: '#c2a27c' },
  electric: { ...L('Elétrico', 'Electric'), color: '#e2b93b' }, bug: { ...L('Inseto', 'Bug'), color: '#8fae2b' }, ice: { ...L('Gelo', 'Ice'), color: '#5cc4cf' },
  dark: { ...L('Sombrio', 'Dark'), color: '#75688c' }, psychic: { ...L('Psíquico', 'Psychic'), color: '#c04fb4' }, spirit: { ...L('Espírito', 'Spirit'), color: '#8a6be0' },
  dragon: { ...L('Dragão', 'Dragon'), color: '#5a6fe0' },
};
// Nomes que também são recurso da fazenda ("+1 Pedra", "Water well", "on Grass") não contam como elemento.
const NOT_TYPE = { before: /(\+\d+ |a cada \d de |every \d |Grass on |Wood, )$/u, after: /^( colet| collected| gathered| well| plot| Charm| de cauda| contrário)/u };
/** Quebra um texto em pedaços, separando os elementos citados: 'leve Fogo' → ['leve ', { type: 'fire', text: 'Fogo' }]. */
export function typeParts(text, lang) {
  const ids = Object.keys(TYPE), names = ids.map(k => TYPE[k][lang].toLowerCase());
  const out = [];
  let from = 0;
  for (const m of text.matchAll(new RegExp(`(?<!\\p{L})(${names.join('|')})(?!\\p{L})`, 'giu'))) {
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
    const named = m[0][0] !== m[0][0].toLowerCase() || /(contra|against) $/i.test(before);
    if (!named || NOT_TYPE.before.test(before) || NOT_TYPE.after.test(after)) continue;
    if (m.index > from) out.push(text.slice(from, m.index));
    out.push({ type: ids[names.indexOf(m[0].toLowerCase())], text: m[0] });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}
export const RARITY = { common: L('Comum', 'Common'), uncommon: L('Incomum', 'Uncommon'), exotic: L('Exótico', 'Exotic'), rare: L('Raro', 'Rare'), legendary: L('Lendário', 'Legendary'), always: L('Sempre aprende', 'Always learned') };
export const ARCH = {
  balanced: { ...L('Equilibrado', 'Balanced'), d: L('tudo igual', 'even') }, swift: { ...L('Veloz', 'Swift'), d: L('mais ATQ e VEL, menos HP e DEF', 'more ATK and SPD, less HP and DEF') },
  glassCannon: { ...L('Canhão de vidro', 'Glass Cannon'), d: L('o maior ATQ, pouca defesa', 'highest ATK, little defense') }, tank: { ...L('Tanque', 'Tank'), d: L('mais HP e DEF, menos ATQ e VEL', 'more HP and DEF, less ATK and SPD') },
  support: { ...L('Suporte', 'Support'), d: L('mais VEL, menos ATQ e DEF', 'more SPD, less ATK and DEF') }, bruiser: { ...L('Brigão', 'Bruiser'), d: L('mais HP e ATQ, menos VEL', 'more HP and ATK, less SPD') },
};
export const ZONE = { clover: L('Prado dos Trevos', 'Clover Meadow'), bramble: L('Campos de espinheiros', 'Bramble Fields'), mistmere: L('Pântano Brumoso', 'Mistmere Marsh'), farm: L('Sua fazenda', 'Your farm') };
export const MOOD = { friendly: L('Amigável: nunca foge', 'Friendly: never runs'), timid: L('Tímido: pode fugir', 'Timid: may run'), agitated: L('Agitado: cada refeição pode assustar; foge no 3º susto', 'Agitated: each feed may scare it; runs on the 3rd scare') };
export const WHEN = { any: L('Dia e noite', 'Day and night'), day: L('Só de dia', 'Daytime only'), night: L('Só de noite', 'Night only') };
export const REACH = { melee: L('corpo a corpo', 'melee'), ranged: L('à distância', 'ranged'), magic: L('mágico', 'magic') };

/** Quem não aparece no safári. */
export const NOT_WILD = {
  genesis: L('Não aparece no safári: hoje só vem com os NFT Genesis.', 'Not in the Safari: for now it only comes with Genesis NFTs.'),
  legendary: L('Lendário: por enquanto só pelos NFT Genesis e pelos eventos. A equipe anunciou uma ilha onde eles poderão ser caçados quando o acesso antecipado acabar.', 'Legendary: for now only through Genesis NFTs and events. The team announced an island where they can be hunted once early access ends.'),
  lunasaw: L('Fica num pódio no Prado dos Trevos (Oeste, no meio), um por jogador, e só durante o acesso antecipado. Cada lançamento gasta 1 insígnia: você ganha uma na primeira vez que vence cada andar de chefe (12) e uma por desafio diário vencido. Até o 27º lançamento a chance é baixa; no 28º pula para 28% e no 100º é garantida. Em média são 24 insígnias, e com 35 a chance de já ter capturado é 97,5%.', 'Sits on a podium in Clover Meadow (West, middle), one per player, early access only. Each throw spends 1 badge: you get one the first time you beat each boss floor (12) and one per daily challenge won. Odds stay low until throw 27, jump to 28% on throw 28 and are guaranteed on throw 100. On average it takes 24 badges; with 35 you have a 97.5% chance of already having it.'),
};

export const STATUS = [
  ['burn', L('Queimar', 'Burn'), L('Perde 1 de vida por segundo por acúmulo, durante 12 s. Cada novo acúmulo reinicia o tempo de todos. Quem é fraco contra Fogo perde mais.', 'Loses 1 HP per second per stack for 12 s. Each new stack resets the timer. Worse on types weak to Fire.')],
  ['poison', L('Envenenar', 'Poison'), L('Perde 5 de vida por segundo até o fim do combate. Não acumula e só sai se for removido.', 'Loses 5 HP per second until the battle ends. Does not stack and only goes away if cleansed.')],
  ['strain', L('Tensão', 'Strain'), L('Leva um golpe (poder 10) toda vez que ataca ou usa habilidade, enquanto quem aplicou estiver em campo.', 'Takes a hit (power 10) every time it attacks or uses a skill, while whoever applied it is on the field.')],
  ['stun', L('Atordoar', 'Stun'), L('Não faz nada: nem golpe, nem barra, nem habilidade. Dura de 2 a 12 s e só o tempo tira.', 'Does nothing: no attacks, no bar, no skills. Lasts 2–12 s and only time removes it.')],
  ['exhaust', L('Exaurir', 'Exhaust'), L('A barra não carrega e as habilidades ficam travadas, mas o golpe básico continua. Várias habilidades fortes exaurem quem as usa.', 'The bar does not charge and skills are locked, but basic attacks continue. Many strong skills exhaust their own user.')],
  ['confuse', L('Confundir', 'Confuse'), L('Por 12 s, ao usar uma habilidade sai outra aleatória, em alvo aleatório.', 'For 12 s, using a skill casts a random one on a random target.')],
  ['taunt', L('Provocar', 'Taunt'), L('As habilidades do alvo vão para quem provocou, se alcançarem. Golpes básicos não mudam. Boa para tanques.', 'The target’s skills go to the taunter if in reach. Basic attacks do not change. Good on tanks.')],
  ['echo', L('Eco e Marcado', 'Echo and Marked'), L('O alvo fica marcado; quando quem usou o Eco lança uma habilidade sem Eco, o efeito marcado se repete uma vez.', 'The target is marked; when the Echo user casts a non-Echo skill, the marked effect repeats once.')],
  ['shield', L('Escudo', 'Shield'), L('Absorve o dano antes da vida. Escudos se somam.', 'Absorbs damage before HP. Shields add up.')],
  ['thorns', L('Espinhos', 'Thorns'), L('Quem ataca sofre dano, é queimado ou perde atributos, conforme a habilidade. Dura de 12 a 24 s.', 'Attackers take damage, get burned or lose stats, depending on the skill. Lasts 12–24 s.')],
  ['dodge', L('Esquiva', 'Dodge'), L('Metade dos golpes básicos recebidos erra por 12 s. Habilidades acertam mesmo assim.', 'Half of the incoming basic attacks miss for 12 s. Skills still land.')],
  ['immune', L('Imune', 'Immune'), L('O dano de um tipo não faz nada por 8 s (hoje só Slowth, contra Fogo).', 'One type’s damage does nothing for 8 s (currently only Slowth, against Fire).')],
  ['dig', L('Cavar', 'Dig'), L('Bloqueia golpes básicos e habilidades de Vento e Elétrico por 6 a 12 s.', 'Blocks basic attacks and Wind and Electric skills for 6–12 s.')],
].map(([id, n, d]) => ({ id, n, d }));

const N = { tree: L('Árvore', 'Tree'), bush: L('Arbusto de frutas', 'Fruit bush'), rock: L('Pedra', 'Rock'), plot: L('Terra fértil', 'Fertile plot'), well: L('Poço de água', 'Water well'), clay: L('Argila', 'Clay') };
const plus = (k, n = 1) => L(`+${n} ${N[k].pt}`, `+${n} ${N[k].en}`);
/** Expansões do terreno: [nº, XP, tempo em segundos, custo, o que traz, ginásio que abre]. */
export const EXPANSIONS = [
  [2, 30, 4, { wood: 1 }, [L('Canteiro de grama', 'Grass plot'), plus('tree'), L('Zona de caça', 'Hunting zone')]],
  [3, 30, 15, { grass: 1 }, [plus('rock')]],
  [4, 30, 20, { grass: 1 }, [plus('bush'), plus('tree')]],
  [5, 30, 40, { wood: 3, berries: 1, coins: 20 }, [L('Oficina', 'Workshop')]],
  [6, 30, 45, { lumber: 1, coins: 40 }, [plus('tree')]],
  [7, 50, 0, {}, [plus('tree', 2), L('seu ovo inicial choca', 'your starter egg hatches')], 'land7'],
  [8, 55, 60, { 'iron-ore': 1, lumber: 3, coins: 40 }, [plus('tree'), plus('bush')]],
  [9, 60, 0, {}, [plus('plot')], 'land9'],
  [10, 65, 3600, { stone: 20, lumber: 5, coins: 50 }, [plus('tree'), plus('bush'), L('recompensas de treinador', 'trainer rewards')]],
  [11, 150, 5400, { lumber: 20, coins: 50 }, [plus('plot')]],
  [12, 170, 7200, { berries: 150, stone: 20, coins: 75 }, [plus('rock'), plus('well'), L('começam o dia e a noite', 'day and night begin')]],
  [13, 190, 9000, { wood: 150, berries: 150, stone: 20, coins: 100 }, [plus('tree')]],
  [14, 210, 14400, { stone: 120, chargrass: 1, lumber: 15, coins: 200 }, [plus('clay', 2)]],
  [15, 230, 0, {}, [plus('plot')], 'land15'],
  [16, 250, 21600, { 'clay-bricks': 2, stone: 100, lumber: 20, coins: 200 }, [plus('well'), plus('rock')]],
  [17, 270, 28800, { stone: 150, 'clay-bricks': 1, lumber: 20, coins: 200 }, [L('só terreno', 'land only')]],
  [18, 290, 36000, { chargrass: 30, 'clay-bricks': 2, wood: 4, coins: 250 }, [plus('clay'), L('Follish passa a aparecer nos Campos de espinheiros', 'Follish starts appearing in Bramble Fields')]],
  [19, 310, 43200, { psycrops: 150, 'clay-bricks': 3, coins: 250 }, [plus('bush')]],
  [20, 330, 0, {}, [L('só terreno', 'land only')], 'land20'],
  [21, 350, 64800, { crystalcrop: 40, stone: 80, coins: 250 }, [L('Oficina de poções', 'Potion workshop')]],
  [22, 370, 86400, { coins: 2000 }, [plus('plot')]],
].map(([n, xp, secs, cost, gives, gym]) => ({ n, xp, secs, cost, gives, gym }));

const S = (n, cost, cap, add) => [L(`Melhoria de armazenamento ${n}`, `Storage upgrade ${n}`), 'workshop', 20, cost, L(`+${add.toLocaleString('pt-BR')} numa caixa (fica com ${cap.toLocaleString('pt-BR')}). Vão em ordem, da 1 à 6.`, `+${add.toLocaleString('en-US')} in one bin (total ${cap.toLocaleString('en-US')}). They go in order, 1 to 6.`)];
const PLANT = L('Enche a energia de Normal, Planta, Inseto, Vento e Fogo', 'Fills the energy of Normal, Grass, Bug, Wind and Fire');
const MINERAL = L('Enche a energia de Água, Pedra, Elétrico e Gelo', 'Fills the energy of Water, Rock, Electric and Ice');
const ENERGY = L('Enche a energia de Sombrio, Psíquico, Espírito e Dragão', 'Fills the energy of Dark, Psychic, Spirit and Dragon');
const heal = d => L(`Cura 80 de vida: ${d.pt.split(' de ').slice(1).join(' de ')}`, `Heals 80 HP: ${d.en.split(' of ')[1]}`);
/** Receitas: [nome, onde, segundos, custo, para que serve]. */
export const RECIPES = [
  [L('Tábuas', 'Lumber'), 'workshop', 25.5, { wood: 3, coins: 10 }, L('Expansões, pedidos e mercado', 'Expansions, contracts and market')],
  [L('Minério de ferro', 'Iron Ore'), 'workshop', 25.5, { stone: 2, coins: 30 }, L('Melhorias, captura e pedidos bem pagos', 'Upgrades, catching and well-paid contracts')],
  [L('Tijolos de argila', 'Clay Bricks'), 'workshop', 25.5, { clay: 2, water: 2, coins: 50 }, L('Expansões avançadas e captura de exóticos', 'Late expansions and catching exotics')],
  [L('Fonte termal', 'Hot spring'), 'workshop', 30, { wood: 100, coins: 500 }, L('Mais um lugar para descansar', 'One more place to rest')],
  [L('Comedouro', 'Feeder'), 'workshop', 30, { lumber: 1, coins: 60 }, L('Quem fica sem energia come sozinho, se “Comer nos comedouros” estiver marcado nas Tarefas', 'Yakkamon out of energy eat on their own if “Eat at feeders” is on in Tasks')],
  [L('Panela', 'Pot'), 'workshop', 30, { lumber: 2, coins: 100 }, L('Mais uma cozinha', 'One more kitchen')],
  S(1, { wood: 50, stone: 5, coins: 200 }, 100, 50), S(2, { lumber: 8, 'iron-ore': 3, coins: 400 }, 200, 100), S(3, { lumber: 12, 'clay-bricks': 2, coins: 800 }, 400, 200),
  S(4, { lumber: 30, 'iron-ore': 10, 'clay-bricks': 2, coins: 1000 }, 1600, 1200), S(5, { lumber: 80, 'iron-ore': 30, 'clay-bricks': 5, coins: 1500 }, 6400, 4800), S(6, { lumber: 200, 'iron-ore': 60, 'clay-bricks': 10, crystalcrop: 5, coins: 2000 }, 16000, 9600),
  [L('Ração vegetal', 'Plant Feed'), 'pot', 10, { grass: 1 }, PLANT], [L('Ração mineral', 'Mineral Feed'), 'pot', 10, { rockfruit: 1 }, MINERAL], [L('Ração energética', 'Energy Feed'), 'pot', 10, { psycrops: 1 }, ENERGY],
  [L('Ração de grama ígnea', 'Chargrass Feed'), 'pot', 10, { chargrass: 2 }, heal(PLANT)], [L('Ração de fruta de fogo', 'Firefruit Feed'), 'pot', 10, { firefruit: 2 }, heal(MINERAL)], [L('Ração de cultivo brasa', 'Embercrop Feed'), 'pot', 10, { embercrop: 2 }, heal(ENERGY)],
  [L('Poção de cura', 'Healing Potion'), 'potions', 20, { berries: 5, water: 20 }, L('Na luta: cura 30% da vida', 'In battle: heals 30% HP')],
  [L('Poção de carga', 'Charge Potion'), 'potions', 30, { firefruit: 5, water: 20 }, L('Na luta: +20% ATQ por 10 s', 'In battle: +20% ATK for 10 s')],
  [L('Poção robusta', 'Sturdy Potion'), 'potions', 30, { rockfruit: 5, water: 20 }, L('Na luta: +20% DEF por 10 s', 'In battle: +20% DEF for 10 s')],
].map(([n, at, secs, cost, d]) => ({ n, at, secs, cost, d }));
export const STATION = { workshop: L('Oficina', 'Workshop'), pot: L('Panela', 'Pot'), potions: L('Oficina de poções', 'Potion workshop') };

/** De onde vem cada recurso. */
export const RESOURCE = {
  wood: L('Árvores. Voltam em 6 min; cada golpe leva 2 s.', 'Trees. Regrow in 6 min; each hit takes 2 s.'),
  berries: L('Arbustos. Voltam em 48 s e colher não gasta energia.', 'Bushes. Regrow in 48 s, and picking uses no energy.'),
  stone: L('Rochas. Só o tipo Pedra minera, 4 min por golpe, e o veio não acaba.', 'Rocks. Only Rock types mine it, 4 min per hit, and the vein never runs out.'),
  water: L('Poço de água, só pelo tipo Água. Enche em 6 s. A partir da expansão 12.', 'Water well, Water types only. Refills in 6 s. From expansion 12.'),
  clay: L('Poço de argila, a partir da expansão 14. Esgota: reabrir são 4 h de trabalho, divididas entre até 4 Yakkamon de Pedra ou Inseto.', 'Clay pit, from expansion 14. It runs out: reopening takes 4 h of work, shared by up to 4 Rock or Bug Yakkamon.'),
  grass: L('Canteiro. Só o tipo Planta cultiva.', 'Plot. Only Grass types can grow it.'),
  rockfruit: L('Canteiro, pelo tipo Pedra.', 'Plot, grown by Rock types.'),
  psycrops: L('Canteiro, só pelo tipo Psíquico.', 'Plot, Psychic types only.'),
  chargrass: L('Canteiro com dois fazendeiros: um de Planta e um de Fogo.', 'Plot with two farmers: one Grass and one Fire.'),
  firefruit: L('Canteiro com dois fazendeiros: um de Pedra e um de Fogo.', 'Plot with two farmers: one Rock and one Fire.'),
  crystalcrop: L('Canteiro com dois fazendeiros: um Psíquico e um de Pedra. O mais raro da fazenda.', 'Plot with two farmers: one Psychic and one Rock. The rarest thing on the farm.'),
  embercrop: L('Canteiro com dois fazendeiros: um Psíquico e um de Fogo.', 'Plot with two farmers: one Psychic and one Fire.'),
};

/** Nível de treinador: XP que cada nível pede desde o anterior (2 a 20). */
export const TRAINER_XP = [150, 180, 215, 260, 310, 375, 450, 535, 645, 775, 930, 1115, 1335, 1605, 1925, 2310, 2775, 3330, 3995];

/** O que procurar num fazendeiro para cada trabalho (ids das habilidades, da melhor para a boa). */
export const JOBS = [
  ['wood', L('Madeira', 'Wood'), L('A árvore leva 6 min para voltar e o golpe só 2 s: vale tirar mais por golpe, não a velocidade.', 'The tree takes 6 min to regrow and a hit only 2 s: yield per hit matters, speed does not.'), ['between-two-worlds', 'wood-chopper', 'shredder', 'consecutive-gatherer']],
  ['stone', L('Pedra', 'Stone'), L('Cada golpe leva 4 min e o veio não acaba: velocidade vale tanto quanto rendimento.', 'Each hit takes 4 min and the vein never ends: speed is worth as much as yield.'), ['geologist', 'consecutive-gatherer', 'expert-gatherer', 'rock-dweller']],
  ['berries', L('Bagas', 'Berries'), L('Como na madeira: rendimento por colheita ou arbusto que volta antes.', 'Like wood: yield per pick, or bushes that regrow sooner.'), ['between-two-worlds', 'bird-berries', 'strong-sniffer', 'storage-pouch', 'consecutive-gatherer']],
  ['water', L('Água', 'Water'), L('Com vários poços, velocidade conta tanto quanto rendimento.', 'With several wells, speed counts as much as yield.'), ['absorbent', 'consecutive-gatherer', 'expert-gatherer', 'natural-fisherman']],
  ['clay', L('Argila', 'Clay'), L('O poço esgota: o que importa é tirar mais de cada um.', 'The pit runs out: getting more out of each one is what matters.'), ['between-two-worlds', 'consecutive-gatherer', 'clay-collector']],
  ['crops', L('Cultivos', 'Crops'), L('Procure a habilidade do cultivo que ele faz.', 'Look for the skill of the crop it grows.'), ['smelter', 'natural-seed', 'psycrop-maker', 'green-thumb', 'rock-fruit-enthusiast']],
].map(([id, n, d, skills]) => ({ id, n, d, skills }));

const T = (id, group, pt, en, bodyPt, bodyEn, extra = {}) => ({ id, group, n: L(pt, en), body: L(bodyPt, bodyEn), ...extra });
/** Artigos do guia. Cada item do corpo é um parágrafo. */
export const TOPICS = [
  T('start', 'start', 'Primeiros passos', 'First steps', [
    'Ponha seus Yakkamon para trabalhar. Cada um é fazendeiro ou lutador; os lendários fazem as duas coisas. Você começa com 3 vagas na fazenda e ganha uma a cada 2 níveis de treinador.',
    'Expanda rápido no começo: as expansões 2 a 8 levam no máximo 1 minuto. As 7, 9, 15 e 20 não se compram, abrem ao vencer um ginásio da sua fazenda.',
    'Faça um Comedouro (1 tábua e 60 moedas) e marque “Comer nos comedouros” na aba Tarefas de cada um. Sem isso, com fome, eles trabalham a 25% da velocidade.',
    'Capture mais alimentando os selvagens no safári e monte uma equipe de lutadores de tipos diferentes.',
    'Solte os repetidos: eles viram amuletos, que são o que sobe o nível dos outros.',
  ], [
    'Put your Yakkamon to work. Each one is a farmer or a fighter; legendaries do both. You start with 3 farm slots and gain one every 2 trainer levels.',
    'Expand fast at first: expansions 2 to 8 take a minute at most. 7, 9, 15 and 20 cannot be bought; they open when you beat one of your farm’s gyms.',
    'Craft a Feeder (1 lumber and 60 coins) and turn on “Eat at feeders” in each one’s Tasks tab. Otherwise, hungry Yakkamon work at 25% speed.',
    'Catch more by feeding wild ones in the Safari, and build a fighting team with different types.',
    'Release duplicates: they turn into charms, which is what levels up the others.',
  ]),
  T('battle', 'battle', 'Como funciona a luta', 'How battles work', [
    'Lutam até 3 de cada lado: frente, meio e fundo. Até 3 ficam na reserva e entram quando alguém cai.',
    'Golpes corpo a corpo e à distância acertam sempre o rival da frente. O corpo a corpo só alcança de quem está na frente ou no meio: no fundo, ele não ataca. Ponha no fundo quem bate à distância.',
    'Os golpes básicos saem sozinhos. Cada lutador tem uma barra: quando enche, lança uma habilidade. Levar três habilidades não dá mais lançamentos, dá mais opções.',
    'Cabe 1 habilidade até o nível 9, 2 do 10 ao 19 e 3 a partir do 20.',
    'Na frente, um que aguente (muito HP e DEF, ou que resista ao tipo do rival). Atrás, quem tem vantagem de tipo.',
    'O tipo Espírito ignora a defesa do rival nos golpes básicos: ótimo contra tanques.',
  ], [
    'Up to 3 fight on each side: front, middle and back. Up to 3 more wait in reserve and step in when someone falls.',
    'Melee and ranged attacks always hit the front rival. Melee only reaches from the front or middle: from the back it cannot attack. Put ranged attackers in the back.',
    'Basic attacks happen on their own. Each fighter has a bar: when it fills, it casts a skill. Bringing three skills does not mean more casts, only more options.',
    'You get 1 skill slot up to level 9, 2 from 10 to 19 and 3 from 20 on.',
    'In front, someone sturdy (lots of HP and DEF, or resistant to the rival’s type). Behind, whoever has the type advantage.',
    'Spirit types ignore the rival’s defense with basic attacks: great against tanks.',
  ], { go: 'battle' }),
  T('types', 'battle', 'Vantagem de tipo: 1,25× ou 1,6×?', 'Type advantage: 1.25× or 1.6×?', [
    'As duas tabelas que circulam têm as mesmas relações entre os 13 tipos. O que muda é o número.',
    'Na luta, um golpe com vantagem causa ×1,6 e um com desvantagem ×0,63, segundo a comunidade que testou os combates. O 1,25× / 0,75× que aparece em imagens é só a classificação “forte” e “fraco”.',
    'Conta o tipo do golpe, não só o do Yakkamon: uma habilidade de outro tipo pode cobrir uma desvantagem.',
  ], [
    'Both charts going around have the same relations between the 13 types. Only the number differs.',
    'In battle, an advantaged hit deals ×1.6 and a disadvantaged one ×0.63, according to community testing. The 1.25× / 0.75× seen in images is just the “strong” and “weak” label.',
    'What counts is the type of the attack, not only of the Yakkamon: a skill of another type can cover a disadvantage.',
  ], { go: 'types' }),
  T('heal', 'battle', 'Cura entre as lutas', 'Healing between battles', [
    'O dano não some quando a luta acaba. Cada lutador se cura sozinho de vazio a cheio em 4 horas.',
    'Para não esperar, alimente pela tela da Equipe (um por um ou “Curar todos”). Cada ração de cura devolve 80 de vida: Grama ígnea, Fruta de fogo ou Cultivo brasa, conforme o tipo.',
    'O primeiro de cada espécie que você captura chega com a vida cheia; os repetidos chegam com a barra vazia.',
    'Poções são gastas na luta: cura de 30%, +20% de ATQ ou +20% de DEF. A oficina delas vem na expansão 21.',
  ], [
    'Damage does not vanish when the battle ends. Each fighter heals from empty to full in 4 hours.',
    'To skip the wait, feed them from the Team screen (one by one or “Heal all”). Each healing feed restores 80 HP: Chargrass, Firefruit or Embercrop, depending on type.',
    'The first of each species you catch arrives at full HP; duplicates arrive empty.',
    'Potions are spent in battle: 30% heal, +20% ATK or +20% DEF. Their workshop comes with expansion 21.',
  ]),
  T('level', 'battle', 'Subir de nível: amuletos', 'Leveling up: charms', [
    'Subir de nível custa amuletos do tipo da espécie. Eles vêm de soltar Yakkamon: 3 se a classe for S ou A, 2 se B ou C, 1 se D, E ou F.',
    'Soltar também devolve 1 de cada 4 amuletos gastos nele. Raros e lendários não dão amuleto, e não dá para soltar favorito, NFT nem o último que restou.',
    'Hoje o limite é o nível 30 para lutadores e 10 para fazendeiros. Um comum chega ao 30 com 157 amuletos; os níveis 31 a 60 já têm preço, mas ainda não abriram.',
  ], [
    'Leveling costs charms of the species’ type. They come from releasing Yakkamon: 3 for tier S or A, 2 for B or C, 1 for D, E or F.',
    'Releasing also returns 1 of every 4 charms spent on it. Rares and legendaries give none, and you cannot release a favorite, an NFT or your last one.',
    'The cap today is level 30 for fighters and 10 for farmers. A common reaches 30 with 157 charms; levels 31 to 60 are already priced but not open yet.',
  ]),
  T('tiers', 'battle', 'Classe (S a F) e arquétipo', 'Tier (S to F) and archetype', [
    'Todo Yakkamon nasce com uma classe: S 2,5%, A 5%, B 15%, C 22,5%, D 30%, E 15% e F 10%. Um S tem quase o dobro dos atributos de um F. Nas espécies mais raras, S, A e B saem um pouco menos.',
    'A raridade pesa muito: cada degrau (comum, incomum, exótico, raro, lendário) dá cerca de 21% a mais de atributos no total.',
    'O arquétipo diz para onde vão os pontos: Tanque aguenta, Canhão de vidro bate, Veloz ataca mais vezes. As chances de cada espécie estão na ficha dela.',
    'Nos fazendeiros o jogo não mostra a letra: Veloz é S ou A, Constante é B, C ou D, Preguiçoso é E ou F.',
  ], [
    'Every Yakkamon is born with a tier: S 2.5%, A 5%, B 15%, C 22.5%, D 30%, E 15% and F 10%. An S has almost twice the stats of an F. In rarer species, S, A and B are slightly less likely.',
    'Rarity matters a lot: each step (common, uncommon, exotic, rare, legendary) gives about 21% more total stats.',
    'The archetype decides where the points go: Tanks endure, Glass Cannons hit, Swifts attack more often. Each species’ odds are on its page.',
    'Farmers do not show the letter: Swift is S or A, Steady is B, C or D, Lazy is E or F.',
  ]),
  T('pvp', 'battle', 'PvP: ginásio de outros jogadores', 'PvP: other players’ gyms', [
    'Você monta um time de 3 para atacar e outro para defender. Aparecem os 20 rivais mais próximos da sua força (de metade ao dobro dela).',
    'Cada vitória dá 50 XP de treinador, uma vez por rival por dia, até 250 XP. Lutas de treino não dão XP.',
  ], [
    'You set up a team of 3 to attack and another to defend. You see the 20 rivals closest to your strength (from half to double).',
    'Each win gives 50 trainer XP, once per rival per day, up to 250 XP. Practice battles give none.',
  ]),
  T('daily', 'battle', 'Desafio diário e sino do ginásio', 'Daily challenge and gym bell', [
    'Vença a torre inteira de uma zona e o andar 3 dela vira desafio diário: paga 25% da XP e 10% das moedas.',
    'Cada desafio vencido dá um toque do sino. Você escolhe a espécie, entre as que vivem nas áreas abertas da zona, luta contra ela e, ao vencer, ela aparece sempre em classe S ou A.',
    'Se você já tem a espécie, as cores raras ficam 10 vezes mais prováveis nesse toque.',
    'O próximo desafio só abre depois de usar o sino e o selvagem ser capturado ou ir embora.',
  ], [
    'Beat a zone’s whole tower and its floor 3 becomes the daily challenge: it pays 25% of the XP and 10% of the coins.',
    'Each challenge won gives one bell ring. You pick a species that lives in the areas you opened, fight it and, if you win, it always shows up in tier S or A.',
    'If you already have the species, rare colors are 10 times more likely on that ring.',
    'The next challenge only opens after you use the bell and that wild one is caught or leaves.',
  ]),
  T('catch', 'catch', 'Como capturar', 'How to catch', [
    'Toque no selvagem e dê a comida que ele pede. Cada refeição tem uma chance de capturar, e a última (a que enche) sempre captura: 3 nos comuns, 5 nos incomuns e 7 nos exóticos.',
    'Tímidos e agitados podem fugir. Use o item de “Acalmar” antes da refeição de risco: no tímido, a 3ª costuma ser a perigosa.',
    'Existe sempre uma captura garantida, pagando a média de refeições mais 25%, ou com gemas.',
    'A segunda captura da mesma espécie costuma pedir outra comida. A ficha de cada um mostra as duas.',
    'Quem está fora do horário dorme no mapa e não pode ser alimentado.',
  ], [
    'Tap the wild one and give the food it asks for. Each feed has a chance to catch, and the last one (when it is full) always does: 3 for commons, 5 for uncommons and 7 for exotics.',
    'Timid and agitated ones may run. Use the “Calm” item before the risky feed: for timid ones it is usually the 3rd.',
    'There is always a guaranteed catch, paying the average number of feeds plus 25%, or with gems.',
    'The second catch of the same species usually asks for different food. Each page shows both.',
    'Those out of their hours sleep on the map and cannot be fed.',
  ]),
  T('spawns', 'catch', 'Quando os selvagens chegam', 'When wild ones arrive', [
    'Comum: um a cada 30 min, até 11 por zona. Incomum: 2 a cada 8 h, até 3. Exótico: 1 a cada 8 h, até 2. Com VIP cabem 16, 4 e 3.',
    'Com a zona lotada, os que chegariam se perdem. Vale passar no safári pelo menos a cada 5 h.',
    'Um comum que você nunca capturou chega antes dos outros.',
    'Todo dia, em cada zona, um selvagem pode se disfarçar de cenário. Toque nele para descobrir.',
  ], [
    'Common: one every 30 min, up to 11 per zone. Uncommon: 2 every 8 h, up to 3. Exotic: 1 every 8 h, up to 2. VIP holds 16, 4 and 3.',
    'When a zone is full, new arrivals are lost. Check the Safari at least every 5 h.',
    'A common you never caught arrives before the others.',
    'Every day, in each zone, a wild one may disguise itself as scenery. Tap it to reveal it.',
  ]),
  T('sightings', 'catch', 'Avistamentos: os escondidos', 'Sightings: the hidden ones', [
    'Exóticos sempre chegam escondidos. O painel Avistamentos do safári diz o que fazer para eles saírem, por exemplo capturar alguns de um tipo ou de uma espécie.',
    'Uma espécie que você já tem também se esconde quando vem em classe S ou com cor rara. A de cor rara (“Ultrarraro”) pede para limpar a zona inteira.',
    'Para “tirar” um selvagem, conta tanto capturar quanto deixar fugir. Espantar não conta.',
  ], [
    'Exotics always arrive hidden. The Safari’s Sightings panel tells you what brings them out, such as catching a few of one type or species.',
    'A species you already own also hides when it comes in tier S or in a rare color. The rare-color one asks you to clear the whole zone.',
    'To “remove” a wild one, both catching it and letting it run count. Shooing does not.',
  ]),
  T('colors', 'catch', 'Cores raras (shiny)', 'Rare colors (shiny)', [
    'Especial: 1 em 1.000, +21% no atributo principal. Superespecial: 1 em 10.000, +46%. Sombra: 1 em 100.000, +46%. Holo: 1 em 1.000.000, +46%.',
    'O atributo principal é o que mais pesa no arquétipo. Como fazendeiro, o de cor rara acelera os outros: +10% na mesma tarefa (Especial) ou +5% na fazenda toda (as demais).',
    'Com o sino do ginásio as chances são 10 vezes maiores para espécies que você já tem.',
  ], [
    'Special: 1 in 1,000, +21% to its main stat. Super Special: 1 in 10,000, +46%. Shadow: 1 in 100,000, +46%. Holo: 1 in 1,000,000, +46%.',
    'The main stat is the one its archetype favors. As farmers, rare colors speed up others: +10% on the same task (Special) or +5% farm-wide (the rest).',
    'With the gym bell the odds are 10 times higher for species you already own.',
  ]),
  T('genesis', 'catch', 'Genesis e lendários', 'Genesis and legendaries', [
    'São cerca de 22.000 Genesis na Ronin: Raigo (75), Ondi (275), Kova (400), Salu (2.000), Malandrix (4.000) e Brazito (14.422).',
    'Na fazenda, Raigo dobra a velocidade de todos, Ondi produz em dobro e Kova nunca gasta energia. Salu brilha na luta: aguenta muito e a habilidade Rebrota regenera vida.',
    'Lendários também saem em eventos da comunidade. Dá para depositar os NFT no jogo, mas os saques só abrem no Capítulo 0.',
  ], [
    'There are about 22,000 Genesis on Ronin: Raigo (75), Ondi (275), Kova (400), Salu (2,000), Malandrix (4,000) and Brazito (14,422).',
    'On the farm, Raigo doubles everyone’s speed, Ondi produces double and Kova never spends energy. Salu shines in battle: very sturdy, with a skill that regenerates HP.',
    'Legendaries also come from community events. You can deposit the NFTs into the game, but withdrawals only open at Chapter 0.',
  ]),
  T('egg', 'catch', 'Ovo inicial', 'Starter egg', [
    'Choca a partir da expansão 7 e dá uma de três espécies, com a mesma chance.',
    'Platina: Catuccino, Aratabota ou Fumafox. Ouro: Bambore, Wakamol ou Orodoron. Prata: Pebbler, Kodikub ou Slowth. Bronze: Aratapata, Pipclaw ou Arok. Básico: Moogma, Pudge ou Conkar.',
    'Sua maior sequência de cuidado no pré-registro garante a classe: D sem sequência, C com 7 dias, B com 30, A com 60 e S com 90.',
  ], [
    'It hatches from expansion 7 and gives one of three species, with equal odds.',
    'Platinum: Catuccino, Aratabota or Fumafox. Gold: Bambore, Wakamol or Orodoron. Silver: Pebbler, Kodikub or Slowth. Bronze: Aratapata, Pipclaw or Arok. Basic: Moogma, Pudge or Conkar.',
    'Your longest care streak in pre-registration sets the tier: D with none, C with 7 days, B with 30, A with 60 and S with 90.',
  ]),
  T('food', 'farm', 'Comida e energia', 'Food and energy', [
    'Todo fazendeiro tem 5 de energia. Uma refeição enche a barra e uma baga dá 1.',
    'Ração vegetal (grama): Normal, Planta, Inseto, Vento e Fogo. Ração mineral (fruta de pedra): Água, Pedra, Elétrico e Gelo. Ração energética (psicultivos): Sombrio, Psíquico, Espírito e Dragão.',
    'Também dá para descansar na fonte termal, mas é você quem manda, e só cabe um por vez.',
    'Com fome ele não para: trabalha a 25% da velocidade.',
  ], [
    'Every farmer has 5 energy. A meal fills the bar and a berry gives 1.',
    'Plant Feed (grass): Normal, Grass, Bug, Wind and Fire. Mineral Feed (rockfruit): Water, Rock, Electric and Ice. Energy Feed (psycrops): Dark, Psychic, Spirit and Dragon.',
    'They can also rest in the hot spring, but you have to send them, one at a time.',
    'Hungry Yakkamon do not stop: they work at 25% speed.',
  ]),
  T('auto', 'farm', 'Fazenda automática', 'Automated farm', [
    'A ordem que funciona: 1) um Planta na Grama; 2) um Fogo só cozinhando; 3) um Normal só transportando para a panela; 4) um Psíquico nos Psicultivos; 5) um coletor de madeira, bagas e argila; 6) um Pedra na Fruta de pedra; 7) um Pedra minerando; 8) quem reabre os poços de argila.',
    'Cada cultivo ocupa um canteiro (as expansões 9, 11, 15 e 22 abrem mais; construir cada um custa 5 tábuas). Defina uma cota de cada comida no comedouro: sem cota ninguém cozinha. Deixe a panela em “qualquer alimento”.',
    'Arraste as tarefas para cima da linha na aba Tarefas: ele faz a primeira possível e passa para a seguinte.',
    'As habilidades que mais ajudam: “Semente nata” no Planta, “Entre dois mundos” no coletor (Capamori), “Geólogo” no minerador e “Amigável” em quem divide o posto. Os 8 pedem nível de treinador 10.',
  ], [
    'The order that works: 1) a Grass on Grass; 2) a Fire only cooking; 3) a Normal only hauling to the pot; 4) a Psychic on Psycrops; 5) a gatherer for wood, berries and clay; 6) a Rock on Rockfruit; 7) a Rock mining; 8) someone reopening clay pits.',
    'Each crop takes one plot (expansions 9, 11, 15 and 22 open more; building each costs 5 lumber). Set a quota for each food in the feeder: without one, nobody cooks. Leave the pot on “any food”.',
    'Drag tasks above the line in the Tasks tab: it does the first one possible, then moves on.',
    'Most useful skills: Natural Seed on the Grass type, Between Two Worlds on the gatherer (Capamori), Geologist on the miner and Friendly on anyone sharing a station. All 8 need trainer level 10.',
  ]),
  T('xp', 'farm', 'XP de treinador', 'Trainer XP', [
    'Só expansões e lutas de ginásio dão XP. Capturar, alimentar, fabricar e vencer selvagens não dão.',
    'Uma vez só: expansões 3.500, ginásios da fazenda 860 e torres do safári 3.565. Com tudo isso você chega ao nível 14 de 20.',
    'Todo dia: desafios diários (até 143) e PvP (até 250).',
  ], [
    'Only expansions and gym battles give XP. Catching, feeding, crafting and beating wild ones do not.',
    'One time only: expansions 3,500, farm gyms 860 and Safari towers 3,565. All of that takes you to level 14 of 20.',
    'Every day: daily challenges (up to 143) and PvP (up to 250).',
  ]),
  T('orders', 'farm', 'Pedidos e moedas', 'Contracts and coins', [
    'Os pedidos são a principal fonte de moedas. Cada pedido de um minério de ferro paga 470 moedas e custa 2 pedras mais 30 moedas; um de tábua paga 165.',
    'Pedidos de amuleto comum pagam cerca de 260 cada.',
    'Busque o nome do pedido ou o item aqui no guia para ver o que cada um pede e paga.',
  ], [
    'Contracts are the main source of coins. A single iron ore contract pays 470 coins and costs 2 stone plus 30 coins; a lumber one pays 165.',
    'Common charm contracts pay around 260 each.',
    'Search the contract name or the item in this guide to see what each one asks and pays.',
  ]),
  T('flower', 'economy', 'FLOWER, VIP e saques', 'FLOWER, VIP and withdrawals', [
    'Não há token novo: o jogo usa o mesmo FLOWER do Sunflower Land, na Ronin.',
    'No acesso antecipado dá para depositar, gastar e negociar no mercado, mas não dá para sacar FLOWER nem NFT. Os saques abrem no Capítulo 0. Deposite só o que puder deixar parado.',
    'O mercado cobra 10% de taxa. A equipe disse antes do lançamento que recurso bruto, como madeira, não vai ao mercado: vende-se o que sai da oficina, como tábuas, minério e tijolos.',
    'VIP: 25% de desconto nas moedas das expansões, 15% nas gemas e 1,5 vez mais selvagens por zona.',
  ], [
    'There is no new token: the game uses Sunflower Land’s FLOWER, on Ronin.',
    'In early access you can deposit, spend and trade on the market, but not withdraw FLOWER or NFTs. Withdrawals open at Chapter 0. Only deposit what you can leave there.',
    'The market takes a 10% fee. Before launch the team said raw resources, like wood, cannot be listed: you sell what the workshop makes, such as lumber, ore and bricks.',
    'VIP: 25% off expansion coins, 15% off gems and 1.5 times more wild Yakkamon per zone.',
  ]),
  T('access', 'economy', 'Acesso antecipado e Capítulo 0', 'Early access and Chapter 0', [
    'Abriu em 30/11/2026 para os 1.000 primeiros do ranking. A onda 2 (até o 5.000º) entrou entre 7 e 21/12. As ondas 3 e 4 (até o 100.000º) ainda não têm data.',
    'É um alpha: custos e regras mudam. A equipe só reinicia o progresso se for inevitável, por falha grave.',
    'Depois vem o Capítulo 0, com a primeira caçada de NFT, lendários, leilões e saques.',
  ], [
    'It opened on November 30, 2026 for the top 1,000. Wave 2 (up to rank 5,000) entered between December 7 and 21. Waves 3 and 4 (up to rank 100,000) have no date yet.',
    'It is an alpha: costs and rules change. The team only resets progress if a serious failure forces it.',
    'Then comes Chapter 0, with the first NFT hunt, legendaries, auctions and withdrawals.',
  ]),
  T('contest', 'events', 'Concurso de caça', 'Hunting contest', [
    'Toda terça e todo domingo, das 00:00 às 24:00 UTC (21h da véspera às 21h em Brasília). Capture a espécie da vez no safári: vale a mais pesada.',
    'O peso depende da classe (×0,9 a ×1,2), da vida com que nasceu (×0,9 a ×1,1) e, principalmente, da sorte (×0,75 a ×1,65). Capturar muitos ajuda mais que esperar um S.',
    'O 1º lugar leva a versão Holo da espécie. O prêmio pode ser resgatado por 7 dias.',
  ], [
    'Every Tuesday and Sunday, 00:00 to 24:00 UTC. Catch the featured species in the Safari: the heaviest one counts.',
    'Weight depends on tier (×0.9 to ×1.2), the HP it was born with (×0.9 to ×1.1) and mostly luck (×0.75 to ×1.65). Catching many helps more than waiting for an S.',
    '1st place wins the species’ Holo version. Prizes can be claimed for 7 days.',
  ]),
  T('survival', 'events', 'Sobrevivência (toda semana)', 'Survival (weekly)', [
    'Escolha até 3 lutadores contra uma fila de Arok, 3 por vez, cada um mais forte: o 1º é nível 3, o 10º nível 21, o 20º nível 41 e do 30º em diante nível 60, com bônus crescente (+50% no 35º, +100% no 40º).',
    'Lutam com a vida cheia e não perdem nada ao terminar. Com uma partida aberta você não pode subir níveis.',
    'Arok é Pedra: leve Planta, Água, Fogo ou Vento. A semana termina na segunda, 00:00 UTC.',
  ], [
    'Pick up to 3 fighters against a line of Arok, 3 at a time, each stronger: the 1st is level 3, the 10th level 21, the 20th level 41 and from the 30th on level 60 with a growing bonus (+50% at the 35th, +100% at the 40th).',
    'They fight at full HP and lose nothing afterwards. You cannot level up while a run is open.',
    'Arok is Rock: bring Grass, Water, Fire or Wind. The week ends on Monday, 00:00 UTC.',
  ]),
  T('xmas', 'events', 'Natal: Arok fantasiado', 'Christmas: costumed Arok', [
    'Até 01/01/2027 às 00:00 UTC (31/12 às 21h em Brasília). Faça as duas tarefas do dia para ganhar um selo; com 5 selos aparece um Arok fantasiado no Prado dos Trevos, um por treinador. Os dias não precisam ser seguidos.',
    '27/12: 20 capturas e 7 pedidos. 28/12: 20 capturas e 10 lutas. 29/12: 25 capturas e 5 pedidos. 30/12: 30 capturas e 10 lutas. 31/12: 20 capturas e 2 desafios de ginásio.',
    'Fantasias: Pudim 40%, Biscoito 35%, Bengala doce 17%, Papai Noel 7% e Árvore de Natal 1%, sempre em classe S. Cada tentativa custa só 5 de madeira.',
  ], [
    'Until January 1, 2027, 00:00 UTC. Do both daily tasks to earn a stamp; with 5 stamps a costumed Arok shows up in Clover Meadow, one per trainer. Days do not need to be in a row.',
    'Dec 27: 20 catches and 7 contracts. Dec 28: 20 catches and 10 battles. Dec 29: 25 catches and 5 contracts. Dec 30: 30 catches and 10 battles. Dec 31: 20 catches and 2 gym challenges.',
    'Costumes: Pudding 40%, Gingerbread 35%, Candy Cane 17%, Santa 7% and Christmas Tree 1%, always tier S. Each try costs only 5 wood.',
  ], { until: Date.UTC(2027, 0, 1) }),
  T('community', 'events', 'Reide, único do mundo e alimentação coletiva', 'Raid, one in the world and group feeding', [
    'Reide lendária: todos atacam o mesmo lendário. Os 3 que mais causam dano ganham 2.000, 1.000 e 500 gemas, e um participante sorteado o captura.',
    'Único no mundo: cada arremesso custa 40 frutas de fogo, uma janela a cada 6 h. A chance começa em 1 em 5.000 e sobe a cada erro, até 3,1%. O primeiro que acerta fica com ele.',
    'Alimentação coletiva: 75 bagas por petisco, até 10 por dia. Com 8.000 petiscos ele acorda e um dos que alimentaram o captura.',
    'Os três já aconteceram em dezembro e voltam quando a equipe anuncia.',
  ], [
    'Legendary raid: everyone attacks the same legendary. The top 3 in damage win 2,000, 1,000 and 500 gems, and a random participant catches it.',
    'One in the world: each throw costs 40 firefruit, one window every 6 h. Odds start at 1 in 5,000 and rise with each miss, up to 3.1%. The first to land it keeps it.',
    'Group feeding: 75 berries per snack, up to 10 a day. At 8,000 snacks it wakes up and one of the feeders catches it.',
    'All three already ran in December and return when the team announces them.',
  ]),
];
export const GROUP = { start: L('Começar', 'Start'), battle: L('Lutas', 'Battles'), catch: L('Captura', 'Catching'), farm: L('Fazenda', 'Farm'), economy: L('Economia', 'Economy'), events: L('Eventos', 'Events') };

// Tarefas do evento de Natal que ainda faltavam em 27/12: [dia (UTC), capturas, segunda tarefa].
const XMAS = [
  [27, 20, L('7 pedidos', '7 contracts')], [28, 20, L('10 lutas', '10 battles')], [29, 25, L('5 pedidos', '5 contracts')],
  [30, 30, L('10 lutas', '10 battles')], [31, 20, L('2 desafios de ginásio', '2 gym challenges')],
];
/** Tarefas de Natal de hoje, ou null fora do evento. */
export function xmasToday(now = Date.now()) {
  const x = XMAS.find(([d]) => Math.floor(now / DAY) * DAY === Date.UTC(2026, 11, d));
  return x ? { catches: x[1], other: x[2], end: Date.UTC(2026, 11, x[0] + 1) } : null;
}
/** Fim da semana de Sobrevivência: segunda, 00:00 UTC. */
export const survivalEnd = (now = Date.now()) => (Math.floor((now / DAY - 4) / 7) + 1) * 7 * DAY + 4 * DAY;

// Concurso de caça: terças e domingos (UTC), rodando estas sete espécies a partir de 27/12/2026.
const CONTEST = ['aratapata', 'waddla', 'arok', 'spudling', 'abab', 'blazhos', 'slolie'];
/** Concurso de hoje ou o próximo: { start, end, id }. */
export function nextContest(now = Date.now()) {
  const first = Date.UTC(2026, 11, 27); // domingo
  let day = Math.max(first, Math.floor(now / DAY) * DAY);
  while (![0, 2].includes(new Date(day).getUTCDay())) day += DAY;
  const days = Math.round((day - first) / DAY), weeks = Math.floor(days / 7);
  const i = weeks * 2 + (days % 7 === 2 ? 1 : 0);
  return { start: day, end: day + DAY, id: CONTEST[i % CONTEST.length] };
}
