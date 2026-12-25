/** One line of legend for the brass plate under each crystal, and a hint for those still behind frost. */
import type { CrystalDef } from '../shared/types';

const STORIES: Record<string, string> = {
  // Riverbank
  'chalk-quartz': 'Treasure maps were drawn on river rocks with it.',
  'pebble-agate': 'Every band is one summer flood, pressed flat.',
  'milky-opal': 'Hold it up at dawn and the river turns pink.',
  'honey-calcite': 'Bees circle it for hours, then leave puzzled.',
  'dew-prism': 'It keeps one drop of morning that never dries.',
  'dawn-star': 'The first light of day fell in and stayed.',
  // Basalt Cliffs
  'smoky-quartz': 'A campfire went out here. The smoke moved in.',
  'golden-citrine': 'Cliff birds line their nests with the chips.',
  'amber-shard': 'Warm, as if the sun had just put it down.',
  'tiger-eye': 'Turn it slowly. It turns to look at you too.',
  'sun-topaz': 'Lighthouse keepers lit it when the oil ran out.',
  'solar-crown': 'Every point faces noon, even in the dark.',
  // Sandstone Canyon
  'desert-rose': 'The wind spent a thousand years on its petals.',
  'moss-jasper': 'A tiny forest, shut in stone long ago.',
  'jade-leaf': 'It fell from a tree nobody has ever found.',
  'mint-beryl': 'Cool to the touch, even at noon in the canyon.',
  'emerald-spire': 'Those who followed its light found water.',
  'oasis-heart': 'Put an ear to it and you can hear a spring.',
  // Amethyst Grotto
  'plum-quartz': 'It ripens in the dark, deeper every year.',
  'lilac-cluster': 'The cave smells of flowers where it grows.',
  'royal-amethyst': 'A queen swapped her ship for it, and smiled.',
  'orchid-prism': 'It splits lantern light into seven purples.',
  'violet-geode': 'A night sky that fits in two hands.',
  'dusk-sovereign': 'When it glows, the whole cave goes quiet.',
  // Frozen Cavern
  'ice-shard': 'It looks ready to melt. It has for ages.',
  'glacier-quartz': 'The glacier carried it far and never dropped it.',
  'cryo-sapphire': 'Breathe on it and frost ferns start to grow.',
  'boreal-opal': 'The northern lights left a copy down here.',
  'diamond-needle': 'So sharp that snowflakes split on its tip.',
  'arctic-nova': 'A star that froze in its brightest flash.',
  // Magma Rift
  'charred-glass': 'Lava met rain, and this is what they agreed on.',
  'ember-flint': 'One knock lights a lantern. Two light a room.',
  'magma-garnet': 'It still ticks, like something cooling down.',
  'phoenix-ruby': 'Bury a chip of it and a new one grows.',
  'lava-heart': 'It beats once an hour. Wait and you feel it.',
  'infernal-core': 'The mountain has been looking for it ever since.',
  // Royal Vault
  'gilt-calcite': 'Did gold grow into it, or it into gold?',
  'pearl-drop': 'The royal baker swore that it was sugar.',
  'imperial-topaz': 'It sealed the letters that ended two wars.',
  'crown-sapphire': 'It sat on five crowns and outlasted them all.',
  'starlight-opal': 'The shelf where it stands needs no lamp.',
  'sovereign-prism': 'In its light, any room is a throne room.',
  // Meteor Crater
  'dust-fragment': 'Somewhere a comet is missing a crumb.',
  'moon-quartz': 'Brightest on nights when the moon is full.',
  'nebula-shard': 'The clouds inside it are still drifting.',
  'pulsar-crystal': 'It blinks in time with a star far away.',
  'void-diamond': 'Light goes in, looks around and comes out new.',
  'galaxy-soul': 'Count its stars. Tomorrow there is one more.',
  // Coral Lagoon
  'sea-glass': 'A storm lantern, until the tide smoothed it.',
  'shell-agate': 'Tap it and it hums like a far away beach.',
  'coral-branch': 'Fish still bow to it as they swim past.',
  'lagoon-aquamarine': 'The lagoon on its calmest day, kept for later.',
  'pearl-moon': 'The tide follows it across the table.',
  'tide-queen': 'Waves ask her before they break.',
};

export const storyOf = (c: CrystalDef): string => STORIES[c.id] ?? 'No legend yet. You may write the first one.';

/** What shows through the frost: the plain name of its hue. */
export function gleamOf(c: CrystalDef): string {
  const n = parseInt(c.color.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 100) return 'dark';
  if (max - min < 42) return 'pale';
  const d = max - min;
  const h = (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  if (h < 16 || h >= 345) return 'red';
  if (h < 36) return 'orange';
  if (h < 64) return 'golden';
  if (h < 160) return 'green';
  if (h < 192) return 'sea green';
  if (h < 236) return 'blue';
  return h < 292 ? 'violet' : 'pink';
}
