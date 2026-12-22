import { seated } from '../rides.js';
import { poser } from './fight.js';

// Sits any of the ten characters on something. y() says how high the character has to stand for its bottom to land on the seat.
// sit() goes after pose.apply(), because the running code straightens the legs out again every frame.
export function sitter(rig) {
  const B = seated(rig), pose = poser(rig), crotch = B ? B.crotch : 0, base = rig.root.getObjectByName('sits on it');
  return { B, pose, y: top => top - crotch * rig.root.scale.y,
    sit(k = 1, kick = 0) {
      if (base) base.visible = k < 0.5; // a traffic cone cannot sit down with its square foot on
      if (!rig.legL) return;
      for (const [hip, knee, ankle, s] of [[rig.legL, rig.kneeL, rig.ankleL, -1], [rig.legR, rig.kneeR, rig.ankleR, 1]]) {
        hip.rotation.x += (1.42 + kick * 0.12 * s - hip.rotation.x) * k; hip.rotation.z += s * 0.16 * k; if (!knee) continue;
        const a = knee.parent === hip ? 0 : knee.parent.rotation.x, bend = (B?.bird ? -1.25 : -1.2) - a + kick * 0.45 * s; knee.rotation.x += (bend - knee.rotation.x) * k; if (ankle) ankle.rotation.x += (-0.1 - ankle.rotation.x) * k;
      }
    } };
}
