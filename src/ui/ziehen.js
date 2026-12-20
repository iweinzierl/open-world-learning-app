// Ziehen und Ablegen mit dem Finger (Issue #34), für alle Dungeons im Pilzwald.
//
//   macheZiehbar(szene, objekt, beimLoslassen)  -> objekt lässt sich ziehen; beimLoslassen(objekt) gibt true zurück,
//                                                 wenn es liegen bleiben darf, sonst springt es zurück
//   zurueck(szene, objekt)                      -> zurück an den Platz, an dem es lag
//   liegtIn(objekt, zone)                       -> liegt die Mitte des Objekts in der Zone (ein Spielobjekt mit getBounds)?
//
// Das Objekt wird beim Anfassen etwas größer und liegt über allem, damit der Finger es nicht verdeckt.
import { klang } from './klang.js';

const ANGEFASST = 1.3;

export function macheZiehbar(szene, objekt, beimLoslassen) {
  objekt.heim = { x: objekt.x, y: objekt.y, scale: objekt.scale, depth: objekt.depth };
  objekt.setInteractive({ useHandCursor: true, draggable: true });
  szene.input.setDraggable(objekt);
  objekt.on('dragstart', () => {
    szene.tweens.killTweensOf(objekt);
    objekt.setDepth(40).setScale(objekt.heim.scale * ANGEFASST);
    klang().spiele('tick');
  });
  objekt.on('drag', (_zeiger, x, y) => objekt.setPosition(x, y));
  objekt.on('dragend', () => {
    objekt.setDepth(objekt.heim.depth);
    if (!beimLoslassen(objekt)) zurueck(szene, objekt);
  });
  return objekt;
}

export function zurueck(szene, objekt) {
  const { x, y, scale } = objekt.heim;
  szene.tweens.killTweensOf(objekt);
  szene.tweens.add({ targets: objekt, x, y, scale, duration: 260, ease: 'Back.easeOut' });
}

export function liegtIn(objekt, zone) {
  return zone.getBounds().contains(objekt.x, objekt.y);
}

// Liegt fest: lässt sich nicht mehr ziehen
export function festlegen(szene, objekt) {
  szene.input.setDraggable(objekt, false);
  objekt.disableInteractive();
}

// Darf wieder gezogen werden (z. B. nach "Fertig" mit der falschen Anzahl)
export function freigeben(szene, objekt) {
  objekt.setInteractive({ useHandCursor: true, draggable: true });
  szene.input.setDraggable(objekt);
}
