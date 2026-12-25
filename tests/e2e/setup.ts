import { writeClip } from './fakeFace';

export const CLIP = 'node_modules/.cache/upar-flame/face.y4m';

/** Straight for 4 s, right, left, brows up, then nobody there. Chromium repeats it. */
export default () => writeClip(CLIP, [[4, 0, 0, true], [2, 15, 0, true], [2, -15, 0, true], [2, 0, 1, true], [3, 0, 0, false]]);
