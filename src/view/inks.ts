import Phaser from 'phaser';
import { clamp, lerp } from '../sim/geometry';
import { ZONES, zoneIndexAt } from '../sim/tuning';

/**
 * Everything on the canvas is drawn in index colours: white is paper, black is ink, and pure
 * red, green and blue are the danger, warm and cool inks. The filter below swaps in the inks of
 * the current zone. Blends between two index colours stay correct, so edges are smooth.
 */
export const INK = { paper: 0xffffff, ink: 0x000000, danger: 0xff0000, warm: 0x00ff00, cool: 0x0000ff, tint1: 0xe8f2e8, tint2: 0xd0e6d0, sky2: 0xd1d1ff, glow: 0x66ff66, chai: 0x00d800, foam: 0x99ff99 };
export const INK_CSS = { ink: '#000000', danger: '#ff0000', paper: '#ffffff' };

const NAMES = ['paper', 'ink', 'danger', 'warm', 'cool'] as const;
type Palette = Record<(typeof NAMES)[number], string>;

const GULLY: Palette = { paper: '#F3E4C3', ink: '#1E1A2B', danger: '#D8412F', warm: '#EFA72B', cool: '#1F7A74' };
const CHAWL: Palette = { paper: '#FAEFD0', ink: '#1E1A2B', danger: '#D8412F', warm: '#F2B02E', cool: '#24877F' };
const ROOFTOPS: Palette = { paper: '#F7D2A2', ink: '#241726', danger: '#CB2B22', warm: '#F2A52B', cool: '#1F5A72' };
const CONSTRUCTION: Palette = { paper: '#EFBBA2', ink: '#2A1830', danger: '#C4261D', warm: '#F2AC30', cool: '#2F6E5E' };
const MONSOON: Palette = { paper: '#86B7AB', ink: '#0F2229', danger: '#CF3526', warm: '#F3B840', cool: '#1D5563' };
const PATANG: Palette = { paper: '#8499D6', ink: '#131233', danger: '#DB3A2A', warm: '#FFC94D', cool: '#2A3F95' };
const ORBIT: Palette = { paper: '#A795CF', ink: '#150F28', danger: '#D42F27', warm: '#FFCB52', cool: '#3D2F86' };
/** Same order as ZONES. */
const PALETTES = [GULLY, CHAWL, ROOFTOPS, CONSTRUCTION, MONSOON, PATANG, ORBIT];

const BLEND_METRES = 60;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Which two zones we are between, and how far across, 0 to 1. */
export function zoneBlend(metres: number): { from: number; to: number; t: number } {
  const to = zoneIndexAt(metres + BLEND_METRES / 2);
  const t = clamp((metres - ZONES[to].from) / BLEND_METRES + 0.5, 0, 1);
  return { from: Math.max(0, to - 1), to, t: to === 0 ? 1 : t };
}

export class InkFilter extends Phaser.Filters.Controller {
  readonly inks = NAMES.map((n) => rgb(GULLY[n]));
  private shown = '';

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, 'FilterInk');
  }

  /** Blend the canvas and the HTML above it to the inks of this height. */
  setHeight(metres: number): void {
    const { from, to, t } = zoneBlend(metres);
    const key = `${from} ${to} ${t.toFixed(2)}`;
    if (key === this.shown) return;
    this.shown = key;
    NAMES.forEach((name, i) => {
      const [a, b] = [rgb(PALETTES[from][name]), rgb(PALETTES[to][name])];
      this.inks[i] = a.map((v, k) => lerp(v, b[k], t));
      document.documentElement.style.setProperty(`--${name}`, `rgb(${this.inks[i].map((v) => Math.round(v * 255)).join(' ')})`);
    });
  }
}

const FRAGMENT = `
#pragma phaserTemplate(shaderName)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec2 uSize;
uniform vec3 uPaper, uInk, uDanger, uWarm, uCool;
varying vec2 outTexCoord;

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

void main() {
  vec3 c = texture2D(uMainSampler, outTexCoord).rgb;
  float paper = min(c.r, min(c.g, c.b));
  vec3 w = c - paper;
  float ink = max(0.0, 1.0 - paper - w.r - w.g - w.b);
  vec3 col = paper * uPaper + w.r * uDanger + w.g * uWarm + w.b * uCool + ink * uInk;
  vec2 px = outTexCoord * uSize;
  float grain = hash(floor(px)) - 0.5;
  float fibre = hash(floor(vec2(px.x * 0.11, px.y * 0.9))) - 0.5;
  gl_FragColor = vec4(col * (1.0 + grain * 0.05 + fibre * 0.022), 1.0);
}`;

export class FilterInk extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super('FilterInk', manager, undefined, FRAGMENT);
  }

  override setupUniforms(controller: Phaser.Filters.Controller, context: Phaser.Renderer.WebGL.DrawingContext): void {
    const ratio = Math.min(window.devicePixelRatio, 2);
    this.programManager.setUniform('uSize', [context.width / ratio, context.height / ratio]);
    NAMES.forEach((name, i) => this.programManager.setUniform(`u${name[0].toUpperCase()}${name.slice(1)}`, (controller as InkFilter).inks[i]));
  }
}
