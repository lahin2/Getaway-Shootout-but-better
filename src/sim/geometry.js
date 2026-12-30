// The point of a rectangle nearest to (x, y); (x, y) itself when inside it.
export function closestPoint(x, y, rect) {
  return {
    x: Math.max(rect.x, Math.min(x, rect.x + rect.w)),
    y: Math.max(rect.y, Math.min(y, rect.y + rect.h)),
  };
}
