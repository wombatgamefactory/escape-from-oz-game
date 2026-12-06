// text.js - the readable sentences of the UI. Pure: data in, strings out, so Node can test it.
//
// Nothing here decides a rule. It only words what the engine already decided: a completed
// trick record ({ leader, follower, lead, follow, followed, winner, dirSuit, reversed, blocked,
// breach, breachSeat, steps, stoppedOnRim }) from game.tricks. (`breach` is the engine's name for a Gust of Wind trick.)

import { SUIT_NAMES, OPPOSITE, cardName, cardSuit } from '../engine/index.js';
import { ROLE_THE, roleStart, cap } from '../game/words.js';

/** The country the balloon travelled (or was pushed) along, or null if it was not pushed. */
export function moveDir(trick) {
  if (!trick || !trick.dirSuit) return null;
  return trick.reversed ? OPPOSITE[trick.dirSuit] : trick.dirSuit;
}

/** "2 steps"-style count for a Gust of Wind trick. */
export const stepWord = (n) => (n === 1 ? '1 step' : `${n} steps`);

/**
 * How far and which way, as words: "East" for a plain step; for a Gust of Wind trick
 * "2 steps East", or "1 step East and stops on the Deadly Desert" when the walk ended early on the rim.
 */
export function goWords(trick, dirName) {
  if (!trick.breach) return dirName;
  const n = trick.steps;
  return `${stepWord(n)} ${dirName}${n === 1 && trick.stoppedOnRim ? ' and stops on the Deadly Desert' : ''}`;
}

/** "the balloon moves East" and its variants (opposite, drift, blocked at the edge, 2 steps). */
export function moveClause(trick) {
  const dir = moveDir(trick);
  if (!dir) return 'the balloon does not move';
  const name = SUIT_NAMES[dir];
  if (trick.blocked) return `the balloon is pushed ${name} but is at the edge, so it stays put`;
  const go = goWords(trick, name);
  if (!trick.followed) return `the balloon drifts ${go}`;
  return trick.reversed ? `the balloon moves ${go}, the opposite of the led country` : `the balloon moves ${go}`;
}

const withCard = (trick, seat) => (trick.breach && trick.breachSeat === seat ? ' with the Gust of Wind card' : '');

/**
 * One trick as a sentence, by role:
 * "Dorothy led East 9, the Witch followed East 4: the leader wins, the balloon moves East."
 * A Gust of Wind trick says so: "... the leader wins. Gust of Wind! The balloon moves 2 steps East."
 * @param {object} trick  a completed trick record
 * @param {string[]} roles  roles by seat
 */
export function trickSentence(trick, roles) {
  const L = roleStart(roles[trick.leader]);
  const F = ROLE_THE[roles[trick.follower]];
  const Lthe = ROLE_THE[roles[trick.leader]];
  const move = moveClause(trick);
  const tail = (who) => (trick.breach ? `${who}. Gust of Wind! ${cap(move)}.` : `${who}, ${move}.`);
  const led = `${L} led ${cardName(trick.lead)}${withCard(trick, trick.leader)}`;
  if (trick.followed) {
    const who = trick.winner === trick.leader ? 'the leader wins' : 'the follower wins';
    return `${led}, ${F} followed ${cardName(trick.follow)}${withCard(trick, trick.follower)}: ${tail(who)}`;
  }
  const country = SUIT_NAMES[cardSuit(trick.lead)];
  return `${led}, ${F} had no ${country} and played ${cardName(trick.follow)}${withCard(trick, trick.follower)}: ${tail(`${Lthe} wins`)}`;
}

/** A short form for the trick area: "Leader wins - the balloon moves East". */
export function trickHeadline(trick) {
  const dir = moveDir(trick);
  const who = trick.followed ? (trick.winner === trick.leader ? 'Leader wins' : 'Follower wins') : 'Drift: leader wins';
  if (!dir) return who;
  const name = SUIT_NAMES[dir];
  if (trick.breach) {
    if (trick.blocked) return `${who}. Gust of Wind! The balloon is pushed ${name} but stays (edge)`;
    return `${who}. Gust of Wind! The balloon ${trick.followed ? 'moves' : 'drifts'} ${goWords(trick, name)}`;
  }
  if (trick.blocked) return `${who}, balloon pushed ${name} but stays (edge)`;
  return `${who}, the balloon ${trick.followed ? 'moves' : 'drifts'} ${name}`;
}

/**
 * The phrase for "if you play this card" when following; `t` is the trick the engine would record.
 * With the Gust of Wind card (t.breach) it says so and gives the steps.
 */
export function followPreviewText(t, followCard) {
  const name = cardName(followCard);
  const dir = moveDir(t);
  const dirName = dir ? SUIT_NAMES[dir] : '';
  const go = goWords(t, dirName);
  const card = t.breach ? `${name}${t.breachSeat === t.follower ? ' with the Gust of Wind card' : ' (the Gust of Wind card is in play)'}` : name;
  if (!t.followed) {
    if (t.blocked) return `${card}: you cannot follow, so the leader wins. Your country would push the balloon ${dirName}, but it is at the edge and stays put.`;
    return `${card}: you cannot follow, so the leader wins and the balloon drifts ${go}, the country of your card.`;
  }
  if (t.blocked) return `${card}: ${t.winner === t.leader ? 'the leader wins' : 'you win'}. The balloon would be pushed ${dirName} but is at the edge, so it stays put.`;
  if (t.winner === t.leader) return `${card}: the leader wins, so the balloon moves ${go}.`;
  return `${card}: you win, so the balloon moves ${go}, the opposite of the led country.`;
}

/** The phrase for "if you lead this card"; `winCell` / `loseCell` are the engine's outcome cells for the balloon. */
export function leadPreviewText(card, balloon, winCell, loseCell) {
  const suit = cardSuit(card);
  const fwd = SUIT_NAMES[suit];
  const back = SUIT_NAMES[OPPOSITE[suit]];
  const same = (a, b) => a.x === b.x && a.y === b.y;
  const winTxt = same(winCell, balloon) ? `${fwd} (stays: edge)` : fwd;
  const loseTxt = same(loseCell, balloon) ? `${back} (stays: edge)` : back;
  return `Lead ${cardName(card)}: if ${fwd} is followed, the higher card wins. You win: the balloon goes ${winTxt}. They win: ${loseTxt}. If they hold no ${fwd}, their discard steers instead.`;
}

/** One walk of a Gust of Wind lead preview, as words ("2 steps North", "stays: edge"). `w` is the engine's walk result. */
function walkWords(w) {
  const name = SUIT_NAMES[w.dir];
  if (!w.path.length) return `${name} (stays: edge)`;
  if (w.path.length === 1 && w.stoppedOnRim) return `1 step ${name}, stopping on the Deadly Desert`;
  return `${stepWord(w.path.length)} ${name}`;
}

/** "If you lead this card with the Gust of Wind card"; `winWalk` / `loseWalk` are the engine's 2-step walks. */
export function leadBreachPreviewText(card, winWalk, loseWalk) {
  const fwd = SUIT_NAMES[cardSuit(card)];
  return `Lead ${cardName(card)} with the Gust of Wind card: if ${fwd} is followed, the higher card wins. You win: the balloon goes ${walkWords(winWalk)}. They win: ${walkWords(loseWalk)}. If they hold no ${fwd}, their discard steers instead, also with the Gust of Wind card.`;
}

// ---------- the Gust of Wind card itself ----------

export const GUST_CARD_RULE = 'Once a hand, Dorothy may play the Gust of Wind card together with any card, leading or following. That trick moves the balloon 2 steps instead of 1.';

/** Caption and small print for the Gust of Wind card as it stands: side 'waiting' | 'played'; `trick` = the trick it was played on (or null). */
export function gustCardCaption(side, trick) {
  if (side === 'played') {
    const moved = trick ? (trick.steps === 0 ? 'the balloon was at the edge and stayed put' : `the balloon moved ${stepWord(trick.steps)}`) : 'the balloon moved 2 steps';
    return { title: 'Gust of Wind!', sub: trick ? `Played on trick ${trick.n}: ${moved}.` : 'Played this hand.' };
  }
  return { title: 'Gust of Wind waits', sub: 'Face down. Play it with a card, once a hand: that trick moves the balloon 2 steps.' };
}
