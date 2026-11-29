// ICONS v8 · the rebuilt icon models by name (state: the string the HUD passes, e.g. a battery's `cells|level|blink`)
import type * as THREE from 'three';
import * as H from './hud';
import * as S from './ship';
import { MARKS8 } from './marks';
import { DOCK8 } from './dock';
import { RESEARCH8 } from './research';

type Build = (state: string) => THREE.Object3D;
export const MODELS8: Record<string, Build> = {
  pause: (s) => H.mTimeKey('pause', s === 'on'), x1: (s) => H.mTimeKey('x1', s === 'on'), x2: (s) => H.mTimeKey('x2', s === 'on'), x3: (s) => H.mTimeKey('x3', s === 'on'),
  battery: (s) => { const [c, l, b] = s.split('|'); return H.mBattery(s ? Number(c) || 0 : 4, l || 'ok', b === 'true'); },
  o2: (s) => { const [q, l] = s.split('|'); return H.mO2(s ? Number(q) || 0 : 9, l || 'ok'); },
  dial: (s) => H.mDial(Number(s) || 0.3),
  close: () => H.mClose(), lock: () => H.mPadlock(), compass: () => H.mCompass(), globe: () => H.mGlobe(),
  coins: () => H.mCoins(), gift: () => H.mGift(), bunk: () => H.mBunk(), helix: () => H.mHelix(), pick: () => H.mPick(), bolt: () => H.mBolt(),
  dish: () => H.mDish(), wrench: () => H.mWrench(), worker: () => H.mCrew(), building: () => H.mHab(), drone: () => H.mDrone(),
  meal: () => S.mMeal(), badge: () => S.mBadge(), flask: () => S.mFlask(), scroll: () => S.mScroll(), medkit: () => S.mMedkit(), film: () => S.mFilm(),
  crate: () => S.mCrate(), stores: () => S.mStoreCrate(), cross: () => S.mMedCross(), core: () => S.mCore(), gear: () => S.mGears(),
};
for (const [k, f] of Object.entries(MARKS8)) if (!MODELS8[k]) MODELS8[k] = () => f();
for (const [k, f] of Object.entries(DOCK8)) MODELS8['dock_' + k] = () => f();
for (const [k, f] of Object.entries(RESEARCH8)) if (!MODELS8[k]) MODELS8[k] = () => f();
