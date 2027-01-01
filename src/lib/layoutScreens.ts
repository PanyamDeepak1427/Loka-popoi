import type { Screen, Connection } from '@/types';

/**
 * Auto-layout screens into a left-to-right hierarchical flow based on connections.
 *
 * Algorithm:
 *  1. Build adjacency list from connections.
 *  2. Topological-sort (Kahn's BFS) to assign a "depth level" to each node.
 *  3. Assign columns (levels) and row positions within each column.
 *  4. Space screens out with generous padding so arrows are clearly visible.
 *
 * Screens that are not connected to anything are placed in a separate row below.
 */
export function layoutScreens(
  screens: Screen[],
  connections: Connection[]
): Screen[] {
  if (!screens.length) return screens;

  // ── 1. Build adjacency + in-degree maps ─────────────────────────────────────
  const outEdges: Map<string, string[]> = new Map();
  const inDegree: Map<string, number> = new Map();
  const idSet = new Set(screens.map((s) => s.id));

  for (const s of screens) {
    outEdges.set(s.id, []);
    inDegree.set(s.id, 0);
  }

  for (const c of connections) {
    if (!idSet.has(c.source) || !idSet.has(c.target)) continue;
    if (c.source === c.target) continue; // skip self-loops
    outEdges.get(c.source)!.push(c.target);
    inDegree.set(c.target, (inDegree.get(c.target) ?? 0) + 1);
  }

  // ── 2. Kahn's BFS — assign level (column) to each node ──────────────────────
  const level: Map<string, number> = new Map();
  const queue: string[] = [];

  for (const [id, deg] of inDegree) {
    if (deg === 0) queue.push(id);
  }

  // If there are no roots (pure cycle), make every node a root
  if (!queue.length) {
    screens.forEach((s) => queue.push(s.id));
  }

  const visited = new Set<string>();

  const bfsQueue = [...queue];
  for (const id of bfsQueue) {
    if (!level.has(id)) level.set(id, 0);
  }

  let qi = 0;
  while (qi < bfsQueue.length) {
    const id = bfsQueue[qi++];
    if (visited.has(id)) continue;
    visited.add(id);
    const currentLevel = level.get(id) ?? 0;
    for (const neighbor of outEdges.get(id) ?? []) {
      const existing = level.get(neighbor) ?? -1;
      if (existing < currentLevel + 1) {
        level.set(neighbor, currentLevel + 1);
      }
      if (!visited.has(neighbor)) {
        bfsQueue.push(neighbor);
      }
    }
  }

  // Assign level 0 to any screen that wasn't reachable (isolated)
  for (const s of screens) {
    if (!level.has(s.id)) level.set(s.id, 0);
  }

  // ── 3. Group screens by level ────────────────────────────────────────────────
  const byLevel: Map<number, string[]> = new Map();
  for (const [id, lv] of level) {
    if (!byLevel.has(lv)) byLevel.set(lv, []);
    byLevel.get(lv)!.push(id);
  }

  // ── 4. Calculate card dimensions ────────────────────────────────────────────
  const getCardSize = (sc: Screen) => {
    const vw = sc.viewportWidth ?? 1440;
    const vh = sc.viewportHeight ?? 1080;
    const chromeH = Math.round(Math.min(Math.max(vw * 0.022, 24), 40));
    return { W: vw, H: vh + chromeH };
  };

  // Use the first screen's size as the reference unit
  // (screens are typically all the same viewport)
  const sampleScreen = screens[0];
  const { W: CARD_W, H: CARD_H } = getCardSize(sampleScreen);

  const H_GAP = Math.round(CARD_W * 0.18); // horizontal gap between columns (~260px for 1440)
  const V_GAP = Math.round(CARD_H * 0.10); // vertical gap between rows in same column (~108px)
  const START_X = 80;
  const START_Y = 80;

  // ── 5. Calculate column x positions ─────────────────────────────────────────
  const maxLevel = Math.max(...Array.from(byLevel.keys()));
  const columnX: Map<number, number> = new Map();
  let curX = START_X;
  for (let lv = 0; lv <= maxLevel; lv++) {
    columnX.set(lv, curX);
    curX += CARD_W + H_GAP;
  }

  // ── 6. Assign positions ──────────────────────────────────────────────────────
  const posMap: Map<string, { x: number; y: number }> = new Map();

  for (const [lv, ids] of byLevel) {
    const x = columnX.get(lv) ?? START_X;
    const totalH = ids.length * CARD_H + (ids.length - 1) * V_GAP;
    // Centre the column vertically around START_Y + half of tallest column height
    const startY = START_Y + Math.max(0, (maxColH(byLevel, CARD_H, V_GAP) - totalH) / 2);

    ids.forEach((id, rowIdx) => {
      posMap.set(id, {
        x,
        y: startY + rowIdx * (CARD_H + V_GAP),
      });
    });
  }

  // ── 7. Return updated screens ────────────────────────────────────────────────
  return screens.map((s) => {
    const pos = posMap.get(s.id);
    if (!pos) return s;
    return { ...s, x: Math.round(pos.x), y: Math.round(pos.y) };
  });
}

/** Helper: tallest column height across all levels */
function maxColH(
  byLevel: Map<number, string[]>,
  CARD_H: number,
  V_GAP: number
): number {
  let max = 0;
  for (const ids of byLevel.values()) {
    const h = ids.length * CARD_H + (ids.length - 1) * V_GAP;
    if (h > max) max = h;
  }
  return max;
}
