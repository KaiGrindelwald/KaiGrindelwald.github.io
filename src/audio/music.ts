// Music, two ways, both driven by content/site.json -> music:
//  station: self-hosted files you have the rights to (your own, CC0/CC-BY, royalty-free). Plays as the
//           town radio once you switch it on; browsers only allow sound after a click or key press.
//  picks:   any song whose YouTube upload allows embedding, played in the Radio hut's jukebox.
//           YouTube needs the player visible (at least 200x200), so it plays inside the jukebox panel.
import { site, esc } from '../content';

type Track = { title: string; artist?: string; src: string; credit?: string; license?: string };
type Pick = { title: string; artist?: string; youtube: string };

const station: Track[] = site.music?.station || [];
const picks: Pick[] = site.music?.picks || [];
let audio: HTMLAudioElement | null = null;
let at = 0;
const listeners = new Set<(on: boolean) => void>();

export const hasStation = () => station.length > 0;
export const stationOn = () => !!audio && !audio.paused;

function next() {
  if (!audio) return;
  at = (at + 1) % station.length;
  audio.src = station[at].src;
  audio.play().catch(() => {});
}

export function setStation(on: boolean) {
  if (!hasStation()) return;
  if (on) {
    if (!audio) {
      audio = new Audio();
      audio.volume = 0.35;
      audio.addEventListener('ended', next);
      audio.src = station[at].src;
    }
    audio.play().catch(() => {});
  } else audio?.pause();
  localStorage.setItem('kb_sound', on ? '1' : '0');
  listeners.forEach((f) => f(on));
}
export const onStation = (f: (on: boolean) => void) => listeners.add(f);
export const toggleStation = () => setStation(!stationOn());

/** Resume the radio after the first user gesture if they left it on last visit. */
export function resumeOnGesture() {
  if (!hasStation() || localStorage.getItem('kb_sound') !== '1') return;
  const go = () => { setStation(true); off(); };
  const off = () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); };
  window.addEventListener('pointerdown', go, { once: true });
  window.addEventListener('keydown', go, { once: true });
}

export function jukeboxHtml() {
  const now = station[at];
  const stationPart = hasStation()
    ? `<p class="tag">Town radio: ${now ? `${esc(now.title)}${now.artist ? ' · ' + esc(now.artist) : ''}` : ''}</p>
       <div class="links"><button class="btn" type="button" data-radio>${stationOn() ? 'Turn the radio off' : 'Turn the radio on'}</button></div>
       ${station.some((t) => t.credit) ? `<p class="role">${station.map((t) => esc(t.credit || '')).filter(Boolean).join(' · ')}</p>` : ''}`
    : '';
  const picksPart = picks.length
    ? `<h3>Jukebox</h3><ul class="picks">${picks.map((p, i) => `<li><button class="btn" type="button" data-pick="${i}">▶ ${esc(p.title)}${p.artist ? ' · ' + esc(p.artist) : ''}</button></li>`).join('')}</ul>
       <div class="yt" hidden></div>`
    : '';
  const playlist = site.music?.playlist ? `<a class="btn" href="${esc(site.music.playlist)}" target="_blank" rel="noopener">Full playlist</a>` : '';
  const empty = !stationPart && !picksPart && !playlist;
  return `<div class="detail"><div class="d-head"><h2>Radio</h2><span class="stack">Jukebox</span></div>
    ${empty ? `<p class="tag">The station is quiet for now. The jukebox is being stocked.</p>` : `<p class="tag">${esc(site.music.note || '')}</p>`}
    ${stationPart}${picksPart}${playlist ? `<div class="links">${playlist}</div>` : ''}</div>`;
}

/** Wire up a rendered jukebox panel (in-game modal or plain view). */
export function bindJukebox(root: HTMLElement) {
  root.querySelector('[data-radio]')?.addEventListener('click', (e) => {
    toggleStation();
    (e.target as HTMLElement).textContent = stationOn() ? 'Turn the radio off' : 'Turn the radio on';
  });
  root.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => {
    const p = picks[Number(b.dataset.pick)];
    const box = root.querySelector('.yt') as HTMLElement;
    setStation(false);
    box.hidden = false;
    // youtube-nocookie: no tracking cookies until the visitor plays; allow=autoplay passes this click's activation on
    box.innerHTML = `<iframe width="356" height="200" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(p.youtube)}?autoplay=1&rel=0"
      title="${esc(p.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  }));
}
