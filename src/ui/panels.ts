// Non-project panels opened from the town (gate, lighthouse, PC, jukebox, whiteboards, ...).
import { site, esc, fmt, projects } from '../content';

const linkOrPh = (href: string | null | undefined, label: string) =>
  href ? `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>` : `<span class="btn ghost">${esc(label)} soon</span>`;

export function panelHtml(id: string): string {
  switch (id) {
    case 'about':
      return `<div class="detail"><div class="d-head"><h2>About</h2><span class="stack">Clock Gate</span></div>
        <p class="tag">${fmt(site.about)}</p>
        <ul class="hl">${site.experience.map((e: string) => `<li>${fmt(e)}</li>`).join('')}</ul>
        <div class="links"><a class="btn" href="${esc(site.links.github)}" target="_blank" rel="noopener">GitHub</a><a class="btn" href="#/plain">Plain view</a></div></div>`;
    case 'now':
      return `<div class="detail"><div class="d-head"><h2>Now</h2><span class="stack">Lighthouse</span></div><p class="tag">${fmt(site.now)}</p></div>`;
    case 'resume':
    case 'contact':
      return `<div class="detail"><div class="d-head"><h2>${id === 'resume' ? 'Resume' : 'Contact'}</h2><span class="stack">${id === 'resume' ? 'Home PC' : 'Mailbox'}</span></div>
        <p class="tag">${fmt(site.headline)}</p>
        <div class="links">
          <a class="btn solid" href="${esc(site.links.resume)}" target="_blank" rel="noopener">Resume PDF</a>
          <a class="btn" href="${esc(site.links.github)}" target="_blank" rel="noopener">GitHub</a>
          ${site.links.email.startsWith('[') ? `<span class="btn ghost">${fmt(site.links.email)}</span>` : `<a class="btn" href="mailto:${esc(site.links.email)}">Email</a>`}
          ${site.links.linkedin ? `<a class="btn" href="${esc(site.links.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : ''}
        </div></div>`;
    case 'experience':
      return `<div class="detail"><div class="d-head"><h2>Experience</h2><span class="stack">Bookshelf</span></div><ul class="hl">${site.experience.map((e: string) => `<li>${fmt(e)}</li>`).join('')}</ul></div>`;
    case 'research':
      return `<div class="detail"><div class="d-head"><h2>Research</h2><span class="stack">Whiteboards</span></div>
        <ul class="hl">${site.research.map((r: any) => `<li><b>${fmt(r.title)}</b><br><span class="stack">${fmt(r.venue)}</span></li>`).join('')}</ul>
        <p class="role">Research projects: ${projects.filter((p) => p.where === 'lab').map((p) => esc(p.name)).join(' · ')} (the desks and shelf).</p></div>`;
    case 'worldmodel':
      return `<div class="detail"><div class="d-head"><h2>The dreaming screen</h2><span class="stack">World-model exhibit</span></div>
        <p class="tag">A small world model trained on this town will predict each frame here, live in your browser, and you'll be able to walk around inside its dream. It's being trained now.</p>
        <p class="role">Until then: the research behind it is on the whiteboards.</p></div>`;
    case 'music':
      return `<div class="detail"><div class="d-head"><h2>Radio</h2><span class="stack">Jukebox</span></div><p class="tag">${fmt(site.music.note)}</p>
        ${site.music.tracks.length ? `<ul class="hl">${site.music.tracks.map((t: any) => `<li><a href="${esc(t.src)}">${esc(t.title)}</a></li>`).join('')}</ul>` : ''}</div>`;
    case 'bottle':
      return `<div class="detail"><div class="d-head"><h2>Message in a bottle</h2><span class="stack">Beach</span></div><p class="tag">"Easter eggs wash up on this beach. Check back."</p></div>`;
    default:
      if (id.startsWith('art:')) {
        const a = site.art[Number(id.slice(4))] || { title: 'Artwork', caption: '' };
        return `<div class="detail"><div class="d-head"><h2>${esc(a.title)}</h2><span class="stack">Gallery</span></div>
          ${a.src ? `<img class="art" src="${esc(a.src)}" alt="${esc(a.title)}">` : `<div class="art ph-box">Your art goes here</div>`}
          <p class="role">${fmt(a.caption || '')}</p></div>`;
      }
      return `<div class="detail"><p class="tag">Nothing here yet.</p></div>`;
  }
}
