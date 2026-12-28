import { Box3, DirectionalLight, Group, HemisphereLight, Matrix4, Scene, Vector3 } from 'three'
import { solarVisibility, type Ephemeris } from '../astro'
import { satelliteState, type Satellite } from '../science/satellites'
import { xyz } from './coordinates'

export class Station {
  group = new Group()
  private sun = new DirectionalLight(0xfffaf3, 3.8)
  private ambient = new HemisphereLight(0xf1f6ff, 0xaedaff, 1.15)
  state: 'empty' | 'loading' | 'ready' | 'failed' = 'empty'
  constructor(scene: Scene) {
    scene.add(this.group, this.sun, this.ambient)
    this.group.visible = false
  }
  async load() {
    if (this.state !== 'empty') return
    this.state = 'loading'
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
      const { scene } = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/iss.glb')
      const bounds = new Box3().setFromObject(scene)
      scene.position.sub(bounds.getCenter(new Vector3()))
      this.group.scale.setScalar(0.109 / bounds.getSize(new Vector3()).x)
      this.group.add(scene)
      this.state = 'ready'
    } catch (error) {
      this.state = 'failed'
      console.warn('ISS', error)
    }
  }
  update(sat: Satellite | undefined, date: Date, eye: Vector3, eph: Ephemeris) {
    this.group.visible = false
    if (!sat || sat.id !== 25544 || this.state !== 'ready') return
    const a = satelliteState(sat, date),
      b = satelliteState(sat, new Date(+date + 1000))
    if (!a || !b) return
    const p = xyz(a.position)
    const normal = p.clone().normalize()
    const velocity = xyz(b.position).sub(p)
    const right = normal.clone().cross(velocity).normalize()
    this.group.setRotationFromMatrix(new Matrix4().makeBasis(right, normal, right.clone().cross(normal)))
    this.group.position.subVectors(p, eye)
    this.group.visible = true
    const s = a.position
    const lit = solarVisibility([s.x, s.y, s.z], eph.sun, eph.moon)
    this.sun.position.set(eph.sun[0], eph.sun[2], -eph.sun[1]).sub(p).normalize()
    this.sun.intensity = lit * 3.4
    this.ambient.intensity = 0.55 + lit * 0.48
  }
}
