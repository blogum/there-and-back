import type { TripRoute } from '../routes/types';

/**
 * Travel-poster landscapes, one per place. Each is a sky and a few layers of flat shapes that
 * repeat sideways, so they can scroll past at different speeds behind the rider.
 */

/** Height of the drawing. Layers are 800 wide unless they carry a landmark. */
export const SCENE_H = 300;
const W = 800;

type Shape = 'ridge' | 'snow' | 'hill' | 'mesa' | 'dune' | 'water' | 'crater';
type Prop = 'pine' | 'tree' | 'cypress' | 'cactus' | 'house' | 'lit' | 'grass' | 'rock' | 'kelp';

interface LayerSpec {
  shape: Shape;
  /** Height of the skyline, measured down from the top, and how far it varies. */
  y: number;
  amp: number;
  color: string;
  prop?: Prop;
  propColor?: string;
  count?: number;
}

interface SceneSpec {
  sky: [top: string, middle: string, low: string];
  orb?: { x: number; y: number; r: number; color: string; kind?: 'moon' | 'earth' };
  stars?: boolean;
  landmark?: { draw: (c: string) => string; color: string };
  layers: LayerSpec[];
  /** Colour of the verge beside the road. */
  ground: string;
  /** Dark pair behind route cards. White text sits on these. */
  card: [string, string];
}

// ---------------------------------------------------------------- landmarks (centred on x = 0, base at y = 230)

const poly = (points: string, fill: string, extra = '') => `<path d="M${points}Z" fill="${fill}" ${extra}/>`;
const shade = (points: string, o = 0.2) => poly(points, '#000', `fill-opacity="${o}"`);
const light = (points: string, o = 0.85) => poly(points, '#fff', `fill-opacity="${o}"`);

const LANDMARKS = {
  doom: (c: string) =>
    [[-6, 72, 26], [16, 50, 34], [52, 32, 42], [104, 22, 36]]
      .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r! * 0.55}" fill="#2a1226" fill-opacity=".7"/>`)
      .join('') +
    poly('-210 240L-120 178-78 138-30 88-16 96 4 90 28 94 72 146 122 186 214 240', c) +
    shade('28 94L72 146 122 186 214 240H40L62 190 20 150', 0.3) +
    poly('-30 88L-16 96 4 90 28 94 16 104-14 106', '#ffb03a') +
    '<path d="M-4 100L-14 132 2 158-12 190M12 102L26 134 20 160" fill="none" stroke="#ff7a2e" stroke-width="5" stroke-linejoin="round"/>',
  dragonmount: (c: string) =>
    '<ellipse cx="-22" cy="44" rx="30" ry="12" fill="#fff" fill-opacity=".45"/><ellipse cx="14" cy="28" rx="38" ry="13" fill="#fff" fill-opacity=".35"/>' +
    poly('-190 240L-104 150-52 58-30 74-14 66 14 108 44 118 96 176 176 240', c) +
    light('-104 150L-52 58-30 74-14 66 14 108-8 104-28 128-46 108-70 140') +
    shade('-14 66L14 108 44 118 96 176 176 240H30L46 178 0 128') +
    poly('250 240V104L256 96 262 104V240', '#fff8ea') + shade('257 96L262 104V240H257', 0.18) +
    poly('216 240V200H234V188H278V200H298V240', '#fff8ea'),
  peak: (c: string) =>
    poly('-230 240L-128 168-70 96-22 48 0 36 26 56 76 112 138 176 236 240', c) +
    light('-70 96L-22 48 0 36 26 56 76 112 48 108 30 132 6 104-18 134-40 106') +
    shade('0 36L26 56 76 112 138 176 236 240H60L84 180 26 126', 0.18),
  fuji: (c: string) =>
    poly('-220 240Q-90 200-34 72L-18 78 0 70 16 78 34 72Q90 200 220 240', c) +
    light('-34 72L-18 78 0 70 16 78 34 72Q46 104 60 128L42 118 26 134 6 116-12 136-30 118-60 130Q-46 104-34 72') +
    shade('0 70L16 78 34 72Q90 200 220 240H50Q30 150 0 70', 0.12),
  castle: (c: string) =>
    poly('-92 240V150H-84V142H-74V150H-66V142H-56V150H-48V166H-30V96H-24V88H-14V96H-6V88H6V96H14V88H24V96H30V166H52V132L66 104 80 132V240', c) +
    shade('6 96H14V88H24V96H30V166H52V132L66 104 80 132V240H6', 0.18) +
    '<path d="M0 88V62l22 8-22 8" fill="#d8433a" stroke="#d8433a" stroke-width="2"/><path d="M-14 120v14m0 14v12M66 144v14M-70 170v14" stroke="#ffd98a" stroke-width="6"/>',
  church: (c: string) =>
    poly('-70 240V178L-34 150 0 176V122L4 116 20 60 36 116 40 122V240', c) +
    shade('20 60L36 116 40 122V240H20', 0.2) +
    '<path d="M20 60V44m-7 6h14" stroke="#fff" stroke-width="3"/><path d="M20 132v18M-50 192v18m22-18v18" stroke="#ffd36e" stroke-width="8"/>',
  temple: (c: string) =>
    poly('-190 240L-140 184-104 172H112L150 190 200 240', c) +
    poly('-84 128L0 98 84 128V136H-84', '#fff4dc') + poly('-90 162H90V172H-90', '#fff4dc') +
    `<path d="M${[-72, -48, -24, 0, 24, 48, 72].map((x) => `${x} 136V162`).join('M')}" stroke="#fff4dc" stroke-width="11"/>` +
    shade('0 98L84 128V136H0', 0.12),
  eiffel: (c: string) =>
    `<path d="M-46 240Q-14 176-3 60h6Q14 176 46 240H27Q24 200 0 200T-27 240ZM-17 176L-9 134H9L17 176ZM-6 122L-2 84H2L6 122Z" fill-rule="evenodd" fill="${c}"/><path d="M-28 188h56M-16 146h32M0 62V44" stroke="${c}" stroke-width="7"/>`,
  lighthouse: (c: string) =>
    poly('-150 240L-110 196-60 178H70L120 206 160 240', c) +
    poly('-16 180L-10 96H10L16 180', '#fff6e4') + poly('-14 152L-12 128H12L14 152', '#d8433a') +
    shade('2 96H10L16 180H2', 0.15) + poly('-12 96V90H-8V76L0 66 8 76V90H12V96', '#7a2430') +
    '<path d="M-6 79h12v8H-6Z" fill="#ffe28a"/><path d="M-8 80L-190 54V104Z" fill="#fff3c4" fill-opacity=".35"/>',
  domes: (c: string) =>
    poly('-110 240V176H-92V120L-86 104-80 120V176H-54Q-60 140-20 112L-16 98-12 112Q28 140 22 176H50V150Q50 134 68 124L70 114 72 124Q90 134 90 150V240', c) +
    shade('-16 98L-12 112Q28 140 22 176H50V150Q50 134 68 124L70 114 72 124Q90 134 90 150V240H-16', 0.16),
  balloon: () =>
    '<path d="M0 40C44 40 62 72 54 100 46 126 22 138 12 154H-12C-22 138-46 126-54 100-62 72-44 40 0 40Z" fill="#e8503a"/>' +
    '<path d="M0 40C20 52 24 90 10 154H-10C-24 90-20 52 0 40Z" fill="#ffd166"/>' +
    '<path d="M0 40C44 40 62 72 54 100 46 126 22 138 12 154H4C30 110 34 66 0 40Z" fill="#000" fill-opacity=".12"/>' +
    '<path d="M-9 154L-7 168M9 154L7 168" stroke="#4a2a1c" stroke-width="2"/><rect x="-9" y="167" width="18" height="13" rx="3" fill="#6d4325"/>',
  submarine: (c: string) =>
    `<path d="M-130 124Q-96 92-10 92H60Q118 96 142 124 118 150 60 154H-10Q-96 154-130 124Z" fill="${c}"/><path d="M-20 94L-8 68H34L42 94ZM-118 118l-34-22v56l34-22Z" fill="${c}"/>` +
    shade('-130 124H142Q118 150 60 154H-10Q-96 154-130 124', 0.18) +
    '<g fill="#ffe28a"><circle cx="96" cy="120" r="11"/><circle cx="40" cy="120" r="7"/><circle cx="14" cy="120" r="7"/><circle cx="-12" cy="120" r="7"/></g>' +
    '<path d="M112 116L330 84V170Z" fill="#fff3c4" fill-opacity=".16"/>',
};

// ---------------------------------------------------------------- the scenes

const SCENES = {
  country: {
    sky: ['#2f8fa8', '#8fcab8', '#ffe2a0'],
    orb: { x: 74, y: 40, r: 11, color: '#fff3cf' },
    layers: [
      { shape: 'hill', y: 168, amp: 18, color: '#7fb99a' },
      { shape: 'hill', y: 196, amp: 14, color: '#43916d', prop: 'tree', propColor: '#2f7759', count: 7 },
      { shape: 'hill', y: 226, amp: 9, color: '#226a50', prop: 'tree', propColor: '#17513e', count: 5 },
    ],
    ground: '#164a39',
    card: ['#1f6b52', '#103f34'],
  },
  mordor: {
    sky: ['#3a1738', '#a8324a', '#ff9348'],
    landmark: { draw: LANDMARKS.doom, color: '#5b2139' },
    layers: [
      { shape: 'ridge', y: 186, amp: 34, color: '#7a2a40' },
      { shape: 'ridge', y: 212, amp: 26, color: '#4d1c34' },
      { shape: 'hill', y: 232, amp: 7, color: '#331430', prop: 'rock', propColor: '#24101f', count: 9 },
    ],
    ground: '#260f22',
    card: ['#7a2438', '#32122b'],
  },
  erebor: {
    sky: ['#355c8c', '#c98f8a', '#ffd38a'],
    orb: { x: 20, y: 46, r: 12, color: '#fff0c4' },
    landmark: { draw: LANDMARKS.peak, color: '#6d6f93' },
    layers: [
      { shape: 'hill', y: 194, amp: 12, color: '#b0744e' },
      { shape: 'hill', y: 212, amp: 11, color: '#8a4f3a', prop: 'pine', propColor: '#6b3a30', count: 12 },
      { shape: 'hill', y: 230, amp: 7, color: '#5a3230', prop: 'pine', propColor: '#43252a', count: 7 },
    ],
    ground: '#3b2127',
    card: ['#7d4a38', '#3a2130'],
  },
  tworivers: {
    sky: ['#4a7fb0', '#a9d0c4', '#fff0b8'],
    orb: { x: 80, y: 34, r: 10, color: '#fffbe2' },
    landmark: { draw: LANDMARKS.castle, color: '#f1e6d2' },
    layers: [
      { shape: 'hill', y: 192, amp: 13, color: '#8bb66e' },
      { shape: 'hill', y: 210, amp: 12, color: '#558f4f', prop: 'tree', propColor: '#3f7443', count: 9 },
      { shape: 'hill', y: 230, amp: 8, color: '#2f6440', prop: 'grass', propColor: '#8bb66e', count: 14 },
    ],
    ground: '#204a33',
    card: ['#3b6b3c', '#1a3f33'],
  },
  dragonmount: {
    sky: ['#2b3f7c', '#8f7fb8', '#ffc9a8'],
    orb: { x: 14, y: 30, r: 8, color: '#fff6e4' },
    landmark: { draw: LANDMARKS.dragonmount, color: '#6a5f97' },
    layers: [
      { shape: 'hill', y: 196, amp: 11, color: '#7d83ad' },
      { shape: 'hill', y: 212, amp: 11, color: '#4c5f8c', prop: 'tree', propColor: '#3d4c78', count: 9 },
      { shape: 'hill', y: 230, amp: 7, color: '#2f3d68', prop: 'pine', propColor: '#232d53', count: 8 },
    ],
    ground: '#212a4d',
    card: ['#46509a', '#222a55'],
  },
  kanto: {
    sky: ['#2f8be0', '#86ccf5', '#e6f9ff'],
    orb: { x: 82, y: 28, r: 10, color: '#fffce0' },
    landmark: { draw: LANDMARKS.fuji, color: '#7a9ccf' },
    layers: [
      { shape: 'hill', y: 196, amp: 9, color: '#8fd07a' },
      { shape: 'hill', y: 212, amp: 8, color: '#55b35c', prop: 'house', propColor: '#f6efe0', count: 6 },
      { shape: 'hill', y: 232, amp: 6, color: '#2f8f4c', prop: 'grass', propColor: '#8fd07a', count: 22 },
    ],
    ground: '#1f6b3c',
    card: ['#b3303a', '#5a1838'],
  },
  north: {
    sky: ['#466480', '#a3b9c4', '#eee6dc'],
    orb: { x: 22, y: 40, r: 10, color: '#fffaf0' },
    landmark: { draw: LANDMARKS.castle, color: '#6c7f8f' },
    layers: [
      { shape: 'snow', y: 186, amp: 26, color: '#8ba2b2' },
      { shape: 'hill', y: 212, amp: 10, color: '#c9d8de', prop: 'pine', propColor: '#4d6675', count: 13 },
      { shape: 'hill', y: 231, amp: 7, color: '#6f8896', prop: 'pine', propColor: '#334955', count: 8 },
    ],
    ground: '#435b69',
    card: ['#48667a', '#223544'],
  },
  deep: {
    sky: ['#1ba0b0', '#0f6a8a', '#0b3f63'],
    landmark: { draw: LANDMARKS.submarine, color: '#c98a4b' },
    layers: [
      { shape: 'ridge', y: 200, amp: 22, color: '#125a7c' },
      { shape: 'hill', y: 216, amp: 12, color: '#0e4767', prop: 'kelp', propColor: '#1f8a7c', count: 12 },
      { shape: 'hill', y: 234, amp: 6, color: '#0a3450', prop: 'kelp', propColor: '#136a66', count: 7 },
    ],
    ground: '#082943',
    card: ['#0f6280', '#0a2d4d'],
  },
  town: {
    sky: ['#141a4a', '#394a8f', '#8d86bd'],
    stars: true,
    orb: { x: 72, y: 30, r: 11, color: '#fff4d2', kind: 'moon' },
    landmark: { draw: LANDMARKS.church, color: '#39407c' },
    layers: [
      { shape: 'hill', y: 204, amp: 7, color: '#3a4482', prop: 'lit', propColor: '#2f3870', count: 10 },
      { shape: 'hill', y: 220, amp: 6, color: '#282f63', prop: 'lit', propColor: '#222856', count: 8 },
      { shape: 'hill', y: 236, amp: 4, color: '#1b2048', prop: 'tree', propColor: '#151939', count: 6 },
    ],
    ground: '#12163a',
    card: ['#343d8c', '#171b48'],
  },
  greece: {
    sky: ['#1e78b8', '#7cc4dc', '#ffe9b8'],
    orb: { x: 78, y: 36, r: 11, color: '#fffbe0' },
    landmark: { draw: LANDMARKS.temple, color: '#d3a56b' },
    layers: [
      { shape: 'hill', y: 200, amp: 9, color: '#c08f55' },
      { shape: 'hill', y: 214, amp: 10, color: '#8e8448', prop: 'cypress', propColor: '#4a5f38', count: 10 },
      { shape: 'hill', y: 232, amp: 6, color: '#5a6236', prop: 'cypress', propColor: '#34472c', count: 6 },
    ],
    ground: '#3c4728',
    card: ['#1d6394', '#123a5c'],
  },
  france: {
    sky: ['#6a5fb0', '#eb9aa8', '#ffe0a3'],
    orb: { x: 24, y: 46, r: 12, color: '#fff2c8' },
    landmark: { draw: LANDMARKS.eiffel, color: '#6f4f7c' },
    layers: [
      { shape: 'hill', y: 200, amp: 9, color: '#b57f9c' },
      { shape: 'hill', y: 214, amp: 9, color: '#855a92', prop: 'cypress', propColor: '#5d4076', count: 9 },
      { shape: 'hill', y: 232, amp: 6, color: '#57407a', prop: 'grass', propColor: '#b48bd6', count: 26 },
    ],
    ground: '#3b2c5a',
    card: ['#74488a', '#35275a'],
  },
  plains: {
    sky: ['#3d8fb5', '#a9d3c8', '#ffe7a6'],
    orb: { x: 76, y: 42, r: 12, color: '#fff6d4' },
    layers: [
      { shape: 'snow', y: 172, amp: 38, color: '#7f9fb8' },
      { shape: 'hill', y: 206, amp: 8, color: '#d9a441' },
      { shape: 'hill', y: 228, amp: 6, color: '#a86f2b', prop: 'grass', propColor: '#e9bd5b', count: 34 },
    ],
    ground: '#6f4520',
    card: ['#86521a', '#4b2c1c'],
  },
  pines: {
    sky: ['#2f7f8f', '#9fc9b0', '#ffe3ad'],
    orb: { x: 70, y: 40, r: 11, color: '#fff5d6' },
    layers: [
      { shape: 'ridge', y: 164, amp: 34, color: '#6da395' },
      { shape: 'hill', y: 204, amp: 15, color: '#357565', prop: 'pine', propColor: '#2a6254', count: 18 },
      { shape: 'hill', y: 230, amp: 8, color: '#1d5147', prop: 'pine', propColor: '#143d37', count: 9 },
    ],
    ground: '#11362f',
    card: ['#1f665c', '#0f3a3a'],
  },
  desert: {
    sky: ['#d5573b', '#f7a35c', '#ffe1a1'],
    orb: { x: 68, y: 44, r: 15, color: '#fff1c2' },
    landmark: { draw: LANDMARKS.domes, color: '#b0573f' },
    layers: [
      { shape: 'dune', y: 200, amp: 20, color: '#d98048' },
      { shape: 'dune', y: 216, amp: 18, color: '#b25a3a' },
      { shape: 'dune', y: 234, amp: 11, color: '#7f3a34' },
    ],
    ground: '#5a2830',
    card: ['#a2452f', '#54222f'],
  },
  mesa: {
    sky: ['#2a8f9d', '#f2b98a', '#ffd9a0'],
    orb: { x: 30, y: 48, r: 14, color: '#fff3cf' },
    layers: [
      { shape: 'mesa', y: 182, amp: 74, color: '#d06a48' },
      { shape: 'mesa', y: 212, amp: 46, color: '#a3433c' },
      { shape: 'hill', y: 232, amp: 7, color: '#6d2f3a', prop: 'cactus', propColor: '#3d5a48', count: 6 },
    ],
    ground: '#4a2030',
    card: ['#9a3d38', '#46203a'],
  },
  alpine: {
    sky: ['#2a5fa0', '#9db8d8', '#ffd2a0'],
    orb: { x: 78, y: 42, r: 11, color: '#fff4d8' },
    landmark: { draw: LANDMARKS.peak, color: '#6583b0' },
    layers: [
      { shape: 'snow', y: 180, amp: 40, color: '#4f7399' },
      { shape: 'hill', y: 210, amp: 14, color: '#2d5f70', prop: 'pine', propColor: '#24505f', count: 18 },
      { shape: 'hill', y: 231, amp: 8, color: '#17424f', prop: 'pine', propColor: '#0f313c', count: 9 },
    ],
    ground: '#0d2b35',
    card: ['#27609a', '#12304f'],
  },
  autumn: {
    sky: ['#4f86a8', '#e2b7a0', '#ffe0a0'],
    orb: { x: 26, y: 42, r: 12, color: '#fff2cc' },
    layers: [
      { shape: 'hill', y: 162, amp: 24, color: '#8f9fbe' },
      { shape: 'hill', y: 192, amp: 18, color: '#c46b3a', prop: 'tree', propColor: '#b0502c', count: 16 },
      { shape: 'hill', y: 226, amp: 9, color: '#8a3a2a', prop: 'tree', propColor: '#d98a2e', count: 6 },
    ],
    ground: '#5a2622',
    card: ['#a04a1f', '#54241f'],
  },
  coast: {
    sky: ['#3a78a8', '#a4cfd2', '#ffe6bd'],
    orb: { x: 80, y: 40, r: 10, color: '#fff8dc' },
    landmark: { draw: LANDMARKS.lighthouse, color: '#58806a' },
    layers: [
      { shape: 'water', y: 200, amp: 4, color: '#2f8a9e' },
      { shape: 'water', y: 216, amp: 5, color: '#1f6c86' },
      { shape: 'hill', y: 233, amp: 7, color: '#2f6b52', prop: 'grass', propColor: '#78ad72', count: 24 },
    ],
    ground: '#1f4d40',
    card: ['#1b6a80', '#123c54'],
  },
  aurora: {
    sky: ['#12234f', '#1d7f83', '#a6e8c4'],
    stars: true,
    layers: [
      { shape: 'snow', y: 176, amp: 44, color: '#3f6f8f' },
      { shape: 'snow', y: 212, amp: 20, color: '#28506f' },
      { shape: 'hill', y: 232, amp: 7, color: '#173850', prop: 'rock', propColor: '#0f293d', count: 12 },
    ],
    ground: '#102b40',
    card: ['#16697a', '#12284f'],
  },
  meseta: {
    sky: ['#b0476a', '#f59a6a', '#ffe09a'],
    orb: { x: 26, y: 50, r: 15, color: '#fff0bd' },
    landmark: { draw: LANDMARKS.church, color: '#8d4455' },
    layers: [
      { shape: 'hill', y: 200, amp: 8, color: '#c87a4a' },
      { shape: 'hill', y: 214, amp: 9, color: '#97543f', prop: 'cypress', propColor: '#5f3a3a', count: 7 },
      { shape: 'hill', y: 232, amp: 6, color: '#653540', prop: 'grass', propColor: '#e0a452', count: 28 },
    ],
    ground: '#472533',
    card: ['#a0404f', '#4a2038'],
  },
  globe: {
    sky: ['#3f74c0', '#a8c8e8', '#ffe4c0'],
    orb: { x: 84, y: 34, r: 9, color: '#fff9e0' },
    landmark: { draw: LANDMARKS.balloon, color: '#e8503a' },
    layers: [
      { shape: 'ridge', y: 192, amp: 26, color: '#8fa6cc' },
      { shape: 'water', y: 212, amp: 4, color: '#3c86b0' },
      { shape: 'hill', y: 232, amp: 7, color: '#2b6a68', prop: 'tree', propColor: '#1f5455', count: 7 },
    ],
    ground: '#1d4b50',
    card: ['#3560ab', '#1a3466'],
  },
  moon: {
    sky: ['#0c1033', '#231f58', '#4a3a86'],
    stars: true,
    orb: { x: 74, y: 34, r: 17, color: '#3f8fd0', kind: 'earth' },
    layers: [
      { shape: 'ridge', y: 196, amp: 24, color: '#6d6a94' },
      { shape: 'crater', y: 214, amp: 9, color: '#8f8bad' },
      { shape: 'crater', y: 234, amp: 6, color: '#5d597f' },
    ],
    ground: '#3f3c5e',
    card: ['#46418f', '#191a48'],
  },
} satisfies Record<string, SceneSpec>;

export type SceneId = keyof typeof SCENES;

const BY_ROUTE: Record<string, SceneId> = {
  'shire-mordor': 'mordor',
  'there-and-back': 'erebor',
  'wot-two-rivers-caemlyn': 'tworivers',
  'wot-last-battle': 'dragonmount',
  'pokemon-kanto': 'kanto',
  'westeros-kingsroad': 'north',
  'twenty-thousand-leagues': 'deep',
  'paul-revere': 'town',
  marathon: 'greece',
  'tour-1903': 'france',
  'oregon-trail': 'plains',
  'lewis-clark': 'pines',
  'silk-road': 'desert',
  pct: 'alpine',
  transamerica: 'plains',
  'route-66': 'mesa',
  'appalachian-trail': 'autumn',
  'lands-end': 'coast',
  'iceland-ring': 'aurora',
  camino: 'meseta',
  'around-the-world': 'globe',
  moon: 'moon',
};

/** Offered when creating a route. */
export const SCENE_CHOICES: Array<{ id: SceneId; label: string }> = [
  { id: 'country', label: 'Countryside' },
  { id: 'pines', label: 'Forest' },
  { id: 'alpine', label: 'Mountains' },
  { id: 'coast', label: 'Coast' },
  { id: 'mesa', label: 'Desert' },
  { id: 'autumn', label: 'Autumn' },
  { id: 'north', label: 'Winter' },
  { id: 'town', label: 'Town at night' },
];

export function sceneOf(route: TripRoute | undefined): SceneId {
  if (!route) return 'country';
  if (route.scene && Object.hasOwn(SCENES, route.scene)) return route.scene as SceneId;
  return BY_ROUTE[route.id] ?? 'country';
}

// ---------------------------------------------------------------- drawing

/** Repeatable random numbers, so a scene looks the same every time. */
function random(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A skyline that meets itself at both ends. Returns the outline and any shading on top. */
function skyline(l: LayerSpec, seed: number): { height: (x: number) => number; d: string; extra: string } {
  const rnd = random(seed);
  const { y, amp } = l;
  let points: Array<[number, number]> = [];
  let extra = '';
  if (l.shape === 'ridge' || l.shape === 'snow') {
    const peaks = 6;
    const step = W / peaks;
    for (let i = 0; i < peaks; i++) {
      points.push([i * step + step * 0.12 * rnd(), y + amp * (0.25 + 0.35 * rnd())]);
      points.push([(i + 0.42 + 0.2 * rnd()) * step, y - amp * (0.35 + 0.65 * rnd())]);
    }
    points.push([W, points[0]![1]]);
    points[0]![0] = 0;
    for (let i = 1; i < points.length - 1; i += 2) {
      const [px, py] = points[i]!;
      const [vx, vy] = points[i + 1]!;
      const [ux, uy] = points[i - 1]!;
      extra += shade(`${px} ${py}L${vx} ${vy}V${SCENE_H}H${px + 10}L${px - 8} ${py + amp * 0.75}L${px + 7} ${py + amp * 0.4}`, 0.14);
      if (l.shape === 'snow') {
        const f = 0.38;
        extra += light(
          `${px} ${py}L${px + (vx - px) * f} ${py + (vy - py) * f}L${px + 5} ${py + amp * 0.3}L${px - 3} ${py + amp * 0.52}L${px + (ux - px) * f} ${py + (uy - py) * f}`,
          0.8,
        );
      }
    }
  } else if (l.shape === 'mesa') {
    const at = [40, 270, 420, 610];
    points.push([0, y]);
    for (const x of at) {
      const wide = 50 + 60 * rnd();
      const top = y - amp * (0.5 + 0.5 * rnd());
      points.push([x, y], [x + 10, y - (y - top) * 0.45], [x + 18, y - (y - top) * 0.5], [x + 22, top]);
      points.push([x + 22 + wide, top], [x + 26 + wide, y - (y - top) * 0.5], [x + 36 + wide, y - (y - top) * 0.42], [x + 52 + wide, y]);
      extra += shade(`${x + 8 + wide} ${top}H${x + 22 + wide}L${x + 26 + wide} ${y - (y - top) * 0.5}L${x + 36 + wide} ${y - (y - top) * 0.42}L${x + 52 + wide} ${y}H${x + 14 + wide}`, 0.18);
    }
    points.push([W, y]);
  } else {
    const p = [rnd(), rnd(), rnd()].map((v) => v * Math.PI * 2);
    const wave = (x: number) => {
      const t = (x / W) * Math.PI * 2;
      if (l.shape === 'water') return Math.abs(Math.sin(t * 8 + p[0]!)) * amp;
      if (l.shape === 'dune') {
        const k = (x / W) * 3 + p[0]! / 7;
        const f = k - Math.floor(k);
        // Long climb, short drop, level at the crest and the foot.
        return (f < 0.68 ? 1 - Math.cos((f / 0.68) * Math.PI) : 1 + Math.cos(((f - 0.68) / 0.32) * Math.PI)) * -amp * 0.55;
      }
      return (Math.sin(t * 2 + p[0]!) * 0.6 + Math.sin(t * 3 + p[1]!) * 0.3 + Math.sin(t * 5 + p[2]!) * 0.15) * amp;
    };
    for (let x = 0; x <= W; x += 8) points.push([x, y + wave(x)]);
    if (l.shape === 'dune') {
      for (let i = 0; i < 4; i++) {
        const crest = ((i + 0.68 - p[0]! / 7) / 3) * W;
        const foot = crest + (0.32 / 3) * W;
        if (crest < 0 || foot > W) continue;
        let down = '';
        for (let x = crest; x <= foot; x += 6) down += `L${x.toFixed(1)} ${(y + wave(x)).toFixed(1)}`;
        extra += shade(`${down.slice(1)}Q${foot - 30} ${y + 12} ${crest - 46} ${y + 50}Q${crest + 24} ${y + 8} ${crest} ${y + wave(crest)}`, 0.16);
      }
    }
    if (l.shape === 'water') {
      for (let i = 0; i < 14; i++) {
        extra += `<path d="M${(rnd() * (W - 70)).toFixed(0)} ${(y + 12 + rnd() * 26).toFixed(0)}h${(18 + rnd() * 40).toFixed(0)}" stroke="#fff" stroke-opacity=".4" stroke-width="2.5" stroke-linecap="round"/>`;
      }
    }
    if (l.shape === 'crater') {
      for (let i = 0; i < 7; i++) {
        const [x, r] = [50 + rnd() * (W - 100), 12 + rnd() * 20];
        const cy = y + 16 + rnd() * 14;
        extra += `<ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${r * 0.26}" fill="#000" fill-opacity=".22"/><ellipse cx="${x}" cy="${cy + 2.5}" rx="${r}" ry="${r * 0.26}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2"/>`;
      }
    }
  }
  points = points.map(([a, b]) => [+a.toFixed(1), +b.toFixed(1)]);
  const height = (x: number) => {
    const i = Math.max(1, points.findIndex((q) => q[0] >= x));
    const [a, b] = [points[i - 1]!, points[i]!];
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
  };
  return { height, extra, d: `M${points.map((q) => q.join(' ')).join('L')}V${SCENE_H}H0Z` };
}

/** One tree, house or similar, standing at 0,0 and about `s` tall. */
function prop(kind: Prop, s: number, color: string, rnd: () => number): string {
  const dark = 'fill="#000" fill-opacity=".18"';
  switch (kind) {
    case 'pine':
      return `<path d="M0 ${-s}L${s * 0.17} ${-s * 0.6}H${s * 0.1}L${s * 0.25} ${-s * 0.28}H${s * 0.14}L${s * 0.32} 4H${-s * 0.32}L${-s * 0.14} ${-s * 0.28}H${-s * 0.25}L${-s * 0.1} ${-s * 0.6}H${-s * 0.17}Z" fill="${color}"/><path d="M0 ${-s}L${s * 0.17} ${-s * 0.6}H${s * 0.1}L${s * 0.25} ${-s * 0.28}H${s * 0.14}L${s * 0.32} 4H0Z" ${dark}/>`;
    case 'tree':
      return `<path d="M0 6V${-s * 0.5}" stroke="${color}" stroke-width="${s * 0.12}"/><ellipse cy="${-s * 0.62}" rx="${s * 0.36}" ry="${s * 0.4}" fill="${color}"/><path d="M0 ${-s * 1.02}A${s * 0.36} ${s * 0.4} 0 0 1 0 ${-s * 0.22}Q${s * 0.2} ${-s * 0.6} 0 ${-s * 1.02}Z" ${dark}/>`;
    case 'cypress':
      return `<path d="M0 ${-s * 1.2}Q${s * 0.26} ${-s * 0.4} ${s * 0.1} 6H${-s * 0.1}Q${-s * 0.26} ${-s * 0.4} 0 ${-s * 1.2}Z" fill="${color}"/>`;
    case 'cactus':
      return `<path d="M0 6V${-s}M0 ${-s * 0.35}H${-s * 0.32}V${-s * 0.68}M0 ${-s * 0.5}H${s * 0.3}V${-s * 0.82}" fill="none" stroke="${color}" stroke-width="${s * 0.17}" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'house': {
      const roof = ['#d8433a', '#e8743b', '#3f76c4'][Math.floor(rnd() * 3)];
      return `<path d="M${-s * 0.5} 8V${-s * 0.5}H${s * 0.5}V8Z" fill="${color}"/><path d="M${-s * 0.62} ${-s * 0.46}L${-s * 0.34} ${-s}H${s * 0.34}L${s * 0.62} ${-s * 0.46}Z" fill="${roof}"/><path d="M${-s * 0.32} ${-s * 0.3}h${s * 0.2}v${s * 0.2}h${-s * 0.2}ZM${s * 0.1} ${-s * 0.3}h${s * 0.2}V8h${-s * 0.2}Z" fill="#4a6a8c"/>`;
    }
    case 'lit': {
      const h = s * (0.8 + rnd() * 0.5);
      return `<path d="M${-s * 0.55} 10V${-h * 0.7}L0 ${-h * 1.15} ${s * 0.55} ${-h * 0.7}V10Z" fill="${color}"/><path d="M${-s * 0.32} ${-h * 0.55}h${s * 0.18}v${s * 0.24}h${-s * 0.18}ZM${s * 0.12} ${-h * 0.55}h${s * 0.18}v${s * 0.24}h${-s * 0.18}Z" fill="#ffd36e"/>`;
    }
    case 'grass':
      return `<path d="M0 3L${-s * 0.16} ${-s * 0.34}M1 3V${-s * 0.5}M2 3L${s * 0.2} ${-s * 0.32}" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'rock':
      return `<path d="M${-s * 0.5} 6L${-s * 0.3} ${-s * 0.4} ${s * 0.05} ${-s * 0.62} ${s * 0.4} ${-s * 0.24} ${s * 0.55} 6Z" fill="${color}"/>`;
    case 'kelp':
      return `<path d="M0 8Q${-s * 0.3} ${-s * 0.4} 0 ${-s * 0.7}T${s * 0.05} ${-s * 1.5}M${s * 0.22} 8Q${s * 0.42} ${-s * 0.3} ${s * 0.2} ${-s * 0.6}T${s * 0.28} ${-s}" fill="none" stroke="${color}" stroke-width="${s * 0.14}" stroke-linecap="round"/>`;
  }
}

function layerSvg(l: LayerSpec, seed: number, size: number): string {
  const { height, d, extra } = skyline(l, seed);
  const rnd = random(seed + 77);
  let props = '';
  if (l.prop) {
    const n = l.count ?? 8;
    for (let i = 0; i < n; i++) {
      // Kept away from the seam so nothing is cut in half.
      const x = 30 + ((i + 0.15 + rnd() * 0.7) / n) * (W - 60);
      props += `<g transform="translate(${x.toFixed(1)} ${height(x).toFixed(1)})">${prop(l.prop, size * (0.75 + rnd() * 0.5), l.propColor ?? l.color, rnd)}</g>`;
    }
  }
  return `${props}<path d="${d}" fill="${l.color}"/>${extra}`;
}

const url = (body: string, width = W) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${SCENE_H}" width="${width}" height="${SCENE_H}">${body}</svg>`,
  )}")`;

export interface Scene {
  sky: string;
  orb: SceneSpec['orb'];
  stars: boolean;
  ground: string;
  /** Back to front. `pace` is how fast it passes, next to 1 for the road. */
  layers: Array<{ image: string; width: number; pace: number; single?: boolean }>;
  /** Backdrop for a route card: its colours with a faint skyline along the bottom. */
  card: string;
  /** The whole view as one still picture. */
  preview: string;
}

const built = new Map<SceneId, Scene>();

export function getScene(id: SceneId): Scene {
  const ready = built.get(id);
  if (ready) return ready;
  const s: SceneSpec = SCENES[id];
  const seed = 11 + Object.keys(SCENES).indexOf(id) * 131;
  const layers: Scene['layers'] = s.layers.map((l, i) => ({
    image: url(layerSvg(l, seed + i * 17, [16, 24, 40][i]!)),
    width: W,
    pace: [0.03, 0.1, 0.3][i]!,
  }));
  if (s.landmark) {
    const width = 700;
    const body = `<g transform="translate(${width / 2} 0)">${s.landmark.draw(s.landmark.color)}</g>`;
    layers.unshift({ image: url(body, width), width, pace: 0.012, single: true });
  }
  const outline = skyline(s.layers[0]!, seed);
  const near = skyline(s.layers[1]!, seed + 17);
  const scene: Scene = {
    sky: `linear-gradient(${s.sky[0]}, ${s.sky[1]} 45%, ${s.sky[2]} 78%)`,
    orb: s.orb,
    stars: s.stars ?? false,
    ground: s.ground,
    layers,
    preview: '',
    card:
      `${url(`<g transform="translate(0 -20)"><path d="${outline.d.replace(`V${SCENE_H}`, `V${SCENE_H + 30}`)}" fill="#fff" fill-opacity=".05"/></g><path d="${near.d}" fill="#000" fill-opacity=".12"/>`)} bottom / auto 100% repeat-x, ` +
      `linear-gradient(150deg, ${s.card[0]}, ${s.card[1]})`,
  };
  scene.preview = [...layers].reverse().map((l) => `${l.image} ${l.single ? '70%' : '40%'} bottom / auto 100% ${l.single ? 'no-repeat' : 'repeat-x'}`).concat(scene.sky).join(', ');
  built.set(id, scene);
  return scene;
}

export const cardColors = Object.fromEntries(
  Object.entries(SCENES).map(([id, s]) => [id, s.card]),
) as Record<SceneId, [string, string]>;
