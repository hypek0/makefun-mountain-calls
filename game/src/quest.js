// The seed's one quest, its true clue, and how the pass changes once it is done.
// The clue is carved on the trailhead cairn and is always true for the seed: it names
// the objective, the region it waits in, the danger on the road, and where the gear
// for that danger lies.

export const QUESTS = {
  relic: {
    id: 'relic',
    verb: 'Recover',
    objectiveName: 'the Bell of Dawn',
    objectiveGlyph: '♦',
    objectiveFg: '#ffd75e',
    doneLine: 'You lift the Bell of Dawn from the altar. Far below, the wind turns.',
    returnName: 'The storm has risen',
    returnLine: 'The storm has risen: gusts shove you, sight shrinks, lightning marks the ground.',
  },
  curse: {
    id: 'curse',
    verb: 'Break',
    objectiveName: 'the curse-stone',
    objectiveGlyph: '◆',
    objectiveFg: '#b565d8',
    doneLine: 'The curse-stone cracks with a sound like ice on a lake. Meltwater begins to run.',
    returnName: 'The meltwater runs',
    returnLine: 'The meltwater runs: the Tarn has burst its banks and the low paths are drowned.',
  },
  beast: {
    id: 'beast',
    verb: 'Drive out',
    objectiveName: 'the Beast of the Shoulder',
    objectiveGlyph: '&',
    objectiveFg: '#e5534b',
    doneLine: 'The Beast breaks and flees over the ridge, howling. Its kin answer from below.',
    returnName: 'The pack hunts you',
    returnLine: 'The pack hunts you: wolves will find your scent in every region now.',
  },
};

/** Pick the seed's quest and where its objective waits. */
export function pickQuest(rng) {
  const type = rng.pick(['relic', 'curse', 'beast']);
  const def = QUESTS[type];
  // The relic and the curse-stone wait at the Summit Shrine (region 9); the Beast
  // lairs on the Shoulder (8) or defiles the shrine itself (9).
  const region = type === 'beast' && rng.chance(0.5) ? 8 : 9;
  return {
    type,
    def,
    region,
    title: `${def.verb} ${def.objectiveName}`,
    done: false,
    clue: '',
  };
}

/**
 * Write the cairn's clue from the actual world: objective region, the worst danger on
 * the road, and where its gear lies. `gearRegion` maps gear id to the region holding it.
 */
export function writeClue(quest, regionName, gearRegion) {
  const where = regionName(quest.region);
  if (quest.type === 'relic') {
    return `The Bell of Dawn rests at ${where}, north-east. Ice bars one road, a chasm another: crampons lie in ${regionName(gearRegion.crampons)}, a rope in ${regionName(gearRegion.rope)}. Take only what you can carry.`;
  }
  if (quest.type === 'curse') {
    return `A curse-stone blackens ${where}, north-east, and its cold kills the unwarded. The sun-charm hangs in ${regionName(gearRegion.suncharm)}; crampons lie in ${regionName(gearRegion.crampons)}.`;
  }
  return `The Beast lairs at ${where}. It charges in a straight line and cannot turn: step aside, or bait it with salted meat from the hut. A rope in ${regionName(gearRegion.rope)} crosses the chasm below it.`;
}
