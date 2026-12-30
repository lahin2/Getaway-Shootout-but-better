import { VIEW } from './render/paper.js';

// The largest canvas of the view's shape that fits a window: its size on the page in CSS
// pixels, and its backing store at one canvas pixel to one screen pixel.
export function canvasSize(windowWidth, windowHeight, pixelRatio) {
  const scale = Math.min(windowWidth / VIEW.w, windowHeight / VIEW.h);
  const cssWidth = VIEW.w * scale;
  const cssHeight = VIEW.h * scale;
  return {
    cssWidth, cssHeight,
    width: Math.round(cssWidth * pixelRatio), height: Math.round(cssHeight * pixelRatio),
  };
}
