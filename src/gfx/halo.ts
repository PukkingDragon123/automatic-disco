// Outdoor lights whose glow hangs in the air round them at night: a campfire, a lamp on its pole. A light added here
// is drawn by the post pass (post.ts) as the soft in-scatter of the night air round it, strongest close in, fading out
// over about half its reach, and dimmer by day. A hidden light does not glow; one cut loose from every scene (its camp
// or its lamp taken down) is dropped from the list.
import type * as THREE from 'three';

export const halos = new Set<THREE.PointLight>();
