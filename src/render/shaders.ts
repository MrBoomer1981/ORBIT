export const objectVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vNormal, vPosition;
varying vec2 coord;
void main(){
  coord = uv;
  vNormal = normalize(mat3(modelMatrix)*normal);
  vPosition = (modelMatrix*vec4(position,1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPosition,1.);
  #include <logdepthbuf_vertex>
}`

const header = /* glsl */ `
#include <logdepthbuf_pars_fragment>
varying vec3 vNormal, vPosition;
varying vec2 coord;
uniform vec3 sunlight, eye, lunar, solarPosition;
uniform float exposure;
uniform sampler2D dayMap, nightMap, clouds, luna, sunMap;
uniform float haze, cloudCover, nightLights, moonLight;
uniform float dayMix, moonMix, sunMix;

// Monotonic HDR shoulder with a linear toe. Return display-encoded sRGB.
vec3 display(vec3 x) {
  x *= exposure;
  x = x*(1.+x*.14)/(1.+x);
  return mix(x*12.92,1.055*pow(max(x,0.),vec3(.4166667))-.055,step(.0031308,x));
}
float sq(float x){return x*x;}
float visibleSun(vec3 m,vec3 s,float radius) {
  float im=inversesqrt(dot(m,m)), isun=inversesqrt(dot(s,s));
  float rm=radius*im, rs=695700.*isun;
  // Chord length remains accurate near alignment. Skip all inverse trig
  // outside the angular diameter of the larger disk.
  float chord=length(m*im-s*isun);
  if(chord>=2.*max(rm,rs)) return 1.;
  // Circle intersection in units of the Sun's angular radius.
  float a=asin(rs), r=asin(rm)/a, d=2.*asin(.5*chord)/a;
  if(d>=1.+r) return 1.;
  if(d<=abs(1.-r)) return max(0.,1.-r*r);
  float x=(d*d+(1.-r)*(1.+r))/(2.*d);
  float area=acos(clamp(x,-1.,1.))+r*r*acos(clamp((d-x)/r,-1.,1.))
             -d*sqrt(max(0.,1.-x*x));
  return clamp(1.-area/3.14159265,0.,1.);
}
`
export const surface =
  header +
  /* glsl */ `
void main(){
  #include <logdepthbuf_fragment>
  vec3 n=normalize(vNormal/vec3(1.,.993306,1.));
  vec3 view=normalize(-vPosition);
  float mu=clamp(dot(view,n),0.,1.);
  float cosSun=dot(n,sunlight);
  vec3 p=vPosition+eye;
  float solar=visibleSun(lunar-p,solarPosition-p,1737.4);
  float day=smoothstep(-.105,.18,cosSun)*solar;
  float incident=max(0.,cosSun)*solar;
  float twilight=smoothstep(-.23,.12,cosSun)*solar;
  float path=inversesqrt(mu*mu+.0025);
  vec2 uv=coord;
  uv.y+=.000534*sin((uv.y-.5)*6.2831853);
  vec3 map=mix(vec3(.18,.33,.51),texture2D(dayMap,uv).rgb,dayMix);
  float water=smoothstep(.018,.075,map.b-max(map.r,map.g));
  vec3 land=pow(map,vec3(2.2))*1.28;
  land=mix(land, vec3(.005,.031,.083)+land*1.1,water);
  // Cloud shell at an effective altitude of 7 km with parallax and cast shadows.
  vec3 east=normalize(vec3(n.z,0.,-n.x));
  vec3 north=cross(n,east);
  vec2 px=vec2(.000175/max(.05,length(n.xz)),.00035);
  vec2 wind=px*vec2(dot(view,east),dot(view,north))*path;
  vec2 shadow=px*vec2(dot(sunlight,east),dot(sunlight,north))/max(.09,cosSun);
  float cloud=texture2D(clouds,uv+wind).r*cloudCover;
  float shade=texture2D(clouds,uv+shadow).r*cloudCover;
  float depth=1.-exp(-cloud*2.35);
  float glint=pow(max(0.,dot(n,normalize(sunlight+view))),155.);
  vec3 direct=vec3(1.,.98,.94)*mix(vec3(1.,.50,.24),vec3(1.),smoothstep(0.,.24,cosSun)*haze+1.-haze);
  vec3 sunlit=land*(1.-.62*shade)+vec3(1.,.91,.73)*water*glint*.79;
  vec3 cloudLit=vec3(.96,.986,1.)*(.46+.76*cloud);
  sunlit=mix(sunlit,cloudLit,depth);
  vec3 light=sunlit*direct*(incident*1.82+day*.19);
  vec3 base=vec3(.00028,.00064,.0015)+sunlit*vec3(.002,.004,.009);
  float lamps=texture2D(nightMap,uv).r*nightLights;
  float soft=texture2D(nightMap,uv,2.).r*nightLights;
  vec3 cities=(vec3(1.,.54,.18)*lamps*1.95+vec3(1.,.29,.072)*soft*.63)
    *(1.-smoothstep(-.19,.075,cosSun))*(1.-depth*.58);
  // Slant column of an exponential atmosphere (finite tangent path).
  float cosA=dot(-view,sunlight);
  float rayleigh=.75*(1.+cosA*cosA);
  float mie=.36/pow(max(.04,1.64-1.6*cosA),1.5);
  vec3 tau=vec3(.0058,.0135,.0331)*8.*path;
  vec3 trans=exp(-tau*.69*haze);
  vec3 air=(1.-trans)*(vec3(.23,.44,.82)*rayleigh+.025*mie);
  float horizon=pow(1.-mu,4.);
  vec3 sky=air*(.21+.76*horizon)*twilight;
  sky+=horizon*twilight*vec3(.12,.39,.85)*haze;
  sky+=vec3(.15,.041,.009)*exp(-sq((cosSun+.039)*14.))*horizon*haze;
  gl_FragColor=vec4(display((base+light+cities)*trans+sky),1.);
}`

// Integrate an approximate exponential density column on grazing rays outside the disk.
export const atmosphere =
  header +
  /* glsl */ `
void main() {
  #include <logdepthbuf_fragment>
  vec3 stretch=vec3(1.,1.00336409,1.);
  vec3 ray=normalize(vPosition*stretch);
  vec3 p=eye*stretch;
  vec3 tangent=p-ray*dot(ray,p);
  float h=max(0.,length(tangent)-6378.137);
  vec3 n=normalize(tangent);
  float mu=dot(n,sunlight);
  float phase=dot(ray,sunlight);
  float rayleigh=.75*(1.+phase*phase);
  float mie=.36/pow(max(.04,1.64-1.6*phase),1.5);
  float day=smoothstep(-.25,.25,mu);
  vec3 tau=vec3(.0058,.0135,.0331)*566.*exp(-h/8.);
  vec3 air=(1.-exp(-tau))*(vec3(.24,.58,1.)*rayleigh+.11*mie);
  air+=.11*exp(-h/32.)*vec3(.038,.20,.63);
  air+=vec3(.18,.041,.008)*exp(-sq((mu+.03)*14.)-h/16.);
  gl_FragColor=vec4(display(air*(day+.001)*haze),1.-smoothstep(75.,155.,h));
}`

export const moonSurface =
  header +
  /* glsl */ `
void main(){
  #include <logdepthbuf_fragment>
  vec3 albedo=mix(vec3(.19),pow(texture2D(luna,coord).rgb,vec3(2.2)),moonMix);
  float mu=max(0.,dot(normalize(vNormal),normalize(solarPosition-lunar)));
  // Evaluate the Earth shadow across the disk, including partial eclipses.
  vec3 p=vPosition+eye;
  vec3 stretch=vec3(1.,1.00336409,1.);
  float light=visibleSun(-p*stretch,(solarPosition-p)*stretch,6378.137);
  gl_FragColor=vec4(display(albedo*(.008+mu*light)),1.);
}`

export const sunSurface =
  header +
  /* glsl */ `
void main(){
  #include <logdepthbuf_fragment>
  float mu=clamp(dot(normalize(vNormal),normalize(-vPosition)),0.,1.);
  vec3 activityMap=texture2D(sunMap,coord).rgb;
  vec3 energy=vec3(2.05,1.2,.51)*(.5+1.4*mix(.5,activityMap.g,sunMix));
  gl_FragColor=vec4(display(energy*(.4+.6*mu)),1.);
}`

export const dotVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 tint;
attribute float radius;
varying vec3 vColor;
uniform float dpr;
void main(){
  vColor=tint;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_PointSize=radius*dpr;
  #include <logdepthbuf_vertex>
}`
export const dotFragment = /* glsl */ `
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
uniform float intensity;
void main(){
  #include <logdepthbuf_fragment>
  float d=distance(gl_PointCoord,vec2(.5))*2.;
  float strength=exp(-5.*d*d)+.085*exp(-1.5*d*d);
  gl_FragColor=vec4(vColor,intensity*strength);
}`
