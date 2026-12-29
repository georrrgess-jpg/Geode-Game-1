/**
 * For the files of the looks. `lay` tells the shared kits where a look's pictures lie, so that partsOf, spinAbout
 * (../cast/_kit.ts) and Hatch.pic (../cast/_hatch.ts) work for it as they do for a buddy. Call it before partsOf:
 *
 *   lay('clockprince', { body: [-20, -60, 40, 50], ... }, { body: [0, -10], ... });
 */
import { BOX, JOINT } from '../cast/_boxes';

type Box = readonly [number, number, number, number];
type Joint = readonly [number, number];

/** Boxes and joints by the part's name alone, in drawn units (feet at 0,0, 100 tall). A part without a joint turns about its middle. */
export function lay(id: string, boxes: Readonly<Record<string, Box>>, joints: Readonly<Record<string, Joint>> = {}): void {
  for (const [part, box] of Object.entries(boxes)) {
    (BOX as Record<string, Box>)[`${id}_${part}`] = box;
    (JOINT as Record<string, Joint>)[`${id}_${part}`] = joints[part] ?? [box[0] + box[2] / 2, box[1] + box[3] / 2];
  }
}
