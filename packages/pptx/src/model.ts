import type { Preview } from "../../charts/src/model.js";
export type Style = Record<string, string>;
export type Run = { text: string; style: Style; link?: string };
export type Paragraph = { runs: Run[]; style: Style };
export type Cell = {
  style: Style;
  paragraphs: Paragraph[];
  rows: number;
  cols: number;
};
export type SlideObject = {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  name: string;
  kind: string;
  style: Style;
  body: Style;
  paragraphs: Paragraph[];
  group?: { sx: number; sy: number; x: number; y: number };
  link?: string;
  children?: SlideObject[];
  notice?: string;
  image?: string;
  crop?: number[];
  chart?: Preview;
  table?: { widths: number[]; rows: { height: number; cells: Cell[] }[] };
  stroke?: string;
  strokeWidth?: number;
  dash?: string;
  arrows?: boolean[];
  path?: string;
};
export interface Slide {
  name: string;
  hidden: boolean;
  file: string;
  background: string;
  image?: string;
  items: SlideObject[];
}
export interface Deck {
  width: number;
  height: number;
  slides: Slide[];
  images: Map<string, Uint8Array>;
}
