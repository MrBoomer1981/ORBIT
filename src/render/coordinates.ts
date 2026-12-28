import { Matrix4, Vector3 } from 'three'
import type { Axes, Vec3 } from '../astro'
export const EARTH = 6378.137
export const POLAR = 6356.752314
export function vector([x, y, z]: Vec3) {
  return new Vector3(x, z, -y)
}
export function xyz({ x, y, z }: { x: number; y: number; z: number }) {
  return new Vector3(x, z, -y)
}
export function basis([x, y, z]: Axes) {
  return new Matrix4().makeBasis(vector(x), vector(z), vector(y).negate())
}
export function angles(v: Vector3) {
  return { lon: Math.atan2(-v.z, v.x), lat: Math.asin(v.y / v.length()) }
}
export function direction(lon: number, lat: number) {
  return new Vector3(Math.cos(lon) * Math.cos(lat), Math.sin(lat), -Math.sin(lon) * Math.cos(lat))
}
