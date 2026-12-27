// game-support.mjs - what the kit's tests (tests/kit/*.mjs) need to know about Dorothy vs the Witch and the browser must
// never load. Game-owned; imported only by kit tests, never by anything under src/.
// Contract: the kit's tests read these exports. A kit test imports it as `import * as support from
// '../game-support.mjs'` and treats an optional export that is null as "this game has none".

import { DEFAULT_RULES } from '../src/engine/index.js';
import { conservation as gameConservation } from './lib.mjs';
import { balloonOf } from '../src/game/words.js';

/** Node suites of this game's own, run after the kit's (names under tests/). A missing file is skipped with a note. */
export const NODE_SUITES = ['rules.mjs', 'conformance.mjs', 'modes.mjs', 'bots.mjs', 'sim-check.mjs', 'smoke-game.mjs', 'controller-game.mjs', 'stats-game.mjs', 'ui-game.mjs'];
/** The subset that needs only the engine and bots (run-all --engine). */
export const ENGINE_SUITES = ['rules.mjs', 'conformance.mjs', 'modes.mjs', 'bots.mjs', 'sim-check.mjs', 'smoke-game.mjs'];

/**
 * The game's own browser suites (names under tests/), run by the kit's browser suites when they have finished
 * (`--kit-only` skips them): `ui` after tests/kit/ui-browser.mjs, `stats` after tests/kit/stats-browser.mjs, `qa` after
 * tests/kit/qa/qa-run.mjs. Each runs in its own process.
 */
export const GAME_BROWSER_SUITES = { ui: ['ui-game-browser.mjs'], stats: ['stats-game-browser.mjs'], qa: ['qa/qa-game.mjs'] };

/** Every card must be in exactly one place: returns { ok, problem }. */
export const conservation = gameConservation;

/**
 * Game invariants checked after every action of the smoke games: a problem sentence, or null.
 * The state only ever rests in playing / between / over; a hand rests in 'between' only with a winner and a score
 * that adds up; the balloon stays on the map; the hand number never goes back; a game is never longer than five hands.
 */
export function invariants(state, events, previous) {
  if (!['playing', 'between', 'over'].includes(state.phase)) return `the state rests in phase ${state.phase}`;
  const t = state.match;
  const g = t.game;
  const size = g.rules.GRID_SIZE;
  const b = balloonOf(g);
  if (b.x < 0 || b.y < 0 || b.x >= size || b.y >= size) return `the balloon is off the map at ${JSON.stringify(b)}`;
  if (t.wins[0] + t.wins[1] !== t.history.length) return `wins ${JSON.stringify(t.wins)} do not add up to ${t.history.length} hands`;
  if (state.phase === 'between' && g.phase !== 'over') return 'the match rests between hands while the hand is not over';
  if (state.phase === 'playing' && state.toAct !== g.toAct) return `toAct ${state.toAct} is not the hand's ${g.toAct}`;
  if (state.phase === 'between' && ![0, 1].includes(state.toAct)) return `toAct ${state.toAct} while the match rests between hands (a seat is wanted)`;
  if (state.phase === 'over' && state.toAct !== null) return `toAct ${state.toAct} after the match is over`;
  if (state.handLog.length !== t.history.length) return `${state.handLog.length} hand log entries for ${t.history.length} hands`;
  if (state.handNo > 4) return `hand ${state.handNo + 1} is past the fifth hand`;
  const sittings = events.filter((e) => e.type === 'tournament-over').length;
  if (sittings > 1) return `${sittings} game ends in one action`;
  if (previous && state.handNo < previous.handNo) return `the hand number went back from ${previous.handNo} to ${state.handNo}`;
  if (previous && t.wins.some((w, s) => w < previous.match.wins[s])) return `a win went away: ${JSON.stringify(previous.match.wins)} -> ${JSON.stringify(t.wins)}`;
  return null;
}

/**
 * Cards that the viewer at `seat` must never see in any markup, report or log it may read: the other hand and the unused
 * cards. With nobody on show (seat -1, a cover up) every hand is hidden.
 */
export function hiddenCards(state, seat) {
  const g = state.match.game;
  const other = seat === 0 || seat === 1 ? g.hands[1 - seat] : [...g.hands[0], ...g.hands[1]];
  return [...other, ...g.unused];
}

/**
 * The table model's equality, ignoring the fields that exist only while a frame is on screen. The kit's ui-node board
 * walk uses it: after every action the last frame's board must equal ui.boardFromState(state).
 */
export { sameBoard } from '../src/ui/board.js';

/** True when the view-model carries only public information. This game's holds the live state, so false. */
export const VM_IS_PUBLIC = false;

/** Cards dealt to each seat (at the one player count, 2), and the deals in a whole game: first to 3 hands is 3 to 5 hands. */
export const handSize = () => DEFAULT_RULES.HAND_SIZE;
export const dealsRange = () => [DEFAULT_RULES.TOURNAMENT_WINS_NEEDED, DEFAULT_RULES.TOURNAMENT_MAX_GAMES];

/** The smoke harness: games per run, a livelock cap, and named combinations of switches (none: there are no switches). */
export const SMOKE = { games: 600, maxActions: 4000, combos: [] };

/** One Playtest switch the controller, stats and QA tests flip to prove the rules code, or null when the game has none. */
export const SWITCH = null;

/** What the log says when the lone human acts (the controller test names "You"). */
export const YOU_PATTERN = /^Trick \d+: You \(/;

/** A card id that is never a legal play (used to prove a refusal when nobody may act). */
export const NEVER_LEGAL = 'Z9';

/** A human decision other than "play a card" or Continue: none (the Gust of Wind switch rides on the card). */
export const humanStepNode = null;
/** The same for a browser page. */
export const humanStep = null;

/**
 * The stored names, as LITERALS (never read from the port: a test that reads the port cannot catch a moved key).
 * The kit's browser suites check the localStorage keys, the download file names, the JSON export's `game` field,
 * the bug-report file names and the analytics `game_name` against these. They must equal the port's `names`,
 * and none may equal a name its sister game stores under (they share one site, so a shared key would mix results).
 */
export const STORED_NAMES = {
  storeKey: 'escape-from-oz-stats-v1',
  archiveKey: 'escape-from-oz-bugreports-v1',
  exportPrefix: 'escape-from-oz',
  reportIdPrefix: 'escape-from-oz',
  analyticsName: 'escape-from-oz',
};

/**
 * The game's side of the publication sweep (tests/kit/qa/sweep.mjs; every field optional, all documented in that
 * file's header). This file is exempt from the game-specific word rules, because it is where the words live.
 */
const w = (...parts) => parts.join('');
const append = (file, text) => ({ file, apply: (t) => `${t}\n${text}\n` });
export const SWEEP = {
  // the build notes of the browser game, kept out of anything shipped
  internalDocs: ['oz-game-notes', 'retheme-v[0-9]'],
  // The words this game must never show: its sister game's own words (the hunter, the white whale, the open sea, the harpoons,
  // the doubloons, the book it is built on, the old title's slug), and everything from the 1939 film, the stage shows and the later
  // films. "four winds" in words is allowed: a suit is a wind in this game too. Matched in any case, as whole words, in every file that is published and in the page and UI sources the kit's ui-node
  // suite reads. The engine and its tests use the engine's own internal names and are skipped (skipPaths below); a line in the
  // game's own files that has to name an engine identifier carries the marker `engine name` (allowLines below).
  oldTitles: [
    '\\bahab\\b', '\\bwhales?\\b', '\\bwhaling\\b', '\\bwhaleboats?\\b', '\\bharpoons?\\b', '\\bdoubloons?\\b', '\\bmoby\\b', '\\bpequod\\b',
    '\\bmelville\\b', '\\bsea\\b', '\\bocean\\b', 'four-winds',
    // the film, the stage shows and the later films: none of it is in the public-domain book
    'ruby slippers?', 'red slippers?', 'rainbow', 'elphaba', 'galinda', 'fiyero', 'nessarose', '\\bthe wiz\\b', 'munchkinland', '\\btin man\\b',
    'flying monkeys?', 'surrender dorothy', 'return to oz', 'judy garland', 'green[- ]skinned',
  ],
  // The Python simulator's conformance recording is a data file larger than the usual limit, allowed on purpose.
  extraSizeAllow: ['tests/fixtures/python-conformance-whale-card.json'],
  // The engine, the bots and their tests were written against the Python simulator and cite its rule numbers (section signs) and
  // source files in their comments; those files are kept exactly as they were, so the rules that flag such a comment skip them.
  // They also use the engine's internal names for the roles, the balloon and the double move, so the retired-word rule skips them too.
  // The shared kit's tests (tests/kit/) are copied unchanged and three of their comments name the sister game as an example of a
  // kit feature, so the word rule skips that folder (the kit source holds the wording; a later kit version can reword it).
  skipPaths: [
    { rule: 'doc-section', path: '^(src/engine/|tests/rules\\.mjs$)' },
    { rule: 'internal-doc', path: '^(src/bots/(greedy|lookahead)\\.js|src/engine/whale-card\\.js|tests/bots\\.mjs|tests/fixtures/python-greedy-decisions\\.json)$' },
    { rule: 'old-title', path: '^(src/engine/|src/bots/|tests/(rules|conformance|modes|bots|sim|sim-check|sim-report|lib|smoke-game)\\.mjs$|tests/fixtures/|tests/kit/)' },
  ],
  allowLines: [{ rule: 'old-title', pattern: 'engine name' }],
  personalNames: [w('De', 'an')],
  allowCredit: [w('De', 'an Mor', 'ris')],
  /** Extra planted leaks for sweep-plant.mjs, same shape as the kit's; `control: true` must PASS. */
  plants: [
    { name: 'a personal name', rule: 'personal-name', ...append('README.md', `Thanks to ${w('De', 'an')}.`) },
    { name: 'control: the credit line may name its person', control: true, ...append('README.md', `Game design: ${w('De', 'an Mor', 'ris')}.`) },
    { name: 'a game internal document name', rule: 'internal-doc', ...append('src/ui/text.js', `// see ${w('oz-game-', 'notes')} notes`) },
    // the sister game's words, one planted in the page text, in a UI source, in the CSS and in the README
    { name: "the sister game's hunter in the UI text", rule: 'old-title', ...append('src/ui/text.js', `export const PLANT_1 = '${w('Ah', 'ab')} wins the trick';`) },
    { name: "the sister game's whale in the landing text", rule: 'old-title', ...append('src/ui/landing.js', `export const PLANT_2 = 'the ${w('wha', 'le')} moves';`) },
    { name: 'the open sea in the README', rule: 'old-title', ...append('README.md', `The balloon is on the ${w('op', 'en')} ${w('s', 'ea')}.`) },
    { name: 'a doubloon in the page', rule: 'old-title', apply: (t) => t.replace('</body>', `<p>One ${w('doub', 'loon')}</p></body>`), file: 'index.html' },
    { name: 'a harpoon in the CSS', rule: 'old-title', ...append('style.css', `/* ${w('harp', 'oon')} range */`) },
    { name: 'the old book in a UI source', rule: 'old-title', ...append('src/ui/components.js', `// after ${w('Mob', 'y-Dick')}`) },
    { name: 'a film word in the UI text', rule: 'old-title', ...append('src/ui/text.js', `export const PLANT_3 = '${w('ruby ', 'slippers')}';`) },
    { name: "the sister game's word in a bundled test of the page", rule: 'old-title', ...append('tests/ui-game.mjs', `// the ${w('wha', 'le')} slides`) },
    { name: 'control: an engine identifier on a marked line', control: true, ...append('src/game/words.js', `export const PLANT_OK = g => g.${w('wha', 'le')}; // engine name`) },
    { name: 'control: the engine files may use their own names', control: true, ...append('src/engine/describe.js', `// the ${w('wha', 'le')} ${w('Ah', 'ab')}`) },
  ],
};
