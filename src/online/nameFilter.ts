/**
 * Player-name filter for the public leaderboards and challenge codes.
 *
 * Player names are the one thing other people see, so Google Play treats them as user-generated
 * content. We refuse slurs and obvious profanity when a name is chosen, and we never show one that
 * slipped through (an old name, or one typed into a hand-made challenge code): it is replaced with a
 * neutral "Player" label everywhere it would appear.
 *
 * Matching is on a normalized "skeleton" of the name: lowercased, accents stripped, common
 * look-alike digits/symbols mapped to letters, repeated letters collapsed, and everything that isn't
 * a letter removed. So "B!tch", "b1tch", "biiitch" and "b.i.t.c.h" all match "bitch".
 */

/** Matched anywhere inside the name. Long or unambiguous terms only, to avoid false positives. */
const BLOCKED_ANYWHERE = [
  'nigger', 'niger', 'nigga', 'niga', 'faggot', 'fagot', 'retard', 'tranny', 'kike', 'spic',
  'chink', 'wetback', 'beaner', 'raghead', 'towelhead', 'gook', 'coon', 'dyke',
  'fuck', 'fuk', 'fck', 'motherf', 'shit', 'bitch', 'bastard', 'cunt', 'whore', 'slut', 'cock',
  'dick', 'pussy', 'penis', 'vagina', 'boob', 'porn', 'rape', 'rapist', 'molest',
  'pedo', 'paedo', 'hitler', 'nazi', 'kkk', 'heil', 'jizz', 'cum', 'anal', 'dildo',
  'blowjob', 'handjob', 'wank', 'twat', 'prick', 'asshole', 'nutsack', 'scrotum',
  'killyourself',
];

/** Matched only as the whole name, because they hide inside innocent words (Cassie, Hancock, Scunthorpe). */
const BLOCKED_WHOLE = [
  'ass', 'fag', 'fags', 'hoe', 'hoes', 'nig', 'sex', 'jap', 'wop', 'tit', 'tits', 'arse', 'anus',
  'dyke', 'kys',
];

/** Innocent words that happen to contain a blocked term; removed before matching. */
const ALLOWED_PARTS = [
  'cocktail', 'cockatoo', 'peacock', 'hancock', 'dickens', 'dickinson', 'titan', 'titanium',
  'title', 'titus', 'constitution', 'spice', 'spicy', 'scunthorpe', 'cumulus', 'cucumber',
  'document', 'circumstance', 'accumulate', 'analog', 'analysis', 'analyst', 'canal', 'banal',
  'grape', 'drape', 'scrape', 'therapist', 'raccoon', 'cocoon', 'tycoon', 'shitake', 'shiitake',
  'pedometer', 'encyclopedia', 'torpedo', 'trapeze', 'arsenal', 'shitzu', 'nigeria', 'snigger',
  'bassist', 'dickson', 'hitchcock', 'spicer', 'conspicuous', 'swank', 'scum',
];

const LOOKALIKES: Record<string, string> = {
  '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's',
  '7': 't', '+': 't', '8': 'b', '9': 'g', '6': 'g', '2': 'z', '(': 'c', '<': 'c', '€': 'e',
};

/** Normalized letters-only form of a name, used for matching. Exported for the tests. */
export function nameSkeleton(name: string): string {
  const lower = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let out = '';
  for (const ch of lower) {
    const mapped = LOOKALIKES[ch] ?? ch;
    if (mapped >= 'a' && mapped <= 'z') out += mapped;
  }
  return out;
}

/** Collapse runs of the same letter, so "fuuuck" reads as "fuck". */
function collapse(s: string): string {
  return s.replace(/(.)\1+/g, '$1');
}

function stripAllowed(s: string): string {
  let t = s;
  for (const ok of ALLOWED_PARTS) t = t.split(ok).join('');
  return t;
}

/** True when the name contains a slur or profanity and must not be shown publicly. */
export function isNameBlocked(name: string): boolean {
  const raw = nameSkeleton(name);
  if (!raw) return false;
  const whole = [raw, collapse(raw)];
  if (BLOCKED_WHOLE.some((bad) => whole.includes(bad))) return true;
  const scan = stripAllowed(raw);
  const scanCollapsed = collapse(scan);
  return BLOCKED_ANYWHERE.some((bad) => scan.includes(bad) || scanCollapsed.includes(bad));
}

/** The label to show for a player name: the name itself, or a neutral stand-in if it's blocked. */
export function displayName(name: string | undefined | null): string {
  const n = (name ?? '').trim();
  if (!n || isNameBlocked(n)) return 'Player';
  return n;
}
