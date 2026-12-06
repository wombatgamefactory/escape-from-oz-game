// landing.js - what is Dorothy vs the Witch's own on the setup page: the hero, the sub-line, the at-a-glance strip,
// How to play (on the page and in the dialog), and the fields the kit's setup form has no place for: which role each
// seat plays and whether to play a full game or a single hand. The page and the form are src/kit/landing.js.
// Pure string builders plus two small form helpers.

import { assetUrl, img } from './assets.js';
import { esc, arrowImg, suitGlyph } from './components.js';
import { RULEBOOK_URL } from '../game-config.js';

export { RULEBOOK_URL };
export const RULEBOOK_VERSION = (/-(v\d+)\.pdf$/.exec(RULEBOOK_URL) || [])[1] || '';

const ICON_PLAYERS = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="13" cy="12" r="6" fill="#EDBE74"/><path d="M3 34c0-7 4.5-12 10-12s10 5 10 12z" fill="#EDBE74"/><circle cx="28" cy="12" r="6" fill="#D9622B"/><path d="M18 34c0-7 4.5-12 10-12s10 5 10 12z" fill="#D9622B"/></svg>';
const ICON_TIME = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="#EDBE74" stroke-width="3"/><path d="M20 10v10l7 4" stroke="#D9622B" stroke-width="3.2" stroke-linecap="round" fill="none"/></svg>';
const ICON_AGE = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="5" width="20" height="28" rx="3" fill="#EDBE74" transform="rotate(-10 17 19)"/><rect x="14" y="8" width="20" height="28" rx="3" fill="#D9622B" stroke="#5A2E1E" stroke-width="1.5" transform="rotate(8 24 22)"/></svg>';

// ---------- How to play ----------

export function howToPlayHtml() {
  const country = (s, label, people) => `<li>${suitGlyph(s, 'how__glyph')}${arrowImg(s, 'how__arrow')}<span><b>${label}</b> <small>${people}</small></span></li>`;
  return `<div class="how">
    <p class="how__lead">Twelve tricks. One balloon. Every trick moves the balloon one step across the map of Oz.</p>
    <ol class="how__steps">
      <li><h3>Lead</h3><p>The leader plays any card. Its country is the <b>led country</b>: it picks the line the balloon moves along. Dorothy leads the first trick of every hand.</p>
        <ul class="how__winds" aria-label="The four countries">${country('N', 'North, up', 'Gillikins, purple star')}${country('E', 'East, right', 'Munchkins, blue silver shoe')}${country('S', 'South, down', 'Quadlings, red sheaf of grain')}${country('W', 'West, left', 'Winkies, yellow umbrella')}</ul></li>
      <li><h3>Follow</h3><p>The other player must play the led country if they can. The higher card wins. If they have none, they play any card and the <b>leader wins</b>. There are no trumps.</p></li>
      <li><h3>Move the balloon</h3>
        <table class="how__table"><thead><tr><th scope="col">What happened</th><th scope="col">The balloon moves</th></tr></thead><tbody>
          <tr><td>The leader won (the follower followed)</td><td><b>With</b> the led country</td></tr>
          <tr><td>The follower won</td><td>The <b>opposite</b> way to the led country</td></tr>
          <tr><td>Drift: the follower could not follow</td><td>The way of the country the follower <b>discarded</b></td></tr>
        </tbody></table>
        <p class="how__note">One step only (two with the Gust of Wind card, below). If a step would leave the map, the balloon stays put. The winner leads next.</p></li>
      <li><h3>Drift</h3><p>When you cannot follow you lose the trick, but you steer: the balloon goes the way of the country on the card you throw. Sometimes the best card to lose is the one that points the right way.</p></li>
      <li><h3>The Gust of Wind card</h3><p>Dorothy takes the Gust of Wind card face down at the start of each hand. Once a hand, she may play it with a card, leading or following, and turn it face up. That trick moves the balloon <b>2 steps</b> instead of 1, the way the trick sends it. (Here, switch <b>Gust of Wind</b> on, then play your card.) If the Witch wins the trick, the balloon moves 2 steps her way. If Dorothy leads with it, the Witch sees it before she plays.</p>
        <p class="how__note">Each step obeys the edge rule, and a Gust of Wind trick stops as soon as a step lands on the Deadly Desert. The card stays face up and cannot be played again this hand. The Witch has no such card.</p></li>
      <li><h3>Home or caught</h3><p>Only the balloon's cell after trick 12 counts. Inside the inner 5&times;5, <b>the Witch's reach</b>, the Witch wins the hand. On the outer ring of <b>Deadly Desert</b>, Dorothy wins the hand. The balloon can touch the Deadly Desert earlier and be pulled back.</p></li>
    </ol>
    <p class="how__tournament"><b>Winning the game:</b> take an emerald for each hand you win. The first to <b>3 emeralds</b> wins the game, in three to five hands. Roles swap after every hand, and the Gust of Wind card passes to the new Dorothy face down.</p>
    <p class="how__link"><a href="${RULEBOOK_URL}" target="_blank" rel="noopener" data-action="rulebook">Read the full rule book (PDF)</a></p>
  </div>`;
}


export const SUB_LINE = 'A two-player trick-taking duel on a map of Oz. Lead and win, the balloon goes forward. Lead and lose, it goes backwards. And once a hand, Dorothy can play the Gust of Wind card.';

export const STRIP = [
  { icon: ICON_PLAYERS, value: '2', label: 'Players' },
  { icon: ICON_TIME, value: '30', label: 'Minutes' },
  { icon: ICON_AGE, value: '10+', label: 'Ages' },
];

// ---------- the hero ----------

/** The hero art, then the kicker and the title (the kit adds the hook and the sub-line below). */
export function heroHtml() {
  const wide = assetUrl('hero-wide');
  const source = wide ? `<source media="(min-width: 760px)" srcset="${wide}">` : '';
  const fallback = img('hero-square', { alt: "Dorothy and Toto ride the Wizard's green balloon over the Emerald City while the Wicked Witch of the West points her umbrella and her Winged Monkeys give chase.", cls: 'hero__img', label: 'Dorothy vs the Witch' });
  return `<div class="hero__art"><picture>${source}${fallback}</picture></div>
      <div class="hero__text hero__text--title">
        <p class="hero__kicker">Escape from Oz</p>
        <p class="hero__title">Dorothy <span>vs the</span> Witch</p>
      </div>`;
}

// ---------- the setup fields the kit's form has no place for (kit 2.1 setup extras) ----------

const ROLE_CHOICES = [['random', 'Random'], ['witch', 'The Witch'], ['dorothy', 'Dorothy']];
const MODES = ['tournament', 'single'];

/** The roles and the mode a setup holds: undefined extras (the first page load) give the defaults. */
export function extrasOf(setup) {
  const e = (setup && setup.extras) || {};
  return {
    roles: Array.isArray(e.roles) && e.roles.length === 2 ? e.roles : ['random', 'random'],
    mode: MODES.includes(e.mode) ? e.mode : 'tournament', // the full game (rule book v10): first to 3 hands
  };
}

/** "Plays as" for one seat, inside the seat's fieldset. */
export function seatFieldsHtml(i, setup) {
  const role = extrasOf(setup).roles[i];
  const opts = ROLE_CHOICES.map(([v, l]) => `<option value="${v}"${v === role ? ' selected' : ''}>${l}</option>`).join('');
  return `<label class="field"><span>Plays as</span><select name="role${i}">${opts}</select></label>`;
}

/** The match length, after the seats. */
export function extraFieldsHtml(setup) {
  const { mode } = extrasOf(setup);
  return `<fieldset class="modeform">
          <legend>Mode</legend>
          <label class="radio"><input type="radio" name="mode" value="tournament"${mode === 'tournament' ? ' checked' : ''}> <span><b>Full game</b> First to win 3 hands, about 30 minutes. Roles swap after every hand.</span></label>
          <label class="radio"><input type="radio" name="mode" value="single"${mode === 'single' ? ' checked' : ''}> <span><b>Single hand</b> Twelve tricks, about ten minutes.</span></label>
        </fieldset>`;
}

/** Reads the fields into the setup's extras (plain JSON). A form without them gives the defaults. */
export function readExtras(form) {
  const v = (n) => (form.elements && form.elements[n] ? form.elements[n].value : '');
  const checked = form.querySelector ? form.querySelector('input[name="mode"]:checked') : null;
  return {
    roles: [v('role0') || 'random', v('role1') || 'random'],
    mode: checked && MODES.includes(checked.value) ? checked.value : 'tournament',
  };
}

/**
 * Keeps the role selects honest (no two fixed seats on the same role): a role chosen on one
 * seat is disabled on the other, and a clash is reset to Random.
 */
export function syncExtras(form) {
  const roles = [form.elements && form.elements.role0, form.elements && form.elements.role1];
  if (!roles[0] || !roles[1]) return;
  roles.forEach((sel, i) => {
    const other = roles[1 - i];
    for (const opt of sel.options) opt.disabled = opt.value !== 'random' && opt.value === other.value;
    if (sel.selectedOptions[0] && sel.selectedOptions[0].disabled) sel.value = 'random';
  });
}
