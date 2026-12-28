import {
  AdditiveBlending,
  BufferGeometry,
  DataTexture,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import { GALACTIC_TO_LOCAL, localToGalactic } from '../astro/galactic-frame'
import type { Flight } from './camera'
import { PC } from './nearby-points'

const side = 2048
const fieldBytes = side * side * 4
const vertexShader = `
  varying vec2 coord;
  void main(){
    coord=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`

// Integrate a stratified, absorbing volume along each camera ray in kpc.
// The disk, young associations, dust and bar have independent scale heights.
// Restrict the integration segment to the disk to resolve it even from above.
const volume = `
  uniform mat4 rays;
  uniform vec3 eye;
  uniform sampler2D field;
  varying vec2 coord;
  void main(){
    vec3 ray=normalize((rays*vec4(coord*2.-1.,-1.,1.)).xyz);
    vec3 inv=1./(ray+1.e-8);
    vec3 dims=vec3(18.,18.,2.2);
    vec3 a=(-dims-eye)*inv,b=(dims-eye)*inv;
    vec3 lo=min(a,b),hi=max(a,b);
    float start=max(0.,max(lo.x,max(lo.y,lo.z)));
    float end=min(hi.x,min(hi.y,hi.z));
    if(start>=end){gl_FragColor=vec4(0.);return;}
    float stepSize=(end-start)/48.;
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float t=start+stepSize*mix(.5,jitter,smoothstep(.12,.6,stepSize));
    vec3 light=vec3(0.);
    vec3 trans=vec3(1.);
    float lod=clamp(log2(max(.01,stepSize*length(ray.xy)*4.)),0.,2.);
    for(int k=0;k<48;k++){
      vec3 p=eye+t*ray;
      vec4 f=textureLod(field,.5+p.xy/36.,lod);
      vec4 density=f*f*exp2(-p.z*p.z*vec4(5.5,35.,96.,1.42));
      vec3 flux=vec3(.62,.54,.51)*density.x
               +vec3(1.4,2.,3.2)*density.y
               +vec3(1.7,.95,.48)*density.w;
      vec3 attenuation=exp2(-stepSize*(density.z*vec3(10.,12.5,16.)+density.x*.85));
      light+=stepSize*trans*flux*(.5+.5*attenuation);
      trans*=attenuation;
      t+=stepSize;
    }
    float exposure=.59+.51*smoothstep(.02,.52,abs(ray.z));
    gl_FragColor=vec4(1.-exp(-light*exposure),1.);
  }`

// These particles represent fluctuations in luminosity. Only the separate
// Gaia/HYG layer has catalog IDs and participates in hit testing.
function tracers(buffer: ArrayBuffer) {
  const geo = new BufferGeometry()
  const records = new InterleavedBuffer(new Int16Array(buffer, fieldBytes), 4)
  geo.setAttribute('position', new InterleavedBufferAttribute(records, 3, 0))
  geo.setAttribute('encoded', new InterleavedBufferAttribute(records, 1, 3))
  const particles = new Points(
    geo,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: {
        eye: { value: new Vector3() },
        viewGal: { value: new Matrix4() },
        fade: { value: 0 },
        dpr: { value: 1 },
        range: { value: 0 },
        sampling: { value: 1 },
      },
      vertexShader: `
      attribute float encoded;
      uniform float fade,dpr,range,sampling;
      uniform vec3 eye;
      uniform mat4 viewGal;
      varying vec3 color;
      void main(){
        float bits=mod(encoded,65536.);
        float blue=mod(bits,256.)/255.;
        float strength=mod(floor(bits/256.),128.)/127.;
        float nearby=step(32768.,bits);
        vec3 delta=position*.001-eye;
        float dist=length(delta);
        vec4 p=viewGal*vec4(delta,0.);
        gl_Position=projectionMatrix*vec4(p.xyz*1.e8,1.);
        float close=clamp(2./max(.08,dist),1.,6.);
        float size=(1.55+strength*2.2)*sqrt(close);
        gl_PointSize=dpr*size;
        vec3 tint=mix(vec3(1.,.72,.52),vec3(.45,.72,1.),blue);
        float brightness=(.055+.48*strength*strength)*sqrt(close);
        // Foreshortening increases the number of tracers per pixel.
        // Dim the most crowded sightlines, especially across the dust lane.
        float angle=abs(delta.z)/max(dist,.001);
        float dust=exp(-.064*min(dist,55.)*exp(-position.z*position.z*.000014));
        float crowd=mix(.30*dust,1.,smoothstep(.0,.54,angle));
        brightness*=mix(1.,crowd*sampling,smoothstep(3.,35.,dist));
        float nearFade=1.-nearby*smoothstep(1.6,8.,range);
        color=fade*tint*brightness*nearFade*smoothstep(.025,.16,dist);
      }`,
      fragmentShader: `
      varying vec3 color;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=dot(p,p);
        gl_FragColor=vec4(color*(exp(-30.*r)+.08*exp(-12.*r)),1.);
      }`,
    }),
  )
  particles.frustumCulled = false
  particles.renderOrder = -8
  return particles
}

function screen(fragmentShader: string, uniforms: ShaderMaterial['uniforms']) {
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthWrite: false,
      depthTest: false,
    }),
  )
  mesh.frustumCulled = false
  return mesh
}

export class MilkyWay {
  private pass = new Scene()
  private field = screen(volume, {
    rays: { value: new Matrix4() },
    eye: { value: new Vector3() },
    field: { value: null },
  })
  private target = new WebGLRenderTarget(1, 1, { depthBuffer: false })
  private background = screen(
    `
    varying vec2 coord;
    uniform sampler2D light;
    uniform float fade;
    void main(){gl_FragColor=vec4(texture2D(light,coord).rgb,fade);}
  `,
    { light: { value: this.target.texture }, fade: { value: 0 } },
  )
  private particles?: ReturnType<typeof tracers>
  private previous = new Matrix4()
  private origin = new Vector3()
  fade = 0
  failed = false

  constructor(scene: Scene, renderer: WebGLRenderer, f: Flight) {
    this.pass.add(this.field)
    this.background.visible = false
    this.background.material.transparent = true
    this.background.material.blending = AdditiveBlending
    this.background.renderOrder = -9
    scene.add(this.background)
    void this.load(scene, renderer, f).catch((error) => {
      console.error(error)
      this.failed = true
    })
  }
  private async load(scene: Scene, renderer: WebGLRenderer, f: Flight) {
    const response = await fetch(import.meta.env.BASE_URL + 'galaxy/model.bin.gz')
    if (!response.ok || !response.body) throw Error('Galaxy model unavailable')
    const decoded = response.body.pipeThrough(new DecompressionStream('gzip'))
    const buffer = await new Response(decoded).arrayBuffer()
    if (buffer.byteLength !== fieldBytes + 220000 * 8) throw Error('Invalid galaxy model')
    const density = new DataTexture(new Uint8Array(buffer, 0, fieldBytes), side, side)
    density.generateMipmaps = true
    density.minFilter = LinearMipmapLinearFilter
    density.magFilter = LinearFilter
    density.needsUpdate = true
    this.field.material.uniforms.field.value = density
    const points = tracers(buffer)
    points.visible = false
    // Let the GPU prepare the volume while the Earth maps are loading.
    // The volume and its composite use different output color spaces.
    renderer.initTexture(density)
    renderer.setRenderTarget(this.target)
    try {
      void renderer.compileAsync(this.pass, f.camera)
    } finally {
      renderer.setRenderTarget(null)
    }
    void renderer.compileAsync(this.background, f.camera, scene)
    void renderer.compileAsync(points, f.camera, scene)
    this.particles = points
    scene.add(points)
  }

  update(renderer: WebGLRenderer, f: Flight, sun: Vector3, dpr: number) {
    if (!this.particles) return
    const range = f.distance / PC
    this.fade = MathUtils.smootherstep(Math.log(range), Math.log(45), Math.log(350))
    this.particles.visible = this.background.visible = this.fade > 0
    if (!this.fade) return
    const camera = f.camera
    const eye = localToGalactic(
      f.eye.clone().sub(sun).applyQuaternion(f.inertial.clone().invert()).divideScalar(PC),
    ).multiplyScalar(0.001)
    const rotation = camera.quaternion.clone().invert().multiply(f.inertial).multiply(GALACTIC_TO_LOCAL)
    const points = this.particles.material.uniforms
    points.eye.value.copy(eye)
    points.dpr.value = dpr
    points.sampling.value = Math.min(1, (innerHeight / 1000) ** 1.65)
    points.fade.value = this.background.material.uniforms.fade.value = this.fade
    points.range.value = range * 0.001
    const matrix: Matrix4 = points.viewGal.value.makeRotationFromQuaternion(rotation)
    const uniforms = this.field.material.uniforms
    const rays: Matrix4 = uniforms.rays.value
      .copy(matrix)
      .transpose()
      .multiply(camera.projectionMatrixInverse)
    uniforms.eye.value.copy(eye)
    // Keep the expensive volume pass independent of Retina pixel density.
    // Stationary views reuse the result even as the Earth frame rotates.
    const ratio = Math.min(1, Math.sqrt(1000000 / (innerWidth * innerHeight)))
    const width = Math.round(innerWidth * ratio),
      height = Math.round(innerHeight * ratio)
    if (
      this.target.width === width &&
      this.target.height === height &&
      eye.distanceToSquared(this.origin) < 1e-14 &&
      rays.elements.every((v, i) => Math.abs(v - this.previous.elements[i]) < 1e-9)
    )
      return
    this.target.setSize(width, height)
    this.previous.copy(rays)
    this.origin.copy(eye)
    renderer.setRenderTarget(this.target)
    try {
      renderer.render(this.pass, camera)
    } finally {
      renderer.setRenderTarget(null)
    }
  }
}
