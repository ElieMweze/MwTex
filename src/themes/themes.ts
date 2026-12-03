// Visual approximations of Beamer themes, used to render slides WYSIWYG in the editor.

export type Headline = 'none' | 'sections' | 'miniframes' | 'split';
export type Footline = 'none' | 'infolines' | 'split' | 'page' | 'progress';
export type FrameTitleStyle = 'plain' | 'bar' | 'shaded' | 'right' | 'rounded';
export type BlockStyle = 'rounded' | 'square' | 'shadow' | 'plain' | 'metro';
export type ItemStyle = 'ball' | 'triangle' | 'circle' | 'square';

export interface ThemeDef {
  name: string;
  headline: Headline;
  footline: Footline;
  frametitle: FrameTitleStyle;
  blocks: BlockStyle;
  items: ItemStyle;
  sans: boolean;
  structure: string; // default structure colour
  accent?: string; // optional secondary colour (e.g. AnnArbor maize, metropolis orange)
  titleStyle: 'box' | 'plain' | 'metro';
  sidebar?: boolean;
}

export const THEMES: ThemeDef[] = [
  { name: 'default', headline: 'none', footline: 'none', frametitle: 'plain', blocks: 'plain', items: 'triangle', sans: true, structure: '#3333B3', titleStyle: 'plain' },
  { name: 'Madrid', headline: 'none', footline: 'infolines', frametitle: 'bar', blocks: 'rounded', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'Warsaw', headline: 'split', footline: 'split', frametitle: 'shaded', blocks: 'shadow', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'Berlin', headline: 'miniframes', footline: 'split', frametitle: 'bar', blocks: 'rounded', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'CambridgeUS', headline: 'none', footline: 'infolines', frametitle: 'bar', blocks: 'rounded', items: 'ball', sans: true, structure: '#A31A1F', titleStyle: 'box' },
  { name: 'Copenhagen', headline: 'split', footline: 'split', frametitle: 'shaded', blocks: 'rounded', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'AnnArbor', headline: 'split', footline: 'infolines', frametitle: 'bar', blocks: 'rounded', items: 'ball', sans: true, structure: '#00274C', accent: '#FFCB05', titleStyle: 'box' },
  { name: 'Boadilla', headline: 'none', footline: 'infolines', frametitle: 'plain', blocks: 'rounded', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'Frankfurt', headline: 'miniframes', footline: 'none', frametitle: 'bar', blocks: 'shadow', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'Singapore', headline: 'miniframes', footline: 'none', frametitle: 'plain', blocks: 'rounded', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'Pittsburgh', headline: 'none', footline: 'none', frametitle: 'right', blocks: 'plain', items: 'triangle', sans: true, structure: '#3333B3', titleStyle: 'plain' },
  { name: 'Rochester', headline: 'none', footline: 'none', frametitle: 'bar', blocks: 'square', items: 'square', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'Darmstadt', headline: 'miniframes', footline: 'split', frametitle: 'bar', blocks: 'rounded', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'Montpellier', headline: 'sections', footline: 'none', frametitle: 'plain', blocks: 'plain', items: 'triangle', sans: true, structure: '#3333B3', titleStyle: 'plain' },
  { name: 'Antibes', headline: 'sections', footline: 'none', frametitle: 'bar', blocks: 'rounded', items: 'ball', sans: true, structure: '#3333B3', titleStyle: 'box' },
  { name: 'metropolis', headline: 'none', footline: 'page', frametitle: 'bar', blocks: 'metro', items: 'triangle', sans: true, structure: '#23373B', accent: '#EB811B', titleStyle: 'metro' },
];

export const COLOR_THEMES: { name: string; label: string; structure?: string; bg?: string; fg?: string; accent?: string }[] = [
  { name: '', label: 'Theme default' },
  { name: 'beaver', label: 'beaver', structure: '#8C1A1A' },
  { name: 'crane', label: 'crane', structure: '#D98C00' },
  { name: 'dolphin', label: 'dolphin', structure: '#3366B3' },
  { name: 'seahorse', label: 'seahorse', structure: '#6670CC' },
  { name: 'whale', label: 'whale', structure: '#3333B3' },
  { name: 'orchid', label: 'orchid', structure: '#3333B3' },
  { name: 'rose', label: 'rose', structure: '#4D4DC0' },
  { name: 'spruce', label: 'spruce', structure: '#1E5C3A' },
  { name: 'wolverine', label: 'wolverine', structure: '#00274C', accent: '#FFCB05' },
  { name: 'seagull', label: 'seagull', structure: '#666666' },
  { name: 'dove', label: 'dove', structure: '#555555' },
  { name: 'albatross', label: 'albatross (dark)', structure: '#8080FF', bg: '#0E0E4A', fg: '#F2F2FF' },
  { name: 'beetle', label: 'beetle (grey)', structure: '#24245C', bg: '#9999A6', fg: '#FFFFFF' },
  { name: 'fly', label: 'fly (dark grey)', structure: '#E6E6E6', bg: '#4D4D4D', fg: '#FFFFFF' },
];

export const FONT_THEMES = ['', 'serif', 'professionalfonts', 'structurebold', 'structureitalicserif', 'structuresmallcapsserif'];

export interface Palette {
  structure: string;
  dark: string;
  darker: string;
  light: string;
  lighter: string;
  bg: string;
  fg: string;
  alert: string;
  example: string;
  accent: string;
  onStructure: string;
}

function hex(h: string): number[] {
  const s = h.replace('#', '');
  return [0, 2, 4].map((k) => parseInt(s.slice(k, k + 2), 16));
}
function toHex(rgb: number[]): string {
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, k) => v * (1 - t) + y[k] * t));
}
function luminance(h: string): number {
  const [r, g, b] = hex(h);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function getTheme(name: string): ThemeDef {
  return THEMES.find((t) => t.name.toLowerCase() === name.toLowerCase()) ?? { ...THEMES[0], name };
}

export function getPalette(theme: ThemeDef, colorTheme: string): Palette {
  const ct = COLOR_THEMES.find((c) => c.name === colorTheme);
  const structure = ct?.structure ?? theme.structure;
  const bg = ct?.bg ?? '#FFFFFF';
  const fg = ct?.fg ?? '#000000';
  const darkBg = luminance(bg) < 0.5;
  const accent = ct?.accent ?? theme.accent ?? mix(structure, '#FFFFFF', 0.3);
  return {
    structure,
    dark: mix(structure, '#000000', 0.25),
    darker: mix(structure, '#000000', 0.5),
    light: mix(structure, bg, 0.75),
    lighter: mix(structure, bg, 0.9),
    bg,
    fg,
    alert: darkBg ? '#FF6666' : theme.name === 'metropolis' ? accent : '#FF0000',
    example: darkBg ? '#66DD66' : '#008000',
    accent,
    onStructure: luminance(structure) > 0.6 ? '#000000' : '#FFFFFF',
  };
}

/** Logical slide size in CSS px (5 px per mm of the beamer paper size). */
export function slideSize(aspect: string): { w: number; h: number } {
  switch (aspect) {
    case '169':
      return { w: 800, h: 450 };
    case '1610':
      return { w: 800, h: 500 };
    case '149':
      return { w: 700, h: 450 };
    case '54':
      return { w: 625, h: 500 };
    case '32':
      return { w: 675, h: 450 };
    default:
      return { w: 640, h: 480 };
  }
}

/** beamer paper size in mm (for printing) */
export function paperSize(aspect: string): { w: number; h: number } {
  const s = slideSize(aspect);
  return { w: s.w / 5, h: s.h / 5 };
}
