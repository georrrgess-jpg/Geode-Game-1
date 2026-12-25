import type { SkinDef } from './types';

/** Twenty-eight skins. Ids are saved and used as art file names: never rename one. */
export const SKINS: readonly SkinDef[] = [
  { id: 'driftwood', name: 'Driftwood Mallet', rarity: 'COMMON', blurb: 'Sea-worn oak bound in old rope.' },
  { id: 'copperkettle', name: 'Copper Kettle', rarity: 'COMMON', blurb: 'Still warm, still whistling.' },
  { id: 'riverslate', name: 'River Slate', rarity: 'COMMON', blurb: 'A smooth stone lashed to ash wood.' },
  { id: 'rollingpin', name: "Baker's Pin", rarity: 'COMMON', blurb: 'Flour dust with every strike.' },
  { id: 'sapphiretide', name: 'Sapphire Tide', rarity: 'RARE', blurb: 'A cresting wave caught in blue glass.' },
  { id: 'toadstool', name: 'Toadstool Thumper', rarity: 'RARE', blurb: 'Springy, spotted and very proud.' },
  { id: 'clockwork', name: 'Clockwork Gavel', rarity: 'RARE', blurb: 'Every swing winds the gears.' },
  { id: 'frostpine', name: 'Frosted Pine', rarity: 'RARE', blurb: 'Icicles that chime on impact.' },
  { id: 'amethyst', name: 'Amethyst Heart', rarity: 'EPIC', blurb: 'A living geode on a silver haft.' },
  { id: 'koilantern', name: 'Koi Lantern', rarity: 'EPIC', blurb: 'Two golden koi circle the light.' },
  { id: 'thunderdrum', name: 'Thunder Drum', rarity: 'EPIC', blurb: 'The sky answers each beat.' },
  { id: 'phoenix', name: 'Phoenix Forge', rarity: 'LEGENDARY', blurb: 'Wings of flame that never burn out.' },
  { id: 'leviathan', name: 'Leviathan Pearl', rarity: 'LEGENDARY', blurb: 'A sea serpent guards the pearl.' },
  { id: 'aurora', name: 'Aurora Crown', rarity: 'CELESTIAL', blurb: 'The northern lights, crowned in ice and gold.' },
  { id: 'starheart', name: 'Starheart', rarity: 'CELESTIAL', blurb: 'A newborn star held in orbiting rings.' },
  { id: 'acorncap', name: 'Acorn Knocker', rarity: 'COMMON', blurb: 'A fat oak nut on a twig.' },
  { id: 'sandbucket', name: 'Beach Bucket', rarity: 'COMMON', blurb: 'Packed with wet sand.' },
  { id: 'honeycomb', name: 'Honey Hive', rarity: 'RARE', blurb: 'The bees hum along.' },
  { id: 'bubblegum', name: 'Bubblegum Machine', rarity: 'RARE', blurb: 'A penny a ball. Mind the glass.' },
  { id: 'cactusbloom', name: 'Cactus Bloom', rarity: 'EPIC', blurb: 'Prickly, proud and in flower.' },
  { id: 'dragonkiln', name: 'Dragon Kiln', rarity: 'LEGENDARY', blurb: 'A sleepy clay dragon keeps the fire.' },
  { id: 'rubberduck', name: 'Rubber Duck', rarity: 'COMMON', blurb: 'Squeaks on every hit.' },
  { id: 'boombox', name: 'Boombox', rarity: 'RARE', blurb: 'Turn it up.' },
  { id: 'dragonfly', name: 'Jade Dragonfly', rarity: 'EPIC', blurb: 'Glass wings, bamboo calm.' },
  { id: 'sunscarab', name: 'Sun Scarab', rarity: 'LEGENDARY', blurb: 'It opens its wings for a perfect hit.' },
  { id: 'worldtree', name: 'World Tree', rarity: 'CELESTIAL', blurb: 'A whole season in every swing.' },
  { id: 'rocketfist', name: 'Rocket Fist', rarity: 'LEGENDARY', blurb: 'Three, two, one.' },
  { id: 'titanfist', name: 'Titan Knuckle', rarity: 'LEGENDARY', blurb: 'One stone for each Titan you beat.', source: 'titan' },
];

export const skinById = (id: string): SkinDef | undefined => SKINS.find((s) => s.id === id);
