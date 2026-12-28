import { Rotation_GAL_EQJ } from 'astronomy-engine'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { vector } from '../render/coordinates'
import type { Axes } from './index'

/** Galactocentric radius of the Sun in the schematic disk, in parsecs. */
export const SUN_RADIUS_PC = 8200
const sun = new Vector3(-SUN_RADIUS_PC, 0, 0)

// Galactic input has +X toward l = 0°, +Y toward l = 90° and +Z north.
// Only the output uses the renderer's (x, z, −y) permutation of EQJ axes.
const [x, y, z] = Rotation_GAL_EQJ().rot as Axes
export const GALACTIC_TO_LOCAL = new Quaternion()
  .setFromRotationMatrix(new Matrix4().makeBasis(vector(x), vector(y), vector(z)))
  .normalize()
const localToGalacticRotation = GALACTIC_TO_LOCAL.clone().invert()

/** Galactocentric position to a Sun-relative offset in the atlas, both in pc. */
export function galacticToLocal(point: Vector3, out = new Vector3()) {
  return out.subVectors(point, sun).applyQuaternion(GALACTIC_TO_LOCAL)
}

/** Sun-relative atlas offset to a Galactocentric position, both in pc. */
export function localToGalactic(point: Vector3, out = new Vector3()) {
  return out.copy(point).applyQuaternion(localToGalacticRotation).add(sun)
}
