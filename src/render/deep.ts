import {
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Texture,
  TextureLoader,
  Vector3,
  type Scene,
} from 'three'
import { DeepCatalog, fieldUrl, type Field } from '../engine/deep'
import type { DeepId, DeepObject } from '../astro/deep'
import type { Sky } from './sky'

const radians = Math.PI / 180
export function equatorial(ra: number, dec: number) {
  const a = ra * radians,
    d = dec * radians
  return new Vector3(Math.cos(a) * Math.cos(d), Math.sin(a) * Math.cos(d), Math.sin(d))
}

// TAN plane facing the observer, with celestial east on the left at zero roll.
export function fieldAxes({ ra, dec, northRight = 0 }: Pick<Field, 'ra' | 'dec' | 'northRight'>) {
  const radial = equatorial(ra, dec)
  const east = new Vector3(-Math.sin(ra * radians), Math.cos(ra * radians), 0)
  const north = radial.clone().cross(east)
  const a = northRight * radians
  const right = east.clone().multiplyScalar(-Math.cos(a)).addScaledVector(north, Math.sin(a))
  const up = north.clone().multiplyScalar(Math.cos(a)).addScaledVector(east, Math.sin(a))
  return { radial, right, up }
}

// The plate and the atlas outline must share a tangent plane, roll and
// angular dimensions. Never apply the registered footprint to a standalone image.
export function fieldCorners(field: Field) {
  const { radial, right, up } = fieldAxes(field)
  const halfWidth = Math.tan((field.width * radians) / 2)
  const halfHeight = Math.tan(((field.height ?? field.width) * radians) / 2)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) =>
    radial
      .clone()
      .addScaledVector(right, halfWidth * x)
      .addScaledVector(up, halfHeight * y)
      .normalize(),
  )
}

export class DeepSky extends DeepCatalog {
  private plate = new Mesh(
    new PlaneGeometry(),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { photo: { value: null as Texture | null }, gain: { value: 1 }, opacity: { value: 0 } },
      vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform sampler2D photo;
      uniform float gain;
      uniform float opacity;
      varying vec2 coord;
      void main(){
        vec2 edge=min(coord,1.-coord);
        float mask=smoothstep(.0,.13,min(edge.x,edge.y));
        gl_FragColor=vec4(texture2D(photo,coord).rgb*gain,opacity*mask);
      }`,
    }),
  )
  private loader = new TextureLoader()
  private generation = 0
  private directions: { o: DeepObject; p: Vector3 }[] = []
  field?: Field
  state: 'off' | 'loading' | 'ready' | 'error' = 'off'
  gpuBytes = 0
  context = false
  spots: { o: DeepObject; x: number; y: number }[] = []
  constructor(scene: Scene) {
    super()
    this.plate.visible = false
    this.plate.renderOrder = -2
    scene.add(this.plate)
    void this.ready.then(() => {
      this.directions = this.objects
        .map((o) => ({ o, p: equatorial(o.ra, o.dec) }))
        .sort((a, b) => (a.o.mag ?? 16) - (b.o.mag ?? 16))
    })
  }
  show(id?: DeepId) {
    const field = id && this.fields.get(id)
    if (this.field === field) return
    const generation = ++this.generation
    const u = this.plate.material.uniforms
    u.photo.value?.dispose()
    u.photo.value = null
    u.opacity.value = 0
    this.gpuBytes = 0
    this.plate.visible = false
    this.field = field
    this.state = field ? 'loading' : 'off'
    if (!field) return
    this.loader.load(
      fieldUrl(field.file),
      (texture) => {
        if (generation !== this.generation) {
          texture.dispose()
          return
        }
        const { radial, right, up } = fieldAxes(field)
        const size = (degrees: number) => 1.7 * Math.tan((degrees * radians) / 2)
        this.plate.position.copy(radial).multiplyScalar(0.85)
        this.plate.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, radial.negate()))
        this.plate.scale.set(size(field.width), size(field.height ?? field.width), 1)
        this.gpuBytes = (texture.image.width * texture.image.height * 4 * 4) / 3
        u.photo.value = texture
        this.plate.visible = true
        this.state = 'ready'
      },
      undefined,
      () => {
        if (generation === this.generation) this.state = 'error'
      },
    )
  }
  update(dt: number, exposure: number) {
    const u = this.plate.material.uniforms
    u.gain.value = exposure
    u.opacity.value = Math.min(1, u.opacity.value + dt * 2.7)
  }
  project(sky: Sky, fov: number, selected: DeepId | undefined, enabled: boolean) {
    this.spots.length = 0
    if (!enabled) return
    if (this.field && this.state === 'ready' && fov < this.fov(this.lookup.get(this.field.id)!) * 1.6)
      return
    // A stellar marker can coincide with a cluster (Alcyone and M45).
    // Remove overlapping chart markers from both drawing and picking.
    const active = sky.selected ? sky.project(sky.selected) : undefined
    const limit = this.context ? 6 : 9.6 + 5 * Math.log10(30 / fov)
    for (const { o, p } of this.directions) {
      if (o.id === selected && this.state === 'ready') continue
      if (
        o.id !== selected &&
        (o.mag ?? 16) > limit &&
        !this.fields.has(o.id) &&
        !o.designation.startsWith('M ')
      )
        continue
      const spot = sky.projectDirection(p)
      if (!spot || (active && Math.hypot(active.x - spot.x, active.y - spot.y) < 22)) continue
      // Apply the same exclusions to both marker drawing and hit testing.
      if (
        selected &&
        o.id !== selected &&
        Math.hypot(spot.x - innerWidth * 0.576, spot.y - innerHeight * 0.487) < 22
      )
        continue
      this.spots.push({ o, ...spot })
    }
  }
  pick(x: number, y: number) {
    let best = 9 * 9,
      id: DeepId | undefined
    for (const spot of this.spots) {
      const d = (spot.x - x) ** 2 + (spot.y - y) ** 2
      if (d < best) {
        best = d
        id = spot.o.id
      }
    }
    return id
  }
}
