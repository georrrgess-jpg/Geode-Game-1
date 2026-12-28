/** The rendered clouds of the flight (art/clouds.py). Until their pack is here the drawn cloud of travel.ts stands in. */
import { hasSprite, loadPack, spriteArrived, spriteUrl } from '../render/sprites';

const PARTS = { '--cloud': 'one', '--cloud-b': 'two', '--cloud-c': 'three', '--cloud-bank': 'bank', '--cloud-wall': 'wall' };
let here = false;
let asked = false;

/** Fetched some time before the first flight: a trip never waits for its sky. */
export function fetchClouds(): void {
  if (asked || !hasSprite('land/cloud_one')) return;
  asked = true;
  void loadPack('map-fly');
  void loadPack('land-cloud').then(() => {
    const urls = Object.entries(PARTS).map(([key, part]) => [key, spriteUrl(`land/cloud_${part}`)] as const);
    asked = here = urls.every(([, url]) => url);
    if (here) for (const [key, url] of urls) document.documentElement.style.setProperty(key, `url("${url}")`);
  });
}

/** The island of a flight: without the ink line it wears on the map, where that picture is here. */
export const flyingIsle = (tier: number): string | undefined => spriteUrl(`map/fly_${tier}`) ?? spriteUrl(`map/${tier}`);

/** Gives a trip its rendered sky, and the ground of its place under it. */
export function dressFlight(box: HTMLElement, tier: number): void {
  fetchClouds();
  box.classList.toggle('is-air', here);
  void spriteArrived(`land/${tier}_ground`).then((url) => url && box.style.setProperty('--ground', `url("${url}")`));
}
