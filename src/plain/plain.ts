import { projects, site, esc, fmt, projectBySlug } from '../content';
import { projectCard, projectDetail } from '../ui/project';
import { showModal } from '../ui/modal';
import { jukeboxHtml, bindJukebox, hasStation, stationOn, onStation } from '../audio/music';

const JUKEBOX = `<svg viewBox="0 0 16 22" width="64" height="88" shape-rendering="crispEdges" role="img" aria-label="Pixel jukebox">
  <rect x="4" y="0" width="8" height="1" fill="#2b2236"/><rect x="2" y="1" width="12" height="21" fill="#2b2236"/>
  <rect x="5" y="1" width="6" height="1" fill="#a86c44"/><rect x="3" y="2" width="10" height="18" fill="#a86c44"/>
  <rect x="3" y="2" width="1" height="18" fill="#d29a62"/><rect class="jb-glow" x="5" y="3" width="6" height="5" fill="#523493"/>
  <rect x="6" y="4" width="4" height="3" fill="#2b2236"/><rect x="7" y="5" width="2" height="1" fill="#ffd84a"/>
  <rect class="jb-band" x="3" y="9" width="10" height="1" fill="#7a4a30"/><rect x="5" y="11" width="6" height="7" fill="#4e2e22"/>
  <rect x="5" y="12" width="6" height="1" fill="#7a4a30"/><rect x="5" y="14" width="6" height="1" fill="#7a4a30"/>
  <rect x="5" y="16" width="6" height="1" fill="#7a4a30"/><rect x="3" y="20" width="10" height="1" fill="#4e2e22"/></svg>`;
const NOTE = (dx: number, delay: number, c: string) =>
  `<svg class="note" viewBox="0 0 6 8" width="15" height="20" shape-rendering="crispEdges" aria-hidden="true" style="left:24px;--dx:${dx}px;animation-delay:${delay}s;color:var(${c})"><path d="M3 0h3v2h-2v5h-1zM0 5h3v3h-3z" fill="currentColor"/></svg>`;

export function renderPlain(root: HTMLElement, opts: { canPlay: boolean; onPlay: () => void }) {
  const light = localStorage.getItem('kb_theme') ? localStorage.getItem('kb_theme') === 'light' : matchMedia('(prefers-color-scheme: light)').matches;
  const motes = Array.from({ length: 18 }, (_, i) => {
    const r = (n: number) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
    const s = r(3) < 0.7 ? 3 : 4;
    return `<div class="mote" style="left:${(r(1) * 100).toFixed(1)}%;top:${(r(2) * 100).toFixed(1)}%;width:${s}px;height:${s}px;animation-delay:${(-r(4) * 12).toFixed(1)}s;animation-duration:${(9 + r(5) * 8).toFixed(1)}s"></div>`;
  }).join('');
  const research = site.research.map((r: any) => {
    const l = r.links || {};
    const link = l.paper ? `<a href="${esc(l.paper)}" target="_blank" rel="noopener">paper</a>` : l.demo ? `<a href="${esc(l.demo)}" data-play>▶ play the demo</a>` : '';
    return `<div class="row"><div class="t">${fmt(r.title)}</div><div class="v">${fmt(r.venue)}${link ? ' · ' + link : ''}</div></div>`;
  }).join('');
  const art = site.art.map((a: any, i: number) => a.src
    ? `<figure class="art"><img src="${esc(a.src)}" alt="${esc(a.title)}" loading="lazy"><figcaption>${fmt(a.caption || a.title)}</figcaption></figure>`
    : `<div class="art slot" data-i="${i}">${esc(a.title)}</div>`).join('');

  root.innerHTML = `<div class="pv ${light ? 'light' : 'dark'}">
    <div class="motes" aria-hidden="true">${motes}</div>
    <main class="wrap">
      <header class="top">
        <div class="who">
          <img class="hero" src="/assets/hero.png" width="56" height="70" alt="">
          <div><h1>${esc(site.name)}</h1><p class="sub">${fmt(site.headline)}</p></div>
        </div>
        <nav>
          <a class="btn" href="${esc(site.links.github)}" target="_blank" rel="noopener">GitHub</a>
          <a class="btn" href="${esc(site.links.resume)}" target="_blank" rel="noopener">Resume PDF</a>
          ${site.links.email.startsWith('[') ? `<span class="btn ghost">${fmt(site.links.email)}</span>` : `<a class="btn" href="mailto:${esc(site.links.email)}">Email</a>`}
          <button class="btn theme" type="button"></button>
          ${opts.canPlay ? `<button class="btn solid pixel" type="button" data-play>▶ Back to the town</button>` : ''}
        </nav>
      </header>
      <section><h2>Research</h2><div class="list">${research}</div></section>
      <section><h2>Projects <span class="count">${projects.length}</span></h2><div class="grid">${projects.map(projectCard).join('')}</div></section>
      <section><h2>Art and visualisations</h2><div class="arts">${art}</div></section>
      <section class="two">
        <div><h2>Experience</h2><ul class="exp">${site.experience.map((e: string) => `<li>${fmt(e)}</li>`).join('')}</ul></div>
        <div><h2>Music</h2>
          <div class="jukebox"><div class="jb">${JUKEBOX}<div class="notes"></div></div></div>
          <div class="music">${jukeboxHtml()}</div></div>
      </section>
      <footer>This page and the town share one content file, so they never drift.${opts.canPlay ? ' Press ▶ or Enter to go back into the game.' : ''}</footer>
    </main></div>`;

  const pv = root.querySelector('.pv') as HTMLElement;
  const themeBtn = root.querySelector('.theme') as HTMLButtonElement;
  const setTheme = (l: boolean) => {
    pv.classList.toggle('light', l);
    pv.classList.toggle('dark', !l);
    themeBtn.textContent = l ? '☾ Dark mode' : '☀ Light mode';
    localStorage.setItem('kb_theme', l ? 'light' : 'dark');
  };
  setTheme(pv.classList.contains('light'));
  themeBtn.addEventListener('click', () => setTheme(!pv.classList.contains('light')));
  root.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); opts.onPlay(); }));
  root.querySelector('.grid')!.addEventListener('click', (e) => {
    const s = (e.target as HTMLElement).closest<HTMLElement>('[data-open]')?.dataset.open;
    if (s) openProject(s);
  });
  const music = root.querySelector('.music') as HTMLElement;
  music.querySelector('.d-head')?.remove();
  bindJukebox(music);
  const glow = (on: boolean) => {
    root.querySelector('.jb-glow')!.setAttribute('fill', on ? '#ff5fa2' : '#523493');
    root.querySelector('.jb-band')!.setAttribute('fill', on ? '#ffd84a' : '#7a4a30');
    root.querySelector('.notes')!.innerHTML = on ? NOTE(-20, 0, '--note1') + NOTE(18, 0.9, '--note2') + NOTE(4, 1.7, '--note1') : '';
  };
  if (hasStation()) { onStation(glow); glow(stationOn()); }
  const onKey = (e: KeyboardEvent) => {
    if (!root.hidden && opts.canPlay && e.key === 'Enter' && document.activeElement === document.body) opts.onPlay();
  };
  window.addEventListener('keydown', onKey);
}

export function openProject(slug: string) {
  const p = projectBySlug(slug);
  if (!p) return;
  showModal(projectDetail(p), { skin: 'plain', label: p.name, onClose: () => { if (location.hash.startsWith('#/p/')) history.replaceState(null, '', '#/plain'); } });
}
