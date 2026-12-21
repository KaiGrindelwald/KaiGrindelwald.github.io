// Controls guide: shown once on the first visit to the town, and any time from the ? button or the / key.
// It adapts to how you're playing (keys or touch) and explains every HUD button.
import { showModal } from './modal';

export function guideHtml(touch: boolean) {
  const k = (s: string) => `<kbd class="key">${s}</kbd>`;
  const rows: [string, string][] = touch
    ? [
        ['Walk', 'Touch the left half of the screen and drag'],
        ['Talk, read, open', `Tap ${k('A')}`],
        ['Close, back', `Tap ${k('B')}`],
        ['Enter a building', 'Walk into its door'],
      ]
    : [
        ['Walk', `${k('←')}${k('↑')}${k('↓')}${k('→')} or ${k('W')}${k('A')}${k('S')}${k('D')}; diagonals work`],
        ['Talk, read, open (A)', `${k('Z')}, ${k('Space')} or ${k('Enter')}`],
        ['Close, back (B)', `${k('X')}, ${k('Backspace')} or ${k('Esc')}`],
        ['Enter a building', 'Walk into its door'],
        ['Map', k('M')],
        ['This guide', k('/')],
        ['Plain portfolio', `${k('Esc')} when nothing is open`],
      ];
  return `<div class="detail guide">
    <div class="d-head"><h2>How to play</h2><span class="stack">Clock Gate Bay · ${touch ? 'touch' : 'keyboard'}</span></div>
    <p class="tag">This town is my portfolio. Every building holds part of my work; a prompt pops up over anything you can use.</p>
    <table class="keys">${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>
    <h3>Buttons at the top</h3>
    <table class="keys">
      <tr><th>Map</th><td>See the whole town and jump straight to any building.</td></tr>
      <tr><th>?</th><td>This guide.</td></tr>
      <tr><th>☀ Auto</th><td>Time of day. Auto follows the clock in India; tap to try golden hour or night.</td></tr>
      <tr><th>♪</th><td>Town radio on or off (only when there's music to play).</td></tr>
      <tr><th>Projectdex</th><td>How many projects you've opened. It's saved in this browser.</td></tr>
      <tr><th>I'm a recruiter</th><td>The same content as a normal one-page portfolio. The town is always one button away.</td></tr>
      <tr class="menu-row"><th>☰</th><td>On small screens the buttons above live in this menu.</td></tr>
    </table>
    <h3>Where things are</h3>
    <ul class="hl">
      <li>Lab: research, papers, and a world model you can walk inside.</li>
      <li>Arcade: every project is a cabinet. Home: resume and contact.</li>
      <li>Gallery: art. Radio: music. Lighthouse: what I'm working on now.</li>
      <li>The beach changes with the time of day. Some things only show up at night or in the evening.</li>
    </ul>
    <div class="links"><button class="btn solid" type="button" data-close>Got it</button><a class="btn" href="#/plain">Plain view</a></div>
  </div>`;
}

export function showGuide(touch: boolean, onClose?: () => void) {
  showModal(guideHtml(touch), { skin: 'game', label: 'How to play', onClose });
  document.querySelector('.modal [data-close]')?.addEventListener('click', () => document.querySelector<HTMLButtonElement>('.modal .close')?.click());
}
