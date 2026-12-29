export type BattlefieldCard = {
  name: string;
  set: string;
  imageUrl: string;
};

export const BATTLEFIELD_GROUPS: Record<string, string[]> = {
  Origins: [
    'Altar to Unity',
    "Aspirant's Climb",
    'Back-Alley Bar',
    'Bandle Tree',
    'Fortified Position',
    'Grove of the God-Willow',
    'Hallowed Tomb',
    'Monastery of Hirana',
    'Navori Fighting Pit',
    'Obelisk of Power',
    "Reaver's Row",
    "Reckoner's Arena",
    'Sigil of the Storm',
    'Startipped Peak',
    "Targon's Peak",
    "The Arena's Greatest",
    'The Candlelit Sanctum',
    'The Dreaming Tree',
    'The Grand Plaza',
    'Trifarian War Camp',
    "Vilemaw's Lair",
    'Void Gate',
    'Windswept Hillock',
    'Zaun Warrens',
  ],
  Spiritforged: [
    'Forge of the Fluft',
    'Hall of Legends',
    'Marai Spire',
    "Ornn's Forge",
    'Ravenbloom Conservatory',
    'Rockfall Path',
    'Sunken Temple',
    'Veiled Temple',
  ],
  Unleashed: [
    'Altar of Blood',
    'Black Flame Altar',
    'Dusk Rose Lab',
    'Frozen Fortress',
    "Ripper's Bay",
    'Valley of Idols',
    'Vaults of Helia',
  ],
  Vendetta: [
    'Dragon Roost',
    'Heisho, Shell of the World',
    'Kinkou Temple',
    'Mystic Vortex',
    'Piltovan Forge',
    'Sandswept Tomb',
    'Shadow Temple',
  ],
  Radiance: [
    "Bandle Scouts' Academy",
    'Black Rose Sanctum',
    "Firelights' Hideout",
    'Packed Amphitheater',
    'Ruined Monastery',
  ],
};

export const FALLBACK_BATTLEFIELDS: BattlefieldCard[] = Object.entries(BATTLEFIELD_GROUPS).flatMap(
  ([set, names]) => names.map((name) => ({ name, set, imageUrl: '' }))
);

export async function fetchBattlefields(): Promise<BattlefieldCard[]> {
  try {
    const res = await fetch('/api/battlefields');
    if (!res.ok) return FALLBACK_BATTLEFIELDS;
    const data = (await res.json()) as BattlefieldCard[];
    return data.length > 0 ? data : FALLBACK_BATTLEFIELDS;
  } catch {
    return FALLBACK_BATTLEFIELDS;
  }
}