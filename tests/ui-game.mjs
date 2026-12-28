// ui-game.mjs - Node-level checks of what is Dorothy vs the Witch's own in its screens: trick sentences, move previews, the
// Gust of Wind card's wording and markup, the bodies of the hand-end and game-end frames, the setup page's extra fields (the
// role each seat plays, the match length), the rule book link and How to play, and the engine shell and bot wrappers
// the kit plays the game through (src/game/engine.js, src/game/bots.js).
// The page, the setup form, the cover, the end frames themselves, pass-and-play and the view-model rules are the kit's:
// tests/kit/ui-node.mjs.
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. Run: node tests/ui-game.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite, scenario, play } from './lib.mjs';
import { createController } from '../src/kit/controller.js';
import { makeVm } from '../src/kit/viewmodel.js';
import { trickSentence, trickHeadline, moveDir, gustCardCaption } from '../src/ui/text.js';
import { previewCard } from '../src/ui/preview.js';
import {
  gustCardHtml, gustToggleHtml, trickHtml, boardHtml, handHtml, ghostsHtml, tableHtml, handBoxHtml, sideHtml, dealEndPanel, rankTotalHtml, scorePadHtml, seatPanelHtml, statusHtml,
} from '../src/ui/components.js';
import { memory, resetMemory } from '../src/ui/effects.js';
import { boardFromState, buildFrames, sameBoard } from '../src/ui/board.js';
import {
  howToPlayHtml, RULEBOOK_VERSION, seatFieldsHtml, extraFieldsHtml, readExtras, syncExtras, extrasOf, SUB_LINE, STRIP, heroHtml,
} from '../src/ui/landing.js';
import { LEVELS, LEVEL_IDS } from '../src/game/levels.js';
import { boardArtId, builtInTable } from '../src/ui/assets.js';
import { RULEBOOK_URL, FOOTER_VERSION } from '../src/game-config.js';
import * as port from '../src/game/port.js';
import * as X from '../src/game/engine.js';
import { WITCH, DOROTHY, reasonText, gustSideOf, ozRules, modeLine, modeName, levelOfRules } from '../src/game/words.js';
import { SWEEP } from './game-support.mjs';
import { getBot as portBot, botLevels as portLevels } from '../src/game/bots.js';
import { getBot as rawBot } from '../src/bots/index.js';
import {
  applyAction, makeRng, rngPick, viewFor as rawView, getPlayBlockReason as rawBlock,
} from '../src/engine/index.js';

const { check, done } = suite('ui-game');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The scenario helper's option for the balloon's starting cell (it is the engine's own name for it). */
const balloonAt = (x, y) => ({ whale: { x, y } }); // engine name
/** Every word this game must never show (tests/game-support.mjs SWEEP.oldTitles). */
const FORBIDDEN = new RegExp(SWEEP.oldTitles.join('|'), 'i');

/** A kit state (shell) round a hand-built game, as far as the markup builders read it. */
function shell(g, { mode = 'single', phase } = {}) {
  const ph = phase || (g.phase === 'over' ? 'over' : 'playing');
  const match = { kind: 'tournament', rules: g.rules, game: g, gameNo: 1, wins: [0, 0], history: [], phase: ph, winnerSeat: null };
  return { kind: 'game', n: 2, phase: ph, toAct: ph === 'playing' ? g.toAct : null, hands: g.hands, mode, match, handLog: [], rules: g.rules, rulesCode: 'std', result: null };
}
/** A view-model, as far as the markup builders read it. */
function vmOf(g, o = {}) {
  const shown = o.shown === undefined ? null : o.shown;
  return {
    state: o.state || shell(g, o), names: ['Ann', 'Bob'], types: ['human', 'easy'], humanSeats: o.humanSeats || [0], me: shown === null ? 0 : shown, shown,
    hand: shown === null ? null : g.hands[shown], reasons: o.reasons || new Map(), hints: new Map(), myTurn: !!o.myTurn, canContinue: false,
    view: o.canBreach === undefined ? null : { canBreach: o.canBreach }, ui: { options: o.options || {}, selected: null, note: '' }, board: null, frame: null, log: [],
  };
}

// ---------- sentences ----------
{
  // Dorothy (seat 0) leads E9, the Witch (seat 1) follows E4: leader wins, balloon moves East.
  const g = scenario({ hands: [['E9', 'N1'], ['E4', 'S2']], leader: 0, roles: [DOROTHY, WITCH] });
  play(g, 'E9', 'E4');
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: leader wins', s === 'Dorothy led East 9, the Witch followed East 4: the leader wins, the balloon moves East.', s);
}
{
  const g = scenario({ hands: [['N2', 'E1'], ['N5', 'S2']], leader: 0, roles: [DOROTHY, WITCH] });
  play(g, 'N2', 'N5');
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: follower wins reverses', /the follower wins, the balloon moves South, the opposite of the led wind\.$/.test(s), s);
}
{
  const g = scenario({ hands: [['W6', 'E1'], ['S3', 'S2']], leader: 0, roles: [WITCH, DOROTHY] });
  play(g, 'W6', 'S3');
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: drift names the follower discard country', s === 'The Witch led West 6, Dorothy had no West and played South 3: the Witch wins, the balloon drifts South.', s);
  check('moveDir: drift uses the discarded country', moveDir(g.tricks[0]) === 'S');
}
{
  const g = scenario({ hands: [['E6', 'E1'], ['E2', 'E3']], leader: 0, ...balloonAt(6, 3), roles: [WITCH, DOROTHY] });
  play(g, 'E6', 'E2');
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: blocked step says it stays put', /pushed East but is at the edge, so it stays put\.$/.test(s), s);
}

// ---------- previews (the kit asks for them on a copy of the state, with the action a click would send) ----------
{
  // Follower preview equals what the engine then does, and never mutates the state.
  let followChecks = 0; let leadChecks = 0; let mutated = false; let mismatch = 0; let leadMismatch = 0; let gustPreviews = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const ctl = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], extras: { mode: 'single' }, seed, autoPlayForced: false });
    ctl.state.manualSeats = [0, 1]; // every decision is a real one here: nothing is played for a seat
    const rng = makeRng(`p${seed}`);
    while (ctl.state.phase === 'playing') {
      const game = ctl.state.match.game;
      const before = JSON.stringify(ctl.state);
      // every legal action: each card plain, and each card played with the Gust of Wind card while it is offered
      for (const action of X.getValidActions(ctl.state)) {
        const { card, breach } = action;
        const p = previewCard(JSON.parse(before), card, action);
        if (JSON.stringify(ctl.state) !== before) mutated = true;
        // what actually happens if that card is played (on a copy)
        const copy = JSON.parse(JSON.stringify(game));
        applyAction(copy, breach ? { type: 'play', card, breach: true } : { type: 'play', card });
        if (breach) gustPreviews++;
        if (game.phase === 'follow') {
          followChecks++;
          const t = copy.tricks[copy.tricks.length - 1];
          const ghost = p.ghosts[0];
          const dir = moveDir(t);
          const ok = dir ? (ghost && ghost.cell.x === t.to.x && ghost.cell.y === t.to.y && ghost.dir === dir) : p.ghosts.length === 0;
          if (!ok) mismatch++;
        } else {
          leadChecks++;
          // lead preview: for every legal reply the real outcome (if the reply follows suit) is one of the two ghosts
          for (const reply of copy.hands[1 - game.toAct].filter((c) => c[0] === card[0])) {
            const c2 = JSON.parse(JSON.stringify(copy));
            applyAction(c2, { type: 'play', card: reply }); // the leader's Gust of Wind card (if any) is already in play
            const t = c2.tricks[c2.tricks.length - 1];
            if (!p.ghosts.some((gh) => gh.cell.x === t.to.x && gh.cell.y === t.to.y)) leadMismatch++;
          }
        }
      }
      X.applyAction(ctl.state, rngPick(rng, X.getValidActions(ctl.state)));
      if (ctl.state.phase === 'between') X.applyAction(ctl.state, { type: 'continue' });
    }
  }
  check('preview: follower preview matches the engine result for every legal card', followChecks > 500 && mismatch === 0, `${followChecks} checks, ${mismatch} mismatches`);
  check('preview: leader preview ghosts cover every followed-suit outcome', leadChecks > 500 && leadMismatch === 0, `${leadChecks} checks, ${leadMismatch} mismatches`);
  check('preview: never mutates the state', !mutated);
  check('preview: the Gust of Wind card previews were checked as well (about half the actions)', gustPreviews > 200, `${gustPreviews}`);
}
{
  const g2 = scenario({ hands: [['N2', 'E1'], ['N5', 'S2']], leader: 0 });
  play(g2, 'N2');
  check('preview: following with an illegal card gives null', previewCard(shell(g2), 'S2') === null);
  check('preview: nothing at a hand\'s end or when the match is over', previewCard(shell(g2, { phase: 'between' }), 'N5') === null && previewCard(null, 'N5') === null);
  check('preview: the hint line is the preview\'s text, and none without a preview', port.ui.previewText({ text: 'x y z' }) === 'x y z' && port.ui.previewText(null) === '');
}

// ---------- the Gust of Wind card (rule book v7): wording, previews, markup ----------
// Seat 0 is the Witch and seat 1 is Dorothy in these scenarios.
const bre = (card) => ({ type: 'play', card, breach: true });
{
  // Dorothy leads E9 with the card, the Witch follows low: leader wins, East 2 steps.
  const g = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1 });
  applyAction(g, bre('E9')); applyAction(g, { type: 'play', card: 'E1' });
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: a Gust of Wind lead says so and gives the 2 steps', s === 'Dorothy led East 9 with the Gust of Wind card, the Witch followed East 1: the leader wins. Gust of Wind! The balloon moves 2 steps East.', s);
  check('headline: Gust of Wind! with the steps', trickHeadline(g.tricks[0]) === 'Leader wins. Gust of Wind! The balloon moves 2 steps East', trickHeadline(g.tricks[0]));
}
{
  // The Witch leads E5, Dorothy follows E9 with the card and wins: the opposite way, 2 steps.
  const g = scenario({ hands: [['E5', 'N1'], ['E9', 'N9']], leader: 0 });
  play(g, 'E5'); applyAction(g, bre('E9'));
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: a Gust of Wind follow that wins goes the opposite way, 2 steps', s === 'The Witch led East 5, Dorothy followed East 9 with the Gust of Wind card: the follower wins. Gust of Wind! The balloon moves 2 steps West, the opposite of the led wind.', s);
}
{
  // The Witch leads W5; Dorothy has no West, discards E9 with the card: drift, East 2 steps.
  const g = scenario({ hands: [['W5', 'N1'], ['E9', 'N9']], leader: 0 });
  play(g, 'W5'); applyAction(g, bre('E9'));
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: a drift with the Gust of Wind card drifts 2 steps', s === 'The Witch led West 5, Dorothy had no West and played East 9 with the Gust of Wind card: the Witch wins. Gust of Wind! The balloon drifts 2 steps East.', s);
}
{
  // On the rim: one step lands on the Deadly Desert and the walk stops there.
  const g = scenario({ hands: [['N1', 'E1'], ['N9', 'E9']], leader: 1, ...balloonAt(3, 1) });
  applyAction(g, bre('N9')); applyAction(g, { type: 'play', card: 'N1' });
  const s = trickSentence(g.tricks[0], g.roles);
  check('sentence: a Gust of Wind that reaches the Deadly Desert stops there', s === 'Dorothy led North 9 with the Gust of Wind card, the Witch followed North 1: the leader wins. Gust of Wind! The balloon moves 1 step North and stops on the Deadly Desert.', s);
  check('headline: a stop on the Deadly Desert', /Gust of Wind! The balloon moves 1 step North and stops on the Deadly Desert$/.test(trickHeadline(g.tricks[0])));
  const h = scenario({ hands: [['N1', 'E1'], ['N9', 'E9']], leader: 1, ...balloonAt(3, 0) });
  applyAction(h, bre('N9')); applyAction(h, { type: 'play', card: 'N1' });
  check('sentence: a Gust of Wind at the edge stays put (the card is still used)', /the leader wins\. Gust of Wind! The balloon is pushed North but is at the edge, so it stays put\.$/.test(trickSentence(h.tricks[0], h.roles)) && gustSideOf(h) === 'played');
  check('plain tricks keep the old wording', (() => { const p = scenario({ hands: [['E9', 'N1'], ['E4', 'S2']], leader: 0, roles: [DOROTHY, WITCH] }); play(p, 'E9', 'E4'); return !/Gust of Wind|card\./.test(trickSentence(p.tricks[0], p.roles)); })());
}
{
  // Previews with the card: engine geometry, both as follower and as leader.
  const g = scenario({ hands: [['E5', 'N1'], ['E9', 'N9']], leader: 0 });
  play(g, 'E5');
  const plainP = previewCard(shell(g), 'E9', { type: 'play', card: 'E9' });
  const p = previewCard(shell(g), 'E9', bre('E9'));
  check('preview (follow, Gust of Wind card): says so, names 2 steps, destination ghost first then the cell passed', /East 9 with the Gust of Wind card: you win, so the balloon moves 2 steps West/.test(p.text) && same(p.ghosts[0].cell, { x: 1, y: 3 }) && p.ghosts[0].mid !== true && p.ghosts[1].mid === true && same(p.ghosts[1].cell, { x: 2, y: 3 }), p.text);
  check('preview (follow): without the card nothing changes', !/Gust of Wind/.test(plainP.text) && plainP.ghosts.length === 1 && same(plainP.ghosts[0].cell, { x: 2, y: 3 }) && same(previewCard(shell(g), 'E9').ghosts, plainP.ghosts));
  const l = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1 });
  const lp = previewCard(shell(l), 'N9', bre('N9'));
  const cells = lp.ghosts.map((x) => `${x.cell.x},${x.cell.y}:${x.tone}${x.mid ? ':mid' : ''}`).sort().join(' ');
  check('preview (lead, Gust of Wind card): both outcomes as 2-step walks, middle cells marked', cells === '3,1:win 3,2:win:mid 3,4:lose:mid 3,5:lose' && /2 steps North/.test(lp.text) && /2 steps South/.test(lp.text) && /with the Gust of Wind card/.test(lp.text), cells);
  const edge = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1, ...balloonAt(3, 1) });
  const ep = previewCard(shell(edge), 'N9', bre('N9'));
  check('preview (lead, Gust of Wind card): a walk that stops on the Deadly Desert says so', /1 step North, stopping on the Deadly Desert/.test(ep.text), ep.text);
  const stay = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1, ...balloonAt(3, 0) });
  check('preview (lead, Gust of Wind card): a blocked walk stays at the edge', previewCard(shell(stay), 'N9', bre('N9')).ghosts.some((x) => x.stays && x.tone === 'win'));
  check('ghosts: markers for each cell, in the kit\'s preview layer', (ghostsHtml(lp.ghosts, 7).match(/class="ghost /g) || []).length === 4);
}
{
  // Markup of the card, the switch and the trick area, from real states.
  const g = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1 });
  resetMemory();
  const wait = gustCardHtml(vmOf(g, { shown: 1 }));
  check('card markup: both sides, the waiting side up, labelled', /data-side="waiting" data-to="waiting"/.test(wait) && /gust-card-wait/.test(wait) && /gust-card-played/.test(wait) && /Gust of Wind waits/.test(wait) && /aria-label="Gust of Wind card, waiting side up"/.test(wait));
  const tog = (o) => gustToggleHtml(vmOf(g, { shown: 1, myTurn: true, canBreach: true, ...o }));
  check('toggle: shown to Dorothy while the card waits, off by default, with the wording, as the kit\'s option button', (() => { const h = tog({}); return /data-action="option" data-option="gust"/.test(h) && /aria-pressed="false"/.test(h) && /Play Gust of Wind: this trick moves the balloon 2 steps/.test(h) && /aria-disabled="false"/.test(h) && />Off</.test(h); })());
  check('toggle: on state', /aria-pressed="true"/.test(tog({ options: { gust: true } })) && />On</.test(tog({ options: { gust: true } })));
  check('toggle: off Dorothy\'s turn it is shown but idle (and never on)', /aria-disabled="true"/.test(tog({ myTurn: false, canBreach: false })) && /aria-pressed="false"/.test(tog({ myTurn: false, canBreach: false, options: { gust: true } })));
  check('toggle: never for the Witch', gustToggleHtml(vmOf(g, { shown: 0, myTurn: true, canBreach: false })) === '' && gustToggleHtml(vmOf(g, {})) === '');
  // after the card is played: the played side, no toggle
  const used = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1 });
  applyAction(used, bre('E9')); applyAction(used, { type: 'play', card: 'E1' });
  check('toggle: gone once the card has been played', gustToggleHtml(vmOf(used, { shown: 1 })) === '');
  const vUsed = vmOf(used, { shown: 1 });
  Object.assign(memory, { state: vUsed.state, gameNo: 1, trickNo: 0, balloon: { x: 3, y: 3 }, card: 'waiting' });
  const flip = gustCardHtml(vUsed);
  check('card markup: after it is played the card turns from waiting to Gust of Wind, with the trick and steps', /data-side="waiting" data-to="played"/.test(flip) && /Gust of Wind!/.test(flip) && /Played on trick 1: the balloon moved 2 steps\./.test(flip), flip);
  resetMemory();
  check('card markup: no card when the game has none', gustCardHtml(vmOf(scenario({ hands: [['E1'], ['E9']], leader: 1, rules: { WHALE_CARD: false } }), {})) === '');
  const mid = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1 });
  applyAction(mid, bre('E9'));
  const trick = trickHtml(vmOf(mid, {}));
  check('trick area: a Gust of Wind lead shows the card and says so before the Witch answers', /Gust of Wind/.test(trick) && /gust-card-played/.test(trick) && /played <b>Gust of Wind<\/b>/.test(trick) && /moves the balloon 2 steps/.test(trick));
  applyAction(mid, { type: 'play', card: 'E1' });
  const done2 = trickHtml(vmOf(mid, {}));
  check('trick area: the finished Gust of Wind trick shows the card, two arrows and the steps', /trick--gust/.test(done2) && /East, 2 steps/.test(done2) && (done2.match(/class="trick__arrow"/g) || []).length === 2 && /Gust of Wind! The balloon moves 2 steps East/.test(done2));
  const board = boardHtml(mid, { trail: mid.tricks[mid.tricks.length - 1] });
  check('board: the two steps are numbered on the map', (board.match(/trail__step/g) || []).length === 2 && />1</.test(board) && />2</.test(board) && /trail__from/.test(board));
  check('board: no trail on the small end-of-game board or after a plain trick', !/trail/.test(boardHtml(mid, { trail: mid.tricks[0], mini: true })) && !/trail/.test(boardHtml(mid)));
  const live = scenario({ hands: [['E1', 'N1'], ['E9', 'N9']], leader: 1 });
  const hand = handHtml(vmOf(live, { shown: 1, myTurn: true, canBreach: true, options: { gust: true }, reasons: new Map([['E9', null], ['N9', null]]) }));
  check('hand: highlighted while the Gust of Wind card is switched on', /class="hand hand--gust"/.test(hand));
  check('hand: not highlighted with the switch off, or off Dorothy\'s turn', !/hand--gust/.test(handHtml(vmOf(live, { shown: 1, myTurn: true, canBreach: true, reasons: new Map([['E9', null], ['N9', null]]) }))) && !/hand--gust/.test(handHtml(vmOf(live, { shown: 1, myTurn: false, canBreach: false, options: { gust: true } }))));
  check('captions', gustCardCaption('waiting', null).title === 'Gust of Wind waits' && gustCardCaption('played', { n: 9, steps: 1 }).sub === 'Played on trick 9: the balloon moved 1 step.' && gustCardCaption('played', { n: 3, steps: 0 }).sub.includes('stayed put'));
}

// ---------- the screens from a real game (the kit's view-model): the regions and the bodies of the end frames ----------
{
  const ctl = createController({ seats: [{ type: 'human', name: 'Ann' }, { type: 'easy', name: 'Bob' }], extras: { roles: ['dorothy', 'witch'], mode: 'tournament' }, seed: 31, autoPlayForced: false });
  const vm = () => makeVm({ ctl, ui: { options: {}, selected: null, note: '', panels: {} }, board: boardFromState(ctl.state), log: [] });
  const v0 = vm();
  const table = tableHtml(v0);
  check('regions: the table holds the map, the legend and my seat; the click target is the map', /class="g-board area-centre"/.test(table) && /class="board"/.test(table) && /class="legend"/.test(table) && (table.match(/class="seat /g) || []).length === 1 && /seat--dorothy/.test(table));
  const box = handBoxHtml(v0);
  check('regions: the hand box has #preview, #note, the switch for Dorothy, and a card button for each of the 12 cards', /id="preview"/.test(box) && /id="note"/.test(box) && /data-option="gust"/.test(box) && (box.match(/data-action="play"/g) || []).length === 12 && /Your hand/.test(box));
  const side = sideHtml(v0);
  check('regions: the side column has the status, the score of a full game, the other seat, the trick and the log', /class="col col--side"/.test(side) && /g-status/.test(side) && /g-score/.test(side) && /g-opp/.test(side) && /g-trick/.test(side) && /g-log/.test(side) && /Hand 1 of up to 5/.test(side) && /First to 3 hands/.test(side));
  check('regions: the single hand has no score block', !/g-score/.test(sideHtml(makeVm({ ctl: createController({ seats: [{ type: 'human' }, { type: 'easy' }], extras: { mode: 'single' }, seed: 31 }), ui: { options: {}, selected: null, note: '', panels: {} }, board: null, log: [] }))));
  check('regions: no hand when none is shown (all bots): backs only', (() => {
    const b = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], seed: 3 });
    const v = makeVm({ ctl: b, ui: { options: {}, selected: null, note: '', panels: {} }, board: boardFromState(b.state), log: [] });
    return handBoxHtml(v) === '' && (tableHtml(v).match(/seat__backs/g) || []).length === 1 && (sideHtml(v).match(/seat__backs/g) || []).length === 1 && /thinking|Waiting/.test(seatPanelHtml(v, 0, { showBacks: true }));
  })());
  check('status: a lead is named, the trick count is 1 of 12', /Your turn: lead any card/.test(statusHtml(v0)) && /Trick 1<\/b><span>of 12/.test(statusHtml(v0)));
  const rng = makeRng('ui-game');
  let guard = 0; let panel = null; let hands = 0;
  while (!ctl.isFinished() && guard++ < 3000) {
    ctl.runBots();
    if (ctl.isDealEnd()) { panel = panel || dealEndPanel(vm()); hands++; ctl.play({ type: 'continue' }); } else if (ctl.isHumanTurn()) ctl.play(rngPick(rng, ctl.legalActions()));
  }
  check('hand-end frame: the kicker, the winner as the title, the map, the Gust of Wind line, both seats and the score, and the Next hand button', !!panel && /^Hand 1 over$/.test(panel.kicker) && /(You win the hand!|Bob wins the hand)/.test(panel.title) && /class="board board--mini"/.test(panel.html) && /Gust of Wind card:/.test(panel.html) && /class="score"/.test(panel.html) && (panel.html.match(/<em>/g) || []).length === 2 && panel.last === false && panel.button === 'Next hand');
  check('hand-end frame: none unless a hand is resting', dealEndPanel(vm()) === null);
  const pad = scorePadHtml(vm());
  check('game-end frame: the map, the last hand, the score and one line for every hand', /class="board board--mini"/.test(pad) && /Last hand:/.test(pad) && /class="score"/.test(pad) && (pad.match(/<li>Hand \d: /g) || []).length === ctl.state.handLog.length && hands === ctl.state.handLog.length - 1);
  check('game-end frame: the totals read as hands', rankTotalHtml(v0, { total: 3 }) === '<b>3</b> hands' && rankTotalHtml(v0, { total: 1 }) === '<b>1</b> hand');
  check('game-end frame: a single hand has no total in the ranking (the score pad says who won), a full game does', (() => {
    const single = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], extras: { mode: 'single' }, seed: 5 });
    return rankTotalHtml(makeVm({ ctl: single, ui: { options: {}, selected: null, note: '', panels: {} }, board: null, log: [] }), { total: 1 }) === '' && rankTotalHtml(v0, { total: 2 }) === '<b>2</b> hands';
  })());
  check('seat types read the same everywhere (badges, ranking, stats): Human, Easy bot, Medium bot, Hard bot', ['human', 'easy', 'medium', 'hard'].map((t) => port.ui.typeLabel(t)).join() === 'Human,Easy bot,Medium bot,Hard bot' && /Easy bot<\/span>/.test(seatPanelHtml(vm(), 1, { showBacks: true })) && /Human<\/span>/.test(seatPanelHtml(vm(), 0, { showBacks: true })));
  check('game-end frame: no tiebreak line (a game cannot be level)', port.ui.tiebreakText({}, ['a', 'b']) === '');
  const sg = createController({ seats: [{ type: 'human', name: 'Ann' }, { type: 'easy', name: 'Bob' }], extras: { mode: 'single' }, seed: 12, autoPlayForced: false });
  let g2 = 0; while (!sg.isFinished() && g2++ < 500) { sg.runBots(); if (sg.isHumanTurn()) sg.play(rngPick(rng, sg.legalActions())); }
  const sp = scorePadHtml(makeVm({ ctl: sg, ui: { options: {}, selected: null, note: '', panels: {} }, board: boardFromState(sg.state), log: [] }));
  check('game-end frame (single hand): who won and why, the map, the card line and the roles; no score block or history', /played (the Witch|Dorothy)\./.test(sp) && /class="board board--mini"/.test(sp) && /Gust of Wind card:/.test(sp) && !/class="score"/.test(sp) && !/end__history/.test(sp));
}

// ---------- the table model ----------
{
  const ctl = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], seed: 4 });
  const b = boardFromState(ctl.state);
  check('board: phase, hands, the balloon cell, the trick count, the hand number and the seat to act', b.phase === 'playing' && b.hands.length === 2 && b.hands[0].length === 12 && b.balloon.x === 3 && b.balloon.y === 3 && b.trickNo === 0 && b.gameNo === 1 && b.toAct === ctl.state.toAct);
  check('board: buildFrames gives one frame that holds for no time, showing the table as it now is', (() => { const f = buildFrames(b, [], ctl); return f.length === 1 && f[0].hold === 0 && sameBoard(f[0].board, boardFromState(ctl.state)); })());
  check('board: a completed trick gives its frame the trick written up, for the live region; other actions give none', (() => {
    const c = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], seed: 6, autoPlayForced: false });
    let withLog = 0; let without = 0; let ok = true;
    while (c.state.phase === 'playing') {
      c.stepBot();
      const f = buildFrames(boardFromState(c.state), c.lastEvents, c)[0];
      const won = c.lastEvents.some((e) => e.type === 'trick-won');
      const g = c.state.match.game;
      if (won) { withLog++; ok = ok && f.log === trickSentence(g.tricks[g.tricks.length - 1], g.roles); } else { without++; ok = ok && f.log === undefined; }
    }
    return ok && withLog === 12 && without >= 6;
  })());
  check('board: sameBoard tells two tables apart', !sameBoard(b, { ...b, trickNo: 1 }));
}

// ---------- the setup page's extras ----------
{
  const setup0 = { players: 2, seats: [], rules: {} };
  check('extras: the first page load (no extras yet) gives the defaults: Random and Random, the full game', same(extrasOf(setup0), { roles: ['random', 'random'], mode: 'tournament', level: 'beginner' }));
  check('extras: a saved setup with no level gets Beginner and keeps the rest; a saved level is kept', same(extrasOf({ ...setup0, extras: { roles: ['witch', 'dorothy'], mode: 'single' } }), { roles: ['witch', 'dorothy'], mode: 'single', level: 'beginner' }) && extrasOf({ ...setup0, extras: { level: 'advanced' } }).level === 'advanced');
  const s0 = seatFieldsHtml(0, setup0);
  check('extras: a seat\'s "Plays as" select has Random, The Witch and Dorothy, and Random is selected', /name="role0"/.test(s0) && /<option value="random" selected>Random/.test(s0) && /value="witch">The Witch/.test(s0) && /value="dorothy">Dorothy/.test(s0));
  check('extras: it follows what was read last (Play again and Change setup)', /<option value="dorothy" selected>/.test(seatFieldsHtml(1, { ...setup0, extras: { roles: ['witch', 'dorothy'], mode: 'single' } })));
  const m = extraFieldsHtml(setup0);
  check('extras: the mode is Full game (checked) or Single hand, with the old wording', /value="tournament" checked/.test(m) && /value="single"(?! checked)/.test(m) && /First to win 3 hands, about 30 minutes/.test(m) && /12 tricks, about ten minutes/.test(m) && /<legend>Length<\/legend>/.test(m));
  check('extras: the Mode choice is Beginner (checked), Regular, Advanced in that order, each with its line', /<legend>Mode<\/legend>/.test(m) && /value="beginner" checked[\s\S]*value="regular"(?! checked)[\s\S]*value="advanced"(?! checked)/.test(m) && LEVEL_IDS.every((id) => m.includes(modeLine(id))));
  check('extras: a chosen level is checked, and the single hand gives its tricks', (() => { const h = extraFieldsHtml({ ...setup0, extras: { level: 'advanced' } }); return /value="advanced" checked/.test(h) && /13 tricks, about ten minutes/.test(h); })());
  check('extras: single is checked when it was chosen', /value="single" checked/.test(extraFieldsHtml({ ...setup0, extras: { mode: 'single' } })));
  const sel = (value) => ({ value, selectedOptions: [], options: ['random', 'witch', 'dorothy'].map((v) => ({ value: v, disabled: false })) });
  const form = (r0, r1, mode, level) => ({ elements: { role0: sel(r0), role1: sel(r1) }, querySelector: (q) => (q.includes('name="mode"') && mode ? { value: mode } : (q.includes('name="level"') && level ? { value: level } : null)) });
  check('extras: readExtras reads the roles, the length and the level', same(readExtras(form('witch', 'dorothy', 'single', 'regular')), { roles: ['witch', 'dorothy'], mode: 'single', level: 'regular' }) && same(readExtras(form('', 'witch', null)), { roles: ['random', 'witch'], mode: 'tournament', level: 'beginner' }));
  check('extras: readExtras on a form without the fields gives the defaults and never throws', same(readExtras({ elements: {}, querySelector: () => null }), { roles: ['random', 'random'], mode: 'tournament', level: 'beginner' }));
  const f = form('witch', 'witch');
  f.elements.role0.selectedOptions = [{ disabled: false }]; f.elements.role1.selectedOptions = [{ disabled: true }];
  syncExtras(f);
  check('extras: a fixed role chosen on one seat is disabled on the other, and a clash goes back to Random', f.elements.role0.options.find((o) => o.value === 'witch').disabled === true && f.elements.role1.options.find((o) => o.value === 'witch').disabled === true && f.elements.role1.value === 'random');
  check('extras: syncExtras leaves a form without the fields alone', (() => { try { syncExtras({ elements: {} }); return true; } catch { return false; } })());
}

// ---------- the setup page's content ----------
{
  check('rule book link points at v11', RULEBOOK_URL === 'rules/escape-from-oz-rule-book-v11.pdf' && RULEBOOK_VERSION === 'v11' && port.identity.rulebookUrl === RULEBOOK_URL && FOOTER_VERSION === '© 2026 Dean Morris. All rights reserved. · Rule book v11 · Prototype art' && port.identity.footer === FOOTER_VERSION);
  const how = howToPlayHtml();
  check('how to play explains the Gust of Wind card and the first lead', /The Gust of Wind card/.test(how) && /2 steps/.test(how) && /Dorothy leads the first trick of every hand/.test(how) && /rule-book-v11\.pdf/.test(how) && /face down/.test(how) && /face up/.test(how) && !/—/.test(how));
  check('how to play keeps the rule book link as the kit counts it (data-action="rulebook")', /data-action="rulebook"/.test(how));
  const text = gustCardCaption('waiting', null).sub + gustCardCaption('played', { n: 2, steps: 2 }).sub;
  check('no em-dashes in the Gust of Wind card wording', !/—/.test(text));
  check('the hero: the kicker and the title, the sub-line and the strip', /Escape from Oz/.test(heroHtml()) && /Dorothy <span>vs the<\/span> Witch/.test(heroHtml()) && /Gust of Wind/.test(SUB_LINE) && STRIP.map((x) => `${x.value} ${x.label}`).join('|') === '2 Players|30 Minutes|10+ Ages');
  check('the port\'s names are this game\'s own', same(port.names, { storeKey: 'escape-from-oz-stats-v1', archiveKey: 'escape-from-oz-bugreports-v1', exportPrefix: 'escape-from-oz', reportIdPrefix: 'escape-from-oz', analyticsName: 'escape-from-oz' }));
}

// ---------- the three modes on the page ----------
{
  const blank = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const want = { beginner: ['3\u00d73', 'the two outer rings, 40 cells', 'Use all 36 cards', 'Deal 12 to each player and set the other 12 aside', '12 tricks a hand', 'numbered 1 to 9'], regular: ['5\u00d75', 'the outer ring, 24 cells', 'leaving 28 cards', 'Deal 12 to each player and set the other 4 aside', '12 tricks a hand', 'numbered 1 to 7'], advanced: ['5\u00d75', 'the outer ring, 24 cells', 'leaving 28 cards', 'Deal 13 to each player and set the other 2 aside', '13 tricks a hand', 'numbered 1 to 7'] };
  for (const id of LEVEL_IDS) {
    const { state } = X.startGame({ seed: 2, extras: { level: id, roles: ['dorothy', 'witch'] } });
    check(`${id}: the mode is read back from the shell's rules`, levelOfRules(state.rules) === id);
    const how = blank(howToPlayHtml(state.rules));
    check(`${id}: How to play gives this mode's zone, deal and tricks`, want[id].every((x) => how.includes(x)), want[id].filter((x) => !how.includes(x)).join(' | '));
    check(`${id}: How to play has the table of the three modes, no old wording and no word of the sister game`, /Three ways to play/.test(how) && /Beginner Regular Advanced/.test(how) && !/trick 12|Twelve|outer ring of Deadly/.test(how) && !FORBIDDEN.test(how));
    const ctl = createController({ seats: [{ type: 'human', name: 'Ann' }, { type: 'easy', name: 'Bob' }], extras: { level: id, mode: 'tournament', roles: ['dorothy', 'witch'] }, seed: 31, autoPlayForced: false });
    const vm = () => makeVm({ ctl, ui: { options: {}, selected: null, note: '', panels: {} }, board: boardFromState(ctl.state), log: [] });
    const v0 = vm();
    const table = tableHtml(v0);
    const zone = (table.match(/cell--reach/g) || []).length;
    check(`${id}: the status names the mode; the table has its map side and zone cells`, statusHtml(v0).includes(modeName(id)) && boardArtId(ctl.state.match.game.rules) === (id === 'beginner' ? 'board-3x3' : 'board-7x7') && zone === LEVELS[id].zoneSide ** 2);
    check(`${id}: ${LEVELS[id].handSize} cards in hand, trick 1 of ${LEVELS[id].tricks}`, (handBoxHtml(v0).match(/data-action="play"/g) || []).length === LEVELS[id].handSize && statusHtml(v0).includes(`<span>of ${LEVELS[id].tricks}</span>`) && /hand--long/.test(handBoxHtml(v0)) === (id === 'advanced'));
    const rng = makeRng(`m${id}`);
    let guard = 0;
    while (!ctl.isDealEnd() && !ctl.isFinished() && guard++ < 200) { ctl.runBots(); if (ctl.isHumanTurn()) ctl.play(rngPick(rng, ctl.legalActions())); }
    check(`${id}: the hand-end frame names the mode, after ${LEVELS[id].tricks} tricks`, dealEndPanel(vm()).html.includes(modeName(id)) && ctl.state.handLog[0].tricks.length === LEVELS[id].tricks);
  }
  check('modes: a game with no mode names none', modeName(null) === '' && !/status__mode|end__mode/.test(tableHtml(makeVm({ ctl: createController({ seats: [{ type: 'easy' }, { type: 'easy' }], seed: 3 }), ui: { options: {}, selected: null, note: '', panels: {} }, board: null, log: [] }))));
  check('modes: the new map is in the art table', builtInTable()['board-3x3'] === 'board/board-3x3.jpg');
}

// ---------- the engine shell the kit plays through ----------
{
  const { state, events } = X.startGame({ seed: 1, players: 2, extras: { roles: ['dorothy', 'witch'] } });
  check('shell: a game starts with a hand-start event, the roles, the first leader and handNo 0', events[0].type === 'game-started' && events[0].handNo === 0 && same(events[0].roles, [DOROTHY, WITCH]) && events[0].firstLeader === 0 && state.toAct === 0 && state.handNo === 0 && state.kind === 'game' && state.n === 2);
  check('shell: the kit-shaped fields follow the engine (hands, rules, trick count, result)', state.hands === state.match.game.hands && same(state.rules, ozRules(state.match.rules)) && state.trickNo === 0 && state.result === null && state.rulesCode === 'std' && state.mode === 'tournament');
  check('shell: Continue is refused mid-hand, with a reason, and nothing changes', (() => { const before = JSON.stringify(state); return X.getActionBlockReason(state, { type: 'continue' }) === 'The hand is not over yet.' && (() => { try { X.applyAction(state, { type: 'continue' }); return false; } catch { return JSON.stringify(state) === before; } })(); })());
  check('shell: a second player count is refused', (() => { try { X.startGame({ seed: 1, players: 3 }); return false; } catch (e) { return /two-player/.test(e.message); } })());
  const ctl = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], extras: { mode: 'tournament' }, seed: 17, autoPlayForced: false });
  let rested = null;
  while (!ctl.isDealEnd() && !ctl.isFinished()) ctl.stepBot();
  rested = ctl.state;
  check('shell: a hand rests in between, with one legal action (Continue), the next leader to act and the hand\'s view saying between', rested.phase === 'between' && same(X.getValidActions(rested), [{ type: 'continue' }]) && same(X.legalActionsFromView(X.viewFor(rested, 0)), [{ type: 'continue' }]) && X.viewFor(rested, 1).phase === 'between' && [0, 1].includes(rested.toAct) && rested.match.game.roles[1 - rested.toAct] !== undefined);
  check('shell: at the rest the next hand\'s leader is Dorothy of the next hand', (() => { const next = rested.match.game.roles.slice().reverse(); return next[rested.toAct] === DOROTHY; })());
  check('shell: a card is refused at the rest, with the engine\'s own words', /start the next hand first/.test(X.getPlayBlockReason(rested, rested.toAct, 'N1')));
  const ev = X.applyAction(rested, { type: 'continue' });
  check('shell: Continue deals the next hand: game-started first, handNo 1, roles swapped', ev[0].type === 'game-started' && ev[0].handNo === 1 && rested.handNo === 1 && rested.phase === 'playing' && rested.match.game.trickNo === 0);
  check('shell: every event carries its hand and the roles; a hand\'s end adds the hand log entry', (() => {
    const c = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], seed: 18 });
    const evs = [...c.startEvents]; c.subscribe(() => evs.push(...c.lastEvents)); c.runBots();
    return evs.every((e) => Number.isInteger(e.handNo) && Array.isArray(e.roles)) && c.state.handLog.length === c.state.match.history.length && c.state.handLog.every((h, i) => h.handNo === i && h.tricks.length === 12 && 'breachLead' in h);
  })());
  check('shell: the engine\'s own state is untouched by the shell (a plain tournament)', rawView(ctl.state.match, 0).series.gameNo === ctl.state.match.gameNo && ctl.state.match.kind === 'tournament');
}

// ---------- the bots the kit sees ----------
{
  check('bots: the three levels, all offered', same(portLevels().map((l) => `${l.id}:${l.offered}`), ['easy:true', 'medium:true', 'hard:true']));
  check('bots: Hard falls back to Medium when the Worker is blocked; the others have no fallback', portBot('hard').fallback === 'medium' && portBot('easy').fallback === undefined && portBot('medium').fallback === undefined);
  check('bots: an unknown level throws', (() => { try { portBot('nope'); return false; } catch { return true; } })());
  // mid-hand the wrapper is the real bot: same view, same rng, same answer
  let compared = 0; let differ = 0;
  for (const level of ['easy', 'medium', 'hard']) {
    for (let seed = 1; seed <= (level === 'hard' ? 3 : 12); seed++) {
      const c = createController({ seats: [{ type: level }, { type: level }], extras: { mode: 'single' }, seed, autoPlayForced: false });
      let guard = 0;
      while (!c.isFinished() && guard++ < 40) {
        const seat = c.state.toAct;
        const view = rawView(c.state.match, seat);
        const a1 = portBot(level).chooseAction(view, { s: 12345 + seed });
        const a2 = rawBot(level).chooseAction(view, { s: 12345 + seed });
        compared++;
        if (!same(a1, a2)) differ++;
        c.stepBot();
      }
    }
  }
  check('bots: mid-hand the wrapper gives exactly the real bot\'s decision', compared > 150 && differ === 0, `${compared} compared, ${differ} differ`);
  check('bots: at a hand\'s end every level answers Continue', ['easy', 'medium', 'hard'].every((l) => same(portBot(l).chooseAction({ phase: 'between', series: { phase: 'between' } }, { s: 1 }), { type: 'continue' })));
}

// ---------- the assets folder holds only what the manifest lists, and no file is named for the sister game ----------
{
  const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
  const files = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, e.name); if (e.isDirectory()) walk(full); else files.push(path.relative(ASSETS, full).split(path.sep).join('/')); } };
  walk(ASSETS);
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8')).assets.map((a) => a.file);
  // allowed besides the manifest's files: the manifest itself, the tab icon the kit looks for, and the served fonts with their licence
  const allowed = (f) => manifest.includes(f) || f === 'manifest.json' || f === 'favicon.png' || /^fonts\/[a-z0-9-]+\.(woff2|txt)$/.test(f);
  const unlisted = files.filter((f) => !allowed(f));
  check('assets: every file in assets/ is in the manifest (or is the manifest, favicon.png or a font)', files.length > 25 && unlisted.length === 0, unlisted.join(', '));
  check('assets: every file the manifest lists is there', manifest.every((f) => files.includes(f)), manifest.filter((f) => !files.includes(f)).join(', '));
  const SISTER = new RegExp(['ah' + 'ab', 'wha' + 'le', 'mo' + 'by', 'harp' + 'oon', 'doub' + 'loon'].join('|'), 'i'); // written in pieces so this file passes the word sweep
  const named = files.filter((f) => SISTER.test(f));
  check('assets: no file name carries a word of the sister game', named.length === 0, named.join(', '));
}

// ---------- the words: nothing of the sister game or the film reaches a player ----------
{
  // every sentence the engine can give as a reason, as this game words it
  const reasons = new Set();
  const engineReasons = new Set();
  for (let seed = 1; seed <= 14; seed++) {
    const c = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], extras: { mode: 'tournament' }, seed, autoPlayForced: false });
    let guard = 0;
    while (!c.isFinished() && guard++ < 400) {
      const s = c.state;
      for (const seat of [0, 1]) {
        if (s.phase === 'playing') {
          for (const card of [...s.match.game.hands[seat], 'N1', 'Z9']) {
            reasons.add(X.getPlayBlockReason(s, seat, card));
            engineReasons.add(rawReason(s, seat, card));
          }
          reasons.add(X.getActionBlockReason(s, { type: 'play', card: s.match.game.hands[seat][0], breach: true }));
        }
        reasons.add(X.getActionBlockReason(s, { type: 'continue' }));
      }
      c.stepBot();
    }
    reasons.add(X.getActionBlockReason(c.state, { type: 'continue' }));
    reasons.add(X.getPlayBlockReason(c.state, 0, 'N1'));
  }
  reasons.delete(null);
  const list = [...reasons].filter((r) => typeof r === 'string');
  check('reasons: the engine\'s sentences are many and varied', list.length >= 8, `${list.length}: ${list.join(' | ')}`);
  check('reasons: none comes back in the engine\'s own words', list.every((r) => !FORBIDDEN.test(r)), list.filter((r) => FORBIDDEN.test(r)).join(' | '));
  check('reasons: the roles and the card are named as Dorothy, the Witch and the Gust of Wind card', list.some((r) => /not your turn: (the Witch|Dorothy) (leads|follows)/.test(r)) && list.some((r) => /Only Dorothy has the Gust of Wind card/.test(r)) && list.some((r) => /already been played this hand/.test(r)), list.join(' | '));
  check('reasons: the engine itself still words them its own way (so this check can fail)', [...engineReasons].some((r) => typeof r === 'string' && FORBIDDEN.test(r)));
  check('reasons: reasonText leaves a plain sentence and a non-string alone', reasonText('You must follow East.') === 'You must follow East.' && reasonText(null) === null);

  // every log line and every screen of a whole game against a bot
  const ctl = createController({ seats: [{ type: 'human', name: 'Ann' }, { type: 'easy', name: 'Bob' }], extras: { roles: ['random', 'random'], mode: 'tournament' }, seed: 44, autoPlayForced: false });
  const vm = () => makeVm({ ctl, ui: { options: { gust: true }, selected: null, note: '', panels: {} }, board: boardFromState(ctl.state), log: [] });
  const rng = makeRng('words');
  const screens = [howToPlayHtml(), heroHtml(), SUB_LINE, extraFieldsHtml({ players: 2, seats: [], rules: {} }), seatFieldsHtml(0, { players: 2, seats: [], rules: {} }), JSON.stringify(STRIP)];
  let guard = 0;
  while (!ctl.isFinished() && guard++ < 3000) {
    ctl.runBots();
    const v = vm();
    screens.push(tableHtml(v), handBoxHtml(v), sideHtml(v));
    if (ctl.isDealEnd()) { screens.push(JSON.stringify(dealEndPanel(v))); ctl.play({ type: 'continue' }); } else if (ctl.isHumanTurn()) ctl.play(rngPick(rng, ctl.legalActions()));
  }
  const vEnd = vm();
  screens.push(scorePadHtml(vEnd), rankTotalHtml(vEnd, { total: 3 }), statusHtml(vEnd), seatPanelHtml(vEnd, 0, { showBacks: true }), seatPanelHtml(vEnd, 1, { showBacks: true }));
  const text = ctl.log.map((l) => l.text).join('\n');
  check('words: the log of a whole game, in this game\'s words', text.length > 500 && !FORBIDDEN.test(text) && /Dorothy|the Witch|The Witch/.test(text) && /the balloon/.test(text), (text.match(FORBIDDEN) || [''])[0]);
  const all = screens.join('\n');
  check('words: every screen of a whole game (table, hand, side, hand end, game end, setup, how to play) is clean', all.length > 5000 && !FORBIDDEN.test(all), (all.match(FORBIDDEN) || [''])[0]);
  check('words: the screens name the places and the card', /Deadly Desert/.test(all) && /the Witch's reach/.test(all) && /Gust of Wind/.test(all) && /Map of Oz/.test(all) && /role-witch/.test(all) && /role-dorothy/.test(all));
  check('words: the art ids are the Oz ones (no sister-game id is asked for)', Object.keys(port.art.builtIn()).every((id) => !FORBIDDEN.test(id)) && /balloon-token/.test(all));
}

done();

/** What the engine itself says, as a reference for the check above (it names its own roles and card). */
function rawReason(s, seat, card) { return rawBlock(s.match, seat, card); }
