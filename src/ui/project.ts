// One project component, two skins: a compact card (plain view grid) and a detail sheet
// (plain-view modal + in-game cabinet/desk panel). Both read the same Project object.
import { Project, esc, fmt } from '../content';

export function linkButtons(p: Project, compact = false) {
  const demo = p.links.demo
    ? `<a class="btn solid" href="${esc(p.links.demo)}" target="_blank" rel="noopener">▶ ${esc(p.demoLabel || 'Play demo')}</a>`
    : `<span class="btn ghost" title="Demo not deployed yet">Demo soon</span>`;
  const code = p.links.code
    ? `<a class="btn" href="${esc(p.links.code)}" target="_blank" rel="noopener">Code</a>`
    : `<span class="btn ghost" title="Repository not public yet">Code soon</span>`;
  const more = compact ? `<button class="btn" type="button" data-open="${esc(p.slug)}">Details</button>` : '';
  return `<div class="links">${demo}${code}${more}</div>`;
}

export function projectCard(p: Project) {
  return `<article class="card${p.flagship ? ' flagship' : ''}" id="p-${esc(p.slug)}">
    <header><h3>${esc(p.name)}</h3><span class="stack">${p.stack.map(esc).join(' · ')}</span></header>
    <p class="tag">${fmt(p.tagline)}</p>
    ${p.metric ? `<p class="metric"><b>${fmt(p.metric.value)}</b> ${fmt(p.metric.label)}</p>` : ''}
    ${linkButtons(p, true)}
  </article>`;
}

export function projectDetail(p: Project) {
  return `<div class="detail">
    <div class="d-head">
      <h2>${esc(p.name)}</h2>
      <span class="stack">${p.stack.map(esc).join(' · ')} · ${p.year}</span>
    </div>
    <p class="tag">${fmt(p.tagline)}</p>
    ${p.metric ? `<p class="metric big"><b>${fmt(p.metric.value)}</b> ${fmt(p.metric.label)}</p>` : ''}
    <ul class="hl">${p.highlights.map((h) => `<li>${fmt(h)}</li>`).join('')}</ul>
    <p class="role">${fmt(p.role)}</p>
    ${linkButtons(p)}
  </div>`;
}
