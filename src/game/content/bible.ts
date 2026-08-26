/* ============================================================
   NOVA AURORA — CAMADA DE CONTEÚDO (bible.ts)
   Dados puros, sem dependência de motor. Esta camada é a fonte
   compartilhada entre a implementação Web (Three.js) e a futura
   implementação Roblox (Luau): mesmas missões, economia, nomes,
   posições e nomenclatura. NÃO importar three.js aqui.
   ============================================================ */

export interface Vec2 { x: number; z: number }
export type Weather = "clear" | "clouds" | "rain";
export type Quality = "low" | "med" | "high";

/* ---------- ESCALA & MAPA (unidade: metro; 1 bloco = 44m) ---------- */
export const LAYOUT = {
  N: 6,            // blocos por eixo
  BLOCK: 44,       // lado do quarteirão edificável
  ROAD: 14,        // largura da via (pista + calhas)
  CELL: 58,        // BLOCK + ROAD
  SIZE: 362,       // extensão da malha urbana
  HALF: 181,
  SAND_W: 22,      // faixa de areia
  WATER_X: 203,    // início do mar
} as const;

export const ROAD_LINES: number[] = Array.from(
  { length: LAYOUT.N + 1 },
  (_, i) => -LAYOUT.HALF + LAYOUT.ROAD / 2 + i * LAYOUT.CELL
); // -174,-116,-58,0,58,116,174

export const BLOCK_CENTERS: number[] = Array.from(
  { length: LAYOUT.N },
  (_, i) => ROAD_LINES[i] + LAYOUT.ROAD / 2 + LAYOUT.BLOCK / 2
); // -145,-87,-29,29,87,145

/* ---------- PONTOS DE INTERESSE (City_VilaAurora) ---------- */
export const POI = {
  spawn:        { x: -8,  z: 4 },
  sedan:        { x: -18, z: 9,  heading: Math.PI / 2 },
  pastel:       { x: -95, z: -88 },            // Building_Shop_Pastel_01
  pastelDoor:   { x: -102.8, z: -88 },
  marlene:      { x: -103.5, z: -82 },
  posto:        { x: 87,  z: -87 },            // Building_Gas_01 (Oficina Braga)
  osvaldo:      { x: 97,  z: -79 },
  motoSpot:     { x: 79,  z: -79, heading: Math.PI / 2 },
  quiosque:     { x: -80, z: -36 },            // Prop_Kiosk_01 (VaiVem)
  bia:          { x: -77.5, z: -32.5 },
  delegacia:    { x: 87,  z: 87 },             // Building_Police_01
  ferreira:     { x: 79,  z: 66 },
  copCar:       { x: 76,  z: 68, heading: Math.PI / 2 },
  hospital:     { x: -145, z: 87 },            // Building_Hospital_01
  respawn:      { x: -145, z: 60 },
  relogio:      { x: -29, z: -29 },            // Landmark_ClockTower
  praca:        { x: 29,  z: 29 },             // Park_Figueiras
  armazem:      { x: 138, z: -29 },            // Building_Warehouse_02
  sack:         { x: 157, z: -18 },            // fardo de farinha (M2)
  pier:         { x: 222, z: -10 },            // Pier_CaisDoSol
  crates:       { x: 239, z: -10 },            // caixas do Gordo (M5)
  hideout:      { x: 157, z: 40 },             // beco do Gordo
  kombiSpot:    { x: 157, z: 33, heading: Math.PI },
} as const;

export const CHECKPOINTS_M4: Vec2[] = [
  { x: -116, z: -116 }, { x: 116, z: -116 }, { x: 116, z: 116 }, { x: -116, z: 116 },
];

/* ---------- PERSONAGENS (originais; nenhuma pessoa real) ---------- */
export interface Palette { skin: string; shirt: string; pants: string; hair: string }
export interface NpcDef { id: string; name: string; role: string; pos: Vec2; palette: Palette; }

export const NPCS: NpcDef[] = [
  { id: "npc_marlene",  name: "Dona Marlene",   role: "Comerciante — Pastel da Marlene", pos: { x: POI.marlene.x, z: POI.marlene.z }, palette: { skin: "#8a5a3b", shirt: "#e0563f", pants: "#3d3a45", hair: "#5a5148" } },
  { id: "npc_osvaldo",  name: "Seu Osvaldo",    role: "Mecânico — Oficina Braga & Gás",  pos: { x: POI.osvaldo.x, z: POI.osvaldo.z },  palette: { skin: "#a9713f", shirt: "#3f6f8e", pants: "#2c2f33", hair: "#7d7d7d" } },
  { id: "npc_bia",      name: "Bia Rocha",      role: "Entregadora — Quiosque VaiVem",   pos: { x: POI.bia.x, z: POI.bia.z },          palette: { skin: "#6f4630", shirt: "#e8b23c", pants: "#274043", hair: "#1f1b18" } },
  { id: "npc_ferreira", name: "Cabo Ferreira",  role: "Policial — 3ª Cia Vila Aurora",   pos: { x: POI.ferreira.x, z: POI.ferreira.z },palette: { skin: "#7c4f33", shirt: "#2c4a63", pants: "#23303c", hair: "#17130f" } },
];

export const PED_NAMES = ["Seu Zé", "Dona Lúcia", "Tião", "Vó Cida", "Marcão", "Dra. Iara", "Cleitin", "Dona Firmina", "Nando", "Prof. Salomão", "Kátia", "Israel", "Dona Neuza", "Bigode", "Tainá", "Miro"];
export const AMBIENT_LINES = [
  "Cuidado com o Gordo, menino.",
  "Esse relógio nunca acertou a hora, sabia?",
  "Pastel da Marlene é patrimônio da vila!",
  "Vai chover... o mar tá branco.",
  "Sumiu uma Kombi daqui, viu isso?",
  "A Cabo Ferreira não dá mole pra ninguém.",
  "O porto anda estranho de noite.",
  "Bia entrega até no meio do temporal.",
];

/* ---------- DIÁLOGOS ---------- */
export interface DialogLine { speaker: string; text: string }
export interface DialogChoice { label: string; action: "startMission" | "openShop" | "startJob" | "close" }
export interface DialogDef { title: string; lines: DialogLine[]; choices: DialogChoice[] }

export const DIALOGS: Record<string, DialogDef> = {
  dlg_marlene_m1: {
    title: "Pastel da Marlene",
    lines: [
      { speaker: "Dona Marlene", text: "Cauã! Chegou, meu sobrinho! Essa cidade engole gente distraída, então presta atenção." },
      { speaker: "Dona Marlene", text: "Vai até o Quiosque VaiVem, fala com a Bia e depois pega o Aurora SX que deixei estacionado ali na via. Quero ver se você sabe se virar." },
    ],
    choices: [{ label: "Pode deixar, tia.", action: "startMission" }],
  },
  dlg_bia_m1: {
    title: "Quiosque VaiVem",
    lines: [
      { speaker: "Bia Rocha", text: "Então você é o sobrinho da Marlene? Prazer, Bia. Se um dia quiser ganhar um troco honesto, cola aqui que tem entrega." },
      { speaker: "Bia Rocha", text: "Agora volta pra sua tia — e dirige devagar, a Cabo Ferreira multa até pensamento." },
    ],
    choices: [{ label: "Até mais, Bia.", action: "close" }],
  },
  dlg_marlene_m2: {
    title: "Pastel da Marlene",
    lines: [
      { speaker: "Dona Marlene", text: "Preciso de um favor de gente grande: um fardo de farinha me espera num armazém lá no Cais do Sol." },
      { speaker: "Dona Marlene", text: "Leva o carro. E se alguém do Gordo aparecer por lá... não discute com vagabundo, só pega e vem." },
    ],
    choices: [{ label: "Tô indo, tia.", action: "startMission" }],
  },
  dlg_sack: {
    title: "Cais do Sol",
    lines: [
      { speaker: "???", text: "Ei! Esse fardo tem dono, playboy!" },
      { speaker: "Cauã", text: "(Dois capangas do Gordo cercando a área... melhor pegar a farinha e sair daqui AGORA.)" },
    ],
    choices: [{ label: "Pegar o fardo e acelerar", action: "close" }],
  },
  dlg_osvaldo_m3: {
    title: "Oficina Braga & Gás",
    lines: [
      { speaker: "Seu Osvaldo", text: "Cauã, preciso de discrição. Roubaram a Kombi Brasília da oficina — levaram pro beco atrás do armazém do porto." },
      { speaker: "Seu Osvaldo", text: "Os capangas do Gordo não devolvem na conversa. Toma essa Sentinela 9. Usa só se precisar... e mira bem." },
      { speaker: "Seu Osvaldo", text: "[ Botão esquerdo dispara · R recarrega · Q alterna arma/punhos ]" },
    ],
    choices: [{ label: "Vou buscar a Kombi.", action: "startMission" }],
  },
  dlg_osvaldo_m4: {
    title: "Oficina Braga & Gás",
    lines: [
      { speaker: "Seu Osvaldo", text: "Você dirige bem. Bem demais pra ficar andando em círculos. Me prova: quatro pontos da vila, um depois do outro, antes do café esfriar." },
    ],
    choices: [{ label: "Valendo!", action: "startMission" }],
  },
  dlg_ferreira_m5: {
    title: "3ª Cia — Vila Aurora",
    lines: [
      { speaker: "Cabo Ferreira", text: "Cauã Duarte. Chega mais. Sei que você recuperou a Kombi do Osvaldo... e sei o que tinha dentro dela." },
      { speaker: "Cabo Ferreira", text: "Fogos de artifício ilegais, contrabando do Gordo pelo porto. Hoje a carga chega na ponta do pier, meia-noite em ponto." },
      { speaker: "Cabo Ferreira", text: "Eu não posso aparecer lá sem prova. Você pode. Vai lá, fotografa as caixas — e se der ruim, CORRE." },
    ],
    choices: [{ label: "Eu vou.", action: "startMission" }],
  },
  dlg_crates: {
    title: "Ponta do Pier",
    lines: [
      { speaker: "Cauã", text: "(Caixas e mais caixas... 'Fogos Estrela do Norte'. Isso aqui encheria o céu da vila inteira.)" },
      { speaker: "Capanga", text: "OLHA SÓ QUEM VEIO BISBILHOTAR! Chama a ronda! Diz que foi ELE que roubou a carga!" },
      { speaker: "Cauã", text: "(Armadilha. A polícia vem aí — e vem pra cima de MIM. Chega no Pastel da Marlene sem ser pego!)" },
    ],
    choices: [{ label: "Correr!", action: "close" }],
  },
  dlg_finale: {
    title: "Pastel da Marlene",
    lines: [
      { speaker: "Cabo Ferreira", text: "Você conseguiu as fotos. Mandato saiu faz dez minutos — o Gordo vai conhecer a Santa Clara por dentro." },
      { speaker: "Dona Marlene", text: "E meu sobrinho virou herói da vila. Senta aí que o pastel hoje é por conta da casa." },
      { speaker: "Cauã", text: "(Vila Aurora é pequena demais pro tamanho dessa história... tem muito mais cidade esperando lá fora.)" },
    ],
    choices: [{ label: "FIM DO CAPÍTULO 1", action: "close" }],
  },
  dlg_bia_idle: {
    title: "Quiosque VaiVem",
    lines: [{ speaker: "Bia Rocha", text: "E aí, Cauã! Tá precisando de frete? Ou quer dar uma olhada na banquinha?" }],
    choices: [
      { label: "Aceitar entrega (trabalho)", action: "startJob" },
      { label: "Ver a banquinha", action: "openShop" },
      { label: "Sair", action: "close" },
    ],
  },
  dlg_marlene_idle: {
    title: "Pastel da Marlene",
    lines: [{ speaker: "Dona Marlene", text: "Comeu hoje, menino? Olha o cardápio, sai baratinho pra você." }],
    choices: [
      { label: "Ver o cardápio", action: "openShop" },
      { label: "Sair", action: "close" },
    ],
  },
  dlg_osvaldo_idle: {
    title: "Oficina Braga & Gás",
    lines: [{ speaker: "Seu Osvaldo", text: "Chegou a Turuna 160, zero bala. Interessado?" }],
    choices: [
      { label: "Ver a vitrine", action: "openShop" },
      { label: "Sair", action: "close" },
    ],
  },
  dlg_ferreira_idle: {
    title: "3ª Cia — Vila Aurora",
    lines: [{ speaker: "Cabo Ferreira", text: "Sem ocorrência hoje, Duarte. Aproveita enquanto dura." }],
    choices: [{ label: "Sair", action: "close" }],
  },
};

/* ---------- LOJAS & ECONOMIA (R$) ---------- */
export type ShopKind = "food" | "ammo" | "vehicle" | "flavor";
export interface ShopItem { id: string; name: string; desc: string; price: number; kind: ShopKind; heal?: number; ammo?: number; vehicleId?: string }
export interface ShopDef { id: string; items: ShopItem[] }

export const SHOPS: Record<string, ShopDef> = {
  shop_marlene: {
    id: "shop_marlene",
    items: [
      { id: "i_pastel", name: "Pastel de feira", desc: "+30 de vida. Patrimônio da vila.", price: 8, kind: "food", heal: 30 },
      { id: "i_cafe", name: "Café coado", desc: "+12 de vida. Passado na hora.", price: 5, kind: "food", heal: 12 },
      { id: "i_refri", name: "Refri gelado", desc: "+18 de vida. Estalando de frio.", price: 6, kind: "food", heal: 18 },
    ],
  },
  shop_bia: {
    id: "shop_bia",
    items: [
      { id: "i_ammo", name: "Munição 9mm (x12)", desc: "Caixinha com 12 projéteis.", price: 15, kind: "ammo", ammo: 12 },
      { id: "i_lanche", name: "Lanche da Bia", desc: "+20 de vida. Receita secreta.", price: 10, kind: "food", heal: 20 },
    ],
  },
  shop_osvaldo: {
    id: "shop_osvaldo",
    items: [
      { id: "i_moto", name: "Moto Turuna 160", desc: "A mais rápida da vila. Fica na garagem do posto.", price: 1200, kind: "vehicle", vehicleId: "v_moto" },
      { id: "i_graxa", name: "Graxa da Sorte", desc: "Cheiro de oficina. Dizem que dá sorte.", price: 25, kind: "flavor" },
    ],
  },
};

/* ---------- ARMAS (fictícias) ---------- */
export interface WeaponDef { id: string; name: string; damage: number; magSize: number; fireInterval: number; reloadTime: number; range: number }
export const WEAPONS: Record<string, WeaponDef> = {
  w_fists: { id: "w_fists", name: "Punhos", damage: 1, magSize: 0, fireInterval: 0.45, reloadTime: 0, range: 2.3 },
  w_sentinela: { id: "w_sentinela", name: "Sentinela 9", damage: 1, magSize: 12, fireInterval: 0.28, reloadTime: 1.25, range: 90 },
};

/* ---------- VEÍCULOS (nomenclatura Vehicle_*) ---------- */
export type VehicleKind = "sedan" | "moto" | "kombi" | "hatch" | "van" | "police";
export interface VehicleDef { id: string; name: string; kind: VehicleKind; maxSpeed: number; accel: number; price?: number; color: string }
export const VEHICLES: Record<string, VehicleDef> = {
  v_sedan:  { id: "v_sedan", name: "Aurora SX", kind: "sedan", maxSpeed: 26, accel: 12, color: "#c8502e" },
  v_moto:   { id: "v_moto", name: "Turuna 160", kind: "moto", maxSpeed: 33, accel: 17, price: 1200, color: "#2e8f7a" },
  v_kombi:  { id: "v_kombi", name: "Kombi Brasília", kind: "kombi", maxSpeed: 21, accel: 8.5, color: "#d8a03c" },
  v_hatch:  { id: "v_hatch", name: "Popinha", kind: "hatch", maxSpeed: 19, accel: 8, color: "#4a7f9c" },
  v_van:    { id: "v_van", name: "Van do Corre", kind: "van", maxSpeed: 20, accel: 7.5, color: "#9aa88f" },
  v_police: { id: "v_police", name: "Viatura 12", kind: "police", maxSpeed: 25, accel: 14, color: "#e8ecef" },
};

/* ---------- MISSÕES (Mission_Main_00X) ---------- */
export type ObjectiveDef =
  | { kind: "goto"; at: Vec2; radius: number; label: string; mustRun?: boolean }
  | { kind: "talk"; npcId: string; label: string }
  | { kind: "enterVehicle"; label: string }
  | { kind: "driveTo"; at: Vec2; radius: number; label: string }
  | { kind: "pickup"; at: Vec2; radius: number; label: string; interactText: string }
  | { kind: "defeatGang"; count: number; at: Vec2; radius: number; label: string }
  | { kind: "checkpoints"; points: Vec2[]; radius: number; timeLimit: number; label: string }
  | { kind: "escape"; at: Vec2; radius: number; wanted: number; label: string };

export interface MissionDef {
  id: string; title: string; giver: string; radius: number;
  objectives: ObjectiveDef[]; reward: number; reputation: number;
  setTime?: number; setWeather?: Weather;
  endLines?: string; // chave em DIALOGS
}

export const MISSIONS: MissionDef[] = [
  {
    id: "Mission_Main_001", title: "Bem-vindo à Vila Aurora", giver: "npc_marlene", radius: 7,
    objectives: [
      { kind: "goto", at: { x: POI.bia.x, z: POI.bia.z }, radius: 3, label: "Vá até o Quiosque VaiVem" },
      { kind: "talk", npcId: "npc_bia", label: "Converse com Bia" },
      { kind: "enterVehicle", label: "Entre no Aurora SX" },
      { kind: "driveTo", at: { x: -100, z: -76 }, radius: 6, label: "Estacione perto do Pastel da Marlene" },
    ],
    reward: 60, reputation: 5, endLines: undefined,
  },
  {
    id: "Mission_Main_002", title: "Farinha do Cais", giver: "npc_marlene", radius: 7,
    objectives: [
      { kind: "enterVehicle", label: "Entre em um veículo" },
      { kind: "driveTo", at: POI.sack, radius: 5, label: "Vá ao armazém no Cais do Sol" },
      { kind: "pickup", at: POI.sack, radius: 3.5, label: "Pegue o fardo de farinha", interactText: "Pegar fardo" },
      { kind: "driveTo", at: { x: -100, z: -76 }, radius: 6, label: "Leve a farinha de volta ao Pastel" },
    ],
    reward: 140, reputation: 10,
  },
  {
    id: "Mission_Main_003", title: "A Kombi Sumida", giver: "npc_osvaldo", radius: 7,
    objectives: [
      { kind: "goto", at: POI.hideout, radius: 16, label: "Vá ao beco atrás do armazém" },
      { kind: "defeatGang", count: 3, at: POI.hideout, radius: 30, label: "Afaste os capangas do Gordo (3)" },
      { kind: "enterVehicle", label: "Entre na Kombi Brasília" },
      { kind: "driveTo", at: { x: 92, z: -79 }, radius: 7, label: "Leve a Kombi de volta à oficina" },
    ],
    reward: 300, reputation: 15,
  },
  {
    id: "Mission_Main_004", title: "Corrida do Gás", giver: "npc_osvaldo", radius: 7,
    objectives: [
      { kind: "enterVehicle", label: "Entre em um veículo" },
      { kind: "checkpoints", points: CHECKPOINTS_M4, radius: 8, timeLimit: 100, label: "Passe pelos 4 pontos da vila" },
    ],
    reward: 400, reputation: 20,
  },
  {
    id: "Mission_Main_005", title: "Fogos no Porto", giver: "npc_ferreira", radius: 7,
    objectives: [
      { kind: "driveTo", at: POI.pier, radius: 6, label: "Vá à ponta do pier (22h, chuva)" },
      { kind: "pickup", at: POI.crates, radius: 4, label: "Fotografe as caixas", interactText: "Fotografar caixas" },
      { kind: "escape", at: POI.marlene, radius: 8, wanted: 2, label: "Fuja da ronda até o Pastel da Marlene!" },
    ],
    reward: 1000, reputation: 30, setTime: 22 * 60, setWeather: "rain", endLines: "dlg_finale",
  },
];

/* ---------- TRABALHO ---------- */
export interface JobDef { id: string; name: string; giver: string; rewardMin: number; rewardMax: number; timeLimit: number }
export const JOB: JobDef = { id: "Job_Entrega_01", name: "Entrega VaiVem", giver: "npc_bia", rewardMin: 45, rewardMax: 90, timeLimit: 150 };

export const JOB_DROPS: { pos: Vec2; label: string }[] = [
  { pos: { x: -145, z: 60 }, label: "Hospital Santa Clara" },
  { pos: { x: 79, z: 62 }, label: "Delegacia" },
  { pos: { x: -29, z: -40 }, label: "Largo do Relógio" },
  { pos: { x: 145, z: 20 }, label: "Armazéns do Cais" },
  { pos: { x: 29, z: 40 }, label: "Praça das Figueiras" },
  { pos: { x: -87, z: -70 }, label: "Rua do Pastel" },
];

/* ---------- DISTRITOS (apenas Vila Aurora implementada no slice) ---------- */
export interface DistrictDef { id: string; name: string; status: "live" | "planned"; blurb: string }
export const DISTRICTS: DistrictDef[] = [
  { id: "vila_aurora", name: "Vila Aurora", status: "live", blurb: "Centro histórico — onde tudo começa." },
  { id: "cais_do_sol", name: "Cais do Sol", status: "live", blurb: "Faixa portuária e pier." },
  { id: "centro_financeiro", name: "Alta Maré", status: "planned", blurb: "Torres do centro financeiro." },
  { id: "historico", name: "Pelourinho Velho", status: "planned", blurb: "Casario colonial e ladeiras." },
  { id: "residencial", name: "Jardim Acácia", status: "planned", blurb: "Bairros residenciais arborizados." },
  { id: "popular", name: "Morro da Antena", status: "planned", blurb: "Comunidade no alto, vista do mar." },
  { id: "industrial", name: "Distrito das Fôrmas", status: "planned", blurb: "Zona industrial e galpões." },
  { id: "comercial", name: "Feira Grande", status: "planned", blurb: "Comércio popular a céu aberto." },
  { id: "turistico", name: "Orla do Sol", status: "planned", blurb: "Calçadão, quiosques e mar." },
  { id: "alto_padrao", name: "Península Bela", status: "planned", blurb: "Mansões e marina privada." },
  { id: "periferia", name: "Baixada Norte", status: "planned", blurb: "Expansão urbana e oficinas." },
  { id: "rodovias", name: "Anel Litorâneo", status: "planned", blurb: "Rodovias e postos de estrada." },
  { id: "rural", name: "Sítios do Vale", status: "planned", blurb: "Área rural e estradas de terra." },
  { id: "natural", name: "Serra da Gaivota", status: "planned", blurb: "Mata, trilhas e cachoeiras." },
];

/* ---------- PROTAGONISTA ---------- */
export const PROTAGONIST = {
  name: "Cauã Duarte", age: 24, origin: "Vale das Pedras (interior)",
  bio: "Chegou a Nova Aurora para morar com a tia Marlene depois que a oficina do pai fechou. Quer trabalho honesto — a cidade tem outros planos.",
  palette: { skin: "#8a5a3b", shirt: "#2e6e5e", pants: "#2b3440", hair: "#141210" } as Palette,
  startMoney: 150,
};

export const GAME_META = {
  name: "Nova Aurora", version: "v0.4.0 — Vertical Slice",
  tagline: "Toda cidade grande começa com uma vila pequena.",
};
