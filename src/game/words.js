// words.js - every word the player reads about the two roles, the countries and the Gust of Wind card, and the one
// place that names the engine's own identifiers for them.
//
// The rules engine (src/engine/) and the bots (src/bots/) are the two-player duel this game shares with its sister game,
// and are used unchanged. They have their own internal names for the two roles, for the balloon's position and for the
// double move. Those names are internal: nothing a player reads, and nothing the game stores or sends, uses them. Every
// screen, every log line and every record goes through this file.
//
// A line that has to name an engine identifier carries the marker comment `engine name`, which the publication sweep
// (tests/game-support.mjs, SWEEP.allowLines) lets through. Any other line that mentions one fails the sweep.

import { ROLE_NAMES as ENGINE_ROLE_NAMES, SUIT_NAMES, cardName } from '../engine/index.js';
import { LEVELS, LEVEL_IDS } from './levels.js';

/** The engine's id for the Witch (the hunter) and for Dorothy (the escaper). */
export const WITCH = 'ahab'; // engine name
export const DOROTHY = 'whale'; // engine name
export const ROLES = [WITCH, DOROTHY];

/** The id the game stores, sends and uses in class names: 'witch' or 'dorothy'. */
export const ROLE_KEY = { [WITCH]: 'witch', [DOROTHY]: 'dorothy' };
export const roleKey = (role) => ROLE_KEY[role];
/** The setup page's role choice ('random' | 'witch' | 'dorothy') -> the engine's id; 'random' stays. */
export const ENGINE_ROLE_OF_KEY = { random: 'random', witch: WITCH, dorothy: DOROTHY };

/** "Witch" / "Dorothy": the bare label for a badge or a line of a table. */
export const ROLE_LABEL = { [WITCH]: 'Witch', [DOROTHY]: 'Dorothy' };
/** How a sentence names a role: "the Witch" / "Dorothy". */
export const ROLE_THE = { [WITCH]: 'the Witch', [DOROTHY]: 'Dorothy' };
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** A role at the start of a sentence: "The Witch" / "Dorothy". */
export const roleStart = (role) => cap(ROLE_THE[role]);

/** The countries (the suits), by the engine's suit letter. The rules name a suit by its direction: North, East, South, West. */
export const COUNTRY = { N: 'Gillikin', E: 'Munchkin', S: 'Quadling', W: 'Winkie' };
export const COUNTRY_COLOUR = { N: 'purple', E: 'blue', S: 'red', W: 'yellow' };
export const COUNTRY_SYMBOL = { N: 'star', E: 'silver shoe', S: 'sheaf of grain', W: 'umbrella' };
export const suitFull = (suit) => `${SUIT_NAMES[suit]}, the ${COUNTRY[suit]} country`;

/** Where the balloon is: the engine's game state (or a hand's history entry) holds it under its own name. */
export const balloonOf = (g) => g.whale; // engine name
/** The Gust of Wind card's side in the engine's game state: 'waiting' | 'played' | null (no card in this game). */
export const gustSideOf = (g) => (g.whaleCard === 'breach' ? 'played' : (g.whaleCard || null)); // engine name

/** What each role wants when the hand ends (kept short: a longer line costs the trick log a row at 1280 x 800). */
export const GOAL = {
  [WITCH]: 'wants the balloon in her reach at the end',
  [DOROTHY]: 'wants the balloon on the Deadly Desert at the end',
};

// ---------- the play modes: the words. Every number comes from src/game/levels.js. ----------

/** The inner zone and everything outside it. */
export const ZONE_WORD = "Witch's reach";
export const OUTSIDE_WORD = 'Deadly Desert';

/** "3×3". */
export const zoneSize = (info) => `${info.zoneSide}\u00d7${info.zoneSide}`;
/** The rings of the 7×7 map outside the zone: "the outer ring" or "the two outer rings". */
export const outsideRings = (info) => ((7 - info.zoneSide) / 2 === 2 ? 'the two outer rings' : 'the outer ring');

/** The setup page's line for each mode: who it is for and what changes. */
const MODE_LINES = {
  beginner: (m) => `Start here. All ${m.deckSize} cards, and the ${ZONE_WORD} is the middle ${zoneSize(m)}: ${outsideRings(m)} of the map are ${OUTSIDE_WORD}. ${m.tricks} tricks, with ${m.setAside} cards set aside unseen.`,
  regular: (m) => `For players who know the game. The 8s and 9s come out and the ${ZONE_WORD} is ${zoneSize(m)}: only ${outsideRings(m)} is ${OUTSIDE_WORD}. ${m.tricks} tricks, with ${m.setAside} cards set aside unseen, so you can work out more of the other hand.`,
  advanced: (m) => `For players who like to read the other hand. The same map and cards as Regular, but ${m.handSize} cards each: ${m.tricks} tricks, with only ${m.setAside} cards set aside unseen.`,
};
export const modeLine = (id) => MODE_LINES[id](LEVELS[id]);

/** "Beginner mode"; '' for a game started with no mode (the original rules). */
export const modeName = (id) => (LEVELS[id] ? `${LEVELS[id].name} mode` : '');

/** The mode whose rules these are (the shell's copy, under this game's names: state.rules), or null (no mode, or not a mode's). */
export function levelOfRules(rules) {
  if (!rules) return null;
  return LEVEL_IDS.find((id) => Object.entries(ozRules(LEVELS[id].rules)).every(([k, v]) => rules[k] === v)) || null;
}

// ---------- sentences the engine words for us, in this game's words ----------

/**
 * Translates one of the engine's block-reason sentences ("Why may I not play this?"). The engine's own reasons name its
 * roles and its card; these few substitutions are the whole list, and tests/ui-game.mjs asks the engine for every reason it
 * can give and checks that none comes back in the engine's words.
 */
export function reasonText(reason) {
  if (typeof reason !== 'string') return reason;
  const word = (s) => new RegExp(String.raw`\b${s}\b`, 'g');
  return reason
    .replace(word('Move Twice card'), 'Gust of Wind card')
    .replace(word(ENGINE_ROLE_NAMES[DOROTHY]), ROLE_THE[DOROTHY])
    .replace(word(ENGINE_ROLE_NAMES[WITCH]), ROLE_THE[WITCH]);
}

/**
 * One log line per event, or null for events not worth a line (the engine's describeEvent in this game's words).
 * @param {object} ev
 * @param {string[]} [names]  a label per seat (e.g. 'You', 'Easy bot')
 */
export function describeEvent(ev, names) {
  const who = (seat, role) => (names && names[seat] ? `${names[seat]} (${ROLE_THE[role]})` : roleStart(role));
  const verb = (subject, v) => (/^You\b/.test(subject) ? v.replace(/s$/, '') : v);
  const seatName = (seat) => (names && names[seat] ? names[seat] : `Seat ${seat + 1}`);
  const cell = (c) => `(${c.x}, ${c.y})`;
  switch (ev.type) {
    case 'card-played': {
      const s = who(ev.seat, ev.role);
      const withCard = ev.breach ? ` and ${verb(s, 'plays')} the Gust of Wind card` : '';
      return `Trick ${ev.trickNo}: ${s} ${verb(s, ev.asLeader ? 'leads' : 'plays')} ${cardName(ev.card)}${withCard}.`;
    }
    case 'trick-won': {
      const s = who(ev.winner, ev.winnerRole);
      return `${s} ${verb(s, 'wins')} trick ${ev.trickNo}${ev.followed ? '' : ' (the follower could not follow)'}.`;
    }
    case 'whale-moved': { // engine name
      if (ev.dirSuit === null) return 'The balloon does not move.';
      const dir = ev.reversed ? { N: 'South', E: 'West', S: 'North', W: 'East' }[ev.dirSuit] : SUIT_NAMES[ev.dirSuit];
      if (ev.breach) {
        const n = ev.steps;
        if (n === 0) return `Gust of Wind! The balloon is pushed ${dir} but is at the edge, so it stays at ${cell(ev.to)}.`;
        const why = n === 1 ? ' It stops on the Deadly Desert.' : '';
        return `Gust of Wind! The balloon moves ${n === 2 ? '2 steps' : '1 step'} ${dir} to ${cell(ev.to)}.${why}`;
      }
      if (ev.blocked) return `The balloon is pushed ${dir} but is at the edge, so it stays at ${cell(ev.to)}.`;
      return `The balloon moves ${dir} to ${cell(ev.to)}.`;
    }
    case 'game-over': {
      const r = ev.winnerRole === WITCH ? 'The Witch wins: the balloon ends in her reach.'
        : (ev.reason === 'escape' ? 'Dorothy escapes to the Deadly Desert and wins.' : 'Dorothy wins: the balloon ends on the Deadly Desert.');
      return names && names[ev.winnerSeat] ? `${r} (${names[ev.winnerSeat]})` : r;
    }
    case 'tournament-game-recorded':
      return `Hand ${ev.gameNo} goes to ${seatName(ev.winnerSeat)}. Score ${ev.wins[0]}-${ev.wins[1]}.`;
    case 'tournament-over': {
      const s = seatName(ev.winnerSeat);
      return `${s} ${verb(s, 'wins')} the game ${ev.wins[ev.winnerSeat]}-${ev.wins[1 - ev.winnerSeat]}.`;
    }
    case 'game-started': {
      const s = who(ev.firstLeader, ev.roles[ev.firstLeader]);
      return `Hand ${ev.gameNo}: ${who(0, ev.roles[0])} and ${who(1, ev.roles[1])}; ${s} ${verb(s, 'leads')} first.`;
    }
    default:
      return null;
  }
}

// ---------- what the game stores: the engine's rule names and end reasons, in this game's words ----------

/** The record's rule names. Keys are the engine's constants; each line carries the marker because it names one. */
const RULE_KEYS = {
  GRID_SIZE: 'grid_size', // engine name
  HARPOON_RADIUS: 'witch_reach_radius', // engine name
  OPEN_SEA: 'deadly_desert_area', // engine name
  MAX_RANK: 'max_rank', // engine name
  HAND_SIZE: 'hand_size', // engine name
  HANDS_PER_GAME: 'hands_per_game', // engine name
  VOID_RULE: 'void_rule', // engine name
  ESCAPE_CHECK: 'escape_check', // engine name
  LEAD_RESTRICTION: 'lead_restriction', // engine name
  FOLLOW_RULE: 'follow_rule', // engine name
  DISTANCE_METRIC: 'distance_metric', // engine name
  GUST: 'margin_gust', // engine name
  FIRST_LEADER: 'first_leader', // engine name
  WHALE_CARD: 'gust_card', // engine name
  WHALE_CARD_FROM_TRICK: 'gust_card_from_trick', // engine name
  WHALE_CARD_LEAD_MIN_P: 'gust_card_lead_min_p', // engine name
  TOURNAMENT_WINS_NEEDED: 'hands_to_win', // engine name
  TOURNAMENT_MAX_GAMES: 'max_hands', // engine name
  ROLES_SWAP_EACH_GAME: 'roles_swap_each_hand', // engine name
  FIRST_LEADER_GAME_1: 'first_leader_hand_1', // engine name
  FIRST_LEADER_AFTER: 'first_leader_after', // engine name
};
const ROLE_VALUE = { ahab: 'witch', whale: 'dorothy' }; // engine name

/** A rules object under this game's names, with the roles in its values as 'witch' / 'dorothy'. A name it does not know is dropped (it would be an engine name). */
export function ozRules(rules) {
  const out = {};
  for (const [k, v] of Object.entries(rules || {})) {
    if (RULE_KEYS[k]) out[RULE_KEYS[k]] = typeof v === 'string' && ROLE_VALUE[v] ? ROLE_VALUE[v] : v;
  }
  return out;
}

/** How a hand ended, as the record says it. */
const REASON = {
  'open-sea': 'deadly-desert', // engine name
  'harpoon-range': 'witch-reach', // engine name
  escape: 'escape',
  'outside-range': 'outside-reach', // engine name
};
export const ozReason = (reason) => (REASON[reason] !== undefined ? REASON[reason] : String(reason));
