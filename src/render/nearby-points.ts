import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  MathUtils,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three'
import { vector } from './coordinates'
import { neighborhoodRadiusPc, type Neighbor } from '../astro/neighborhood'
import type { StarId } from '../engine/destinations'
import type { Flight } from './camera'
import { maxGroupSize, regions, StarTiles, type Region } from './star-regions'

export const PC = 3.085677581491367e13
export const LY = 9.4607304725808e12

type Star = { id: StarId; name: string; magnitude: number; local: Vector3; world: Vector3 }
const warm = new Color(1, 0.94, 0.83)
const red = new Color(1, 0.54, 0.35)
const tint = new Color()
function color(row: Pick<Neighbor, 'bpRp' | 'bv'>) {
  const t = row.bpRp === null ? ((row.bv ?? 0.5) + 0.25) / 1.95 : (row.bpRp + 0.3) / 2.95
  return tint
    .setRGB(0.48, 0.69, 1)
    .lerp(warm, MathUtils.clamp(t * 2, 0, 1))
    .lerp(red, MathUtils.clamp(t * 2 - 1, 0, 1))
}

// Positions are offsets from the eye. Preserve precision when a single
// target and the camera are both trillions of km from the Solar System.
export class NearbyPoints {
  readonly stars: Star[]
  readonly pickable: Star[] = []
  readonly group = new Group()
  readonly points
  readonly groups: Region[] = []
  private regions
  private tiles
  private tileByRow
  private offsets
  private indices
  private opacity
  private material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { dpr: { value: 1 }, fade: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 tint;
      attribute float strength;
      attribute float visibility;
      attribute float edge;
      uniform float dpr;
      varying vec3 colorOut;
      varying float size;
      varying float aggregate;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
        aggregate=step(strength,0.);
        if(aggregate>0.){
          size=15.+6.*(-strength);
          colorOut=vec3(.85,.91,1.)*visibility;
        }else{
          float pc=length(position)/3.08567758e13;
          float gain=clamp(2.-log2(max(pc,.000001)),0.,18.)/18.;
          float light=strength*clamp(4./max(pc,1.),.38,1.) + gain;
          float reach=pc/31.;
          float dim=.16+.84/(1.+reach*reach);
          // Soften the outer selection boundary without hiding a nearby
          // source or the focus marker (negative visibility).
          dim*=1.-edge*smoothstep(18.,65.,pc);
          float weight=visibility<0.?1.:visibility*dim;
          size=(5.+21.*light+172.*gain*gain)*(.64+.36*dim);
          colorOut=mix(tint,vec3(1.,.64,.42),.07)*(.16+1.85*light+2.6*gain)*weight;
        }
        gl_PointSize=size*dpr;
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float fade;
      varying vec3 colorOut;
      varying float size;
      varying float aggregate;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=(gl_PointCoord-.5)*size;
        float r=length(p);
        if(aggregate>0.){
          float rim=abs(r-.23*size);
          float ring=.56*(1.-smoothstep(.2,1.05,rim))*smoothstep(.4,1.4,min(abs(p.x),abs(p.y)));
          gl_FragColor=vec4(colorOut*(ring+.73*exp(-r*r/2.)+.16*exp(-r*r/24.)),fade);
          return;
        }
        float core=exp(-dot(p,p)/(.86+.023*size+.00055*size*size));
        float halo=.18*exp(-r*11./size);
        float rays=exp(-min(abs(p.x),abs(p.y))*2.2-r*11./size);
        gl_FragColor=vec4(colorOut*(core+halo+.065*rays),fade);
      }`,
  })
  constructor(rows: Neighbor[]) {
    this.stars = rows.map((row) => ({
      id: row.id,
      name: row.name,
      magnitude: row.g,
      local: vector(row.position).multiplyScalar(PC),
      world: new Vector3(),
    }))
    this.regions = regions(this.stars, PC)
    const capacity = rows.length + this.regions.length
    const g = new BufferGeometry()
    const colors = new BufferAttribute(new Float32Array(capacity * 3), 3)
    const strengths = new Float32Array(capacity)
    const edges = new Float32Array(capacity)
    rows.forEach((row, i) => {
      const pc = this.stars[i].local.length() / PC
      color(row).toArray(colors.array, i * 3)
      // Display ranking only. Gaia G and HYG V are distinct passbands.
      strengths[i] = MathUtils.clamp((16 - row.g + 5 * Math.log10(pc / 10)) * 0.105, 0.15, 1.7)
      edges[i] = 0.76 * MathUtils.smoothstep(pc / neighborhoodRadiusPc, 0.7, 1)
    })
    this.regions.forEach((r, i) => {
      strengths[rows.length + i] = -Math.sqrt(r.count / maxGroupSize)
    })
    this.tiles = new StarTiles(rows, this.stars, (i, row) => {
      color(row).toArray(colors.array, i * 3)
      colors.needsUpdate = true
    })
    this.tileByRow = rows.map((r) => this.tiles.get(r.tile))
    this.offsets = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
    this.indices = new BufferAttribute(new Uint32Array(capacity), 1).setUsage(DynamicDrawUsage)
    this.opacity = new BufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage)
    g.setIndex(this.indices)
    g.setAttribute('position', this.offsets)
    g.setAttribute('tint', colors)
    g.setAttribute('strength', new BufferAttribute(strengths, 1))
    g.setAttribute('edge', new BufferAttribute(edges, 1))
    g.setAttribute('visibility', this.opacity)
    this.points = new Points(g, this.material)
    this.points.frustumCulled = false
    this.group.add(this.points)
  }

  update(f: Flight, sun: Vector3, dpr: number, fade: number, focus?: StarId) {
    const range = f.eye.distanceTo(sun) / PC
    // Prefetch on the way out of the Solar System, before the sky crossfade.
    if (range > 0.00006 && range < 340) this.tiles.update(f, sun, focus)
    this.points.visible = fade > 0
    this.pickable.length = this.groups.length = 0
    if (!fade) return
    this.material.uniforms.fade.value = fade
    this.material.uniforms.dpr.value = dpr
    const detail = 1 - MathUtils.smoothstep(range, 100, 340)
    const summary = MathUtils.smoothstep(range, 160, 340) * (1 - MathUtils.smoothstep(range, 360, 840))
    // At a group marker a constituent occupies the very same pixel. Only
    // one level may receive a click, apart from an explicit focus target.
    const grouped = summary > 0.3
    let used = 0
    const push = (i: number, world: Vector3, weight: number) => {
      this.indices.setX(used++, i)
      this.offsets.setXYZ(i, world.x - f.eye.x, world.y - f.eye.y, world.z - f.eye.z)
      this.opacity.setX(i, weight)
    }
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i]
      s.world.copy(s.local).applyQuaternion(f.inertial).add(sun)
      if (!detail && !focus) continue
      const selected = focus === s.id
      const weight = detail * (this.tileByRow[i]?.weight ?? 1)
      if (selected || weight > 0) push(i, s.world, selected ? -1 : weight)
      if (selected || (!grouped && weight > 0.32)) this.pickable.push(s)
    }
    if (summary) {
      this.regions.forEach((r, i) => {
        push(this.stars.length + i, r.world, summary)
        if (grouped) this.groups.push(r)
      })
    }
    this.points.visible = used > 0
    this.points.geometry.setDrawRange(0, used)
    if (used) this.offsets.needsUpdate = this.indices.needsUpdate = this.opacity.needsUpdate = true
  }
}
