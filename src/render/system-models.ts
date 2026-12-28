import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Euler,
  LineBasicMaterial,
  LineLoop,
  MathUtils,
  Mesh,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { SUN_RADIUS_KM } from '../astro/shadow'
import { hosts, type Host, type Exoplanet, type ExoplanetId } from '../astro/exoplanets'
import { AU, type StarId } from '../engine/destinations'
import { EARTH } from './coordinates'
import type { Flight } from './camera'
import { diskPixels, pointWeight } from './worlds'

const sphere = new SphereGeometry(1, 128, 80)
const circle = new BufferGeometry().setFromPoints(
  Array.from({ length: 768 }, (_, i) => {
    const phase = (i * Math.PI) / 384
    return new Vector3(Math.cos(phase), Math.sin(phase), 0)
  }),
)
const point = new BufferGeometry().setFromPoints([new Vector3()])

// Keep the planet surface neutral. The only planet-specific geometry is the
// measured radius. Illumination follows the illustrative arrangement below.
function body(radius: number, kelvin = 0) {
  const mesh = new Mesh(
    sphere,
    new ShaderMaterial({
      uniforms: {
        temperature: { value: kelvin },
        light: { value: new Vector3() },
        resolved: { value: 1 },
      },
      vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 n;
      varying vec3 v;
      void main(){
        n=mat3(modelMatrix)*normal;
        v=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
      fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float temperature;
      uniform float resolved;
      uniform vec3 light;
      varying vec3 n;
      varying vec3 v;
      // Band-limit illustrative stellar granulation as the disk recedes.
      float sampleCell(vec3 p){
        p=fract(p*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float granules(vec3 p){
        vec3 a=floor(p),t=fract(p);
        t=t*t*(3.-2.*t);
        vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
        float s=mix(
          mix(mix(sampleCell(a),sampleCell(a+x),t.x),mix(sampleCell(a+y),sampleCell(a+x+y),t.x),t.y),
          mix(mix(sampleCell(a+z),sampleCell(a+x+z),t.x),mix(sampleCell(a+y+z),sampleCell(a+x+y+z),t.x),t.y),t.z);
        return (s-.5)*(1.-smoothstep(.65,1.8,length(fwidth(p))));
      }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 N=normalize(n);
        float mu=max(0.,dot(N,normalize(v)));
        vec3 c;
        if(temperature>0.){
          vec3 tone=mix(vec3(1.,.34,.12),vec3(1.,.95,.79),smoothstep(2200.,5800.,temperature));
          float flux=.07*granules(15.*N)+.16*granules(92.*N)+.36*granules(276.*N);
          c=mix(vec3(1.,.95,.79),tone*(.38+.66*sqrt(mu)+flux),resolved);
        }else{
          float day=max(0.,dot(N,light));
          c=vec3(.078)+vec3(.91,.855,.79)*pow(day,.62)+.1*pow(1.-mu,4.);
        }
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
  mesh.scale.setScalar(radius)
  mesh.visible = false
  return mesh
}
function glow(radius: number, kelvin: number) {
  const mesh = new Mesh(
    sphere,
    new ShaderMaterial({
      side: BackSide,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      uniforms: { warmth: { value: MathUtils.smoothstep(kelvin, 2200, 5800) } },
      vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 toCenter;
      varying vec3 ray;
      void main(){
        toCenter=mat3(viewMatrix)*modelMatrix[3].xyz/length(modelMatrix[0].xyz);
        vec4 mv=modelViewMatrix*vec4(position,1.);
        ray=mv.xyz;
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
      fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec3 toCenter;
      varying vec3 ray;
      uniform float warmth;
      void main(){
        #include <logdepthbuf_fragment>
        float x=max(0.,2.*length(cross(toCenter,normalize(ray)))-1.);
        vec3 tint=mix(vec3(1.,.28,.08),vec3(1.,.74,.44),warmth);
        gl_FragColor=vec4(tint,.34*exp(-62.*x)+.18*exp(-6.*x));
      }`,
    }),
  )
  mesh.scale.setScalar(2 * radius)
  mesh.visible = false
  return mesh
}
function illustration(p: Exoplanet, index: number) {
  // The node and instantaneous phase are intentionally unspecified. Space
  // markers around each circle so the default view can separate neighbors.
  const phase =
    (p.radius ? [1.32, 3.97, -0.37, 2.87, 4.93, 1.91, 0.75] : [4.51, 1.13])[index] ?? index * 2.4
  const axis = p.axis.value * AU
  const ring = new LineLoop(circle, new LineBasicMaterial({ transparent: true, depthWrite: false }))
  ring.scale.setScalar(axis)
  const marker = new Points(
    point,
    new ShaderMaterial({
      uniforms: { size: { value: 0 }, opacity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float size;
        void main(){
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
          gl_PointSize=size;
        }`,
      fragmentShader: `
        #include <logdepthbuf_pars_fragment>
        uniform float opacity;
        void main(){
          #include <logdepthbuf_fragment>
          float r=length(gl_PointCoord-.5);
          gl_FragColor=vec4(vec3(1.),opacity*(1.-smoothstep(.32,.5,r)));
        }`,
    }),
  )
  ring.visible = marker.visible = false
  const model = p.radius ? body(p.radius.value * EARTH) : undefined
  return {
    p,
    ring,
    marker,
    model,
    world: new Vector3(),
    offset: new Vector3(Math.cos(phase), Math.sin(phase), 0).multiplyScalar(axis),
    visible: false,
  }
}

type Source = { world: Vector3 }
export class SystemModels {
  private plane = new Quaternion()
  private ready = false
  private stars = new Map<
    Host,
    { source: Source; model: ReturnType<typeof body>; halo: ReturnType<typeof glow> }
  >()
  readonly planets = new Map<ExoplanetId, ReturnType<typeof illustration>>()
  local?: Host
  selected?: string

  constructor(scene: Scene, nearby: Map<StarId, Source>) {
    for (const host of Object.values(hosts)) {
      if (!host) continue
      const source = nearby.get(host.id)
      if (!source) continue
      const model = body(host.radius.value * SUN_RADIUS_KM, host.temperature.value)
      const halo = glow(model.scale.x, host.temperature.value)
      scene.add(model, halo)
      this.stars.set(host, { source, model, halo })
      host.planets.forEach((p, index) => {
        const planet = illustration(p, index)
        this.planets.set(p.id, planet)
        scene.add(planet.ring, planet.marker)
        if (planet.model) scene.add(planet.model)
      })
    }
  }

  update(f: Flight, visible: boolean, orbits: boolean, dpr: number, anchor: string) {
    // Fix the diagram in the inertial frame at startup. Camera drag then
    // rotates around it, and Back reproduces the same layout on either side.
    if (!this.ready) {
      this.plane
        .copy(f.inertial)
        .invert()
        .multiply(f.camera.quaternion)
        .multiply(new Quaternion().setFromEuler(new Euler(0.58, 0.1, -0.38)))
      for (const planet of this.planets.values()) planet.offset.applyQuaternion(this.plane)
      this.ready = true
    }
    this.local = undefined
    const basis = f.inertial.clone().multiply(this.plane)
    for (const [host, { source, model, halo }] of this.stars) {
      model.position.subVectors(source.world, f.eye)
      const distance = model.position.length()
      const fade = visible ? 1 - MathUtils.smoothstep(distance, 8e7, 2.5e8) : 0
      const diameter = diskPixels(model.scale.x, distance, f.camera.fov)
      model.visible = visible && diameter > 1
      model.material.uniforms.resolved.value = MathUtils.smoothstep(diameter, 10, 38)
      halo.visible = model.visible && diameter > 15
      halo.position.copy(model.position)
      if (fade > 0.1) this.local = host
      for (const p of host.planets) {
        const planet = this.planets.get(p.id)!
        const { ring, marker, model: surface, world, offset } = planet
        const active = (this.selected ?? anchor) === p.id
        planet.visible = fade > 0.1
        ring.visible = orbits && fade > 0
        marker.visible = fade > 0
        if (surface) surface.visible = false
        if (!fade) continue
        ring.position.copy(model.position)
        ring.quaternion.copy(basis)
        ring.material.opacity = fade * (active ? 0.94 : 0.38)
        world.copy(offset).applyQuaternion(f.inertial).add(source.world)
        marker.position.subVectors(world, f.eye)
        const size = surface ? diskPixels(surface.scale.x, marker.position.length(), f.camera.fov) : 0
        marker.material.uniforms.opacity.value = pointWeight(size) * fade
        marker.material.uniforms.size.value = dpr * (active ? 11 : 7)
        if (surface && size > 0.6) {
          surface.visible = true
          surface.position.copy(marker.position)
          surface.material.uniforms.light.value.subVectors(source.world, world).normalize()
        }
      }
    }
  }
}
