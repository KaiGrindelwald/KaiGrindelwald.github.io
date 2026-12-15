import projectsJson from '../content/projects.json';
import siteJson from '../content/site.json';

export type Project = {
  slug: string;
  name: string;
  tagline: string;
  stack: string[];
  year: number;
  role: string;
  metric?: { value: string; label: string };
  highlights: string[];
  links: { code: string | null; demo: string | null; paper?: string | null };
  demoLabel?: string;
  where: 'arcade' | 'lab';
  flagship?: boolean;
  status: string;
};

export const projects: Project[] = (projectsJson as any).projects;
export const site: any = siteJson;
export const projectBySlug = (slug: string) => projects.find((p) => p.slug === slug);

export const esc = (s: string) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// Placeholders like [Your part] render dimmed so they're obvious, never as if they were facts.
export const fmt = (s: string) => esc(s).replace(/\[([^\]]+)\]/g, '<span class="ph">[$1]</span>');
