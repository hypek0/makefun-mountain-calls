// A small seeded random number generator (xorshift32 with a splitmix-style warm-up):
// the same seed gives the same pass, the same quest and the same screenshot frames.

/** Turn any seed text (digits, a word, empty) into a 32-bit integer. */
export function hashSeed(text) {
  const s = String(text ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Create a generator for `seed` (a number or text). Returns a function giving floats in
 * [0, 1), with helpers hung off it: int(lo, hi) inclusive, pick(array), chance(p),
 * shuffle(array) in place.
 */
export function createRandom(seed) {
  let state = (typeof seed === 'number' ? seed >>> 0 : hashSeed(seed)) || 0x9e3779b9;
  // Warm up so nearby seeds (1, 2, 3...) diverge immediately.
  for (let i = 0; i < 8; i += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state = (state + 0x9e3779b9) >>> 0;
  }
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  }
  random.int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  random.pick = (array) => array[Math.floor(random() * array.length)];
  random.chance = (p) => random() < p;
  random.shuffle = (array) => {
    for (let i = array.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  };
  return random;
}
