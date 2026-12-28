// Vertex coordinates stay body-relative for the ellipsoid, rings and shadow tests.
export const planetVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 local, modelRay;
varying vec2 texcoord;
uniform vec3 axesKm;
void main(){
  local=position*axesKm;
  texcoord=uv;
  modelRay=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(modelRay,1.);
  #include <logdepthbuf_vertex>
}`

const shared = /* glsl */ `
#include <logdepthbuf_pars_fragment>
varying vec3 local, modelRay;
varying vec2 texcoord;
uniform vec3 axesKm, lightDir, observer;
uniform float exposure, ringMix;
uniform vec2 extent;
uniform sampler2D profile;

vec3 display(vec3 light){
  vec3 c=max(light*exposure,vec3(0.));
  c=c*(1.+c*.13)/(1.+c);
  return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
}
vec4 bands(float r){
  float u=(r-extent.x)/(extent.y-extent.x);
  return texture2D(profile,vec2(clamp(u,0.,1.),.5))*step(0.,u)*step(u,1.);
}
`
export const planetFragment =
  shared +
  /* glsl */ `
uniform sampler2D atlas, preview;
uniform vec3 airTint, fallback;
uniform float air, ringed, ambient, iceGiant, previewMix, detailMix;
uniform vec4 blockers[4];
uniform float sunAngle;

void main(){
  #include <logdepthbuf_fragment>
  vec3 n=normalize(local/(axesKm*axesKm));
  vec3 sight=normalize(observer-local);
  float mu=max(0.,dot(n,sight));
  float s=dot(n,lightDir);
  float shadow=1.;
  // Seek the intersection of the ray towards the Sun with the equatorial sheet.
  if(ringed>0. && abs(lightDir.y)>.00001){
    float t=-local.y/lightDir.y;
    if(t>0.){
      float a=bands(length((local+t*lightDir).xz)).a;
      shadow*=mix(1.,.04,ringMix*(1.-pow(max(.002,1.-a),.56/max(.055,abs(lightDir.y)))));
    }
  }
  for(int i=0;i<4;i++){
    vec4 body=blockers[i];
    if(body.w<=0.)break;
    vec3 toBody=body.xyz-local;
    float t=dot(toBody,lightDir);
    if(t>0.){
      float penumbra=max(1.,t*sunAngle);
      float sep=length(toBody-lightDir*t);
      float covered=min(1.,body.w*body.w/(penumbra*penumbra));
      shadow*=1.-covered*(1.-smoothstep(abs(body.w-penumbra),body.w+penumbra,sep));
    }
  }
  vec3 albedo=pow(texture2D(atlas,texcoord).rgb,vec3(2.2));
  if(detailMix<1.){
    vec3 coarse=pow(texture2D(preview,texcoord).rgb,vec3(2.2));
    albedo=mix(mix(fallback,coarse,previewMix),albedo,detailMix);
  }
  // Temper the exaggerated blue of the illustrative Neptune atlas. This
  // is a display adjustment, not calibrated multispectral photometry.
  if(iceGiant>0.){
    float cloud = dot(albedo,vec3(.2126,.7152,.0722));
    albedo=mix(albedo,(.22+cloud)*vec3(.51,1.08,1.22),.78);
  }
  float day=smoothstep(-.105,.18,s);
  float haze=pow(1.-mu,3.);
  vec3 sky=air*(.33*haze+.06*pow(1.-mu,1.6))*airTint*day;
  float diffuse=1.94*max(0.,s)+.13*day;
  vec3 radiance=albedo*(shadow*diffuse+ambient)+sky*(.16+.84*shadow);
  gl_FragColor=vec4(display(radiance),1.);
}`
export const ringFragment =
  shared +
  /* glsl */ `
uniform vec3 shape;
void main(){
  #include <logdepthbuf_fragment>
  vec4 ring=bands(length(local.xz));
  // Planet umbra on the rings. Stretch to a sphere to include Saturn's flattening.
  vec3 p=local/shape, d=normalize(lightDir/shape);
  float t=max(0.,dot(-p,d));
  float lit=smoothstep(.991,1.009,length(p+t*d));
  vec3 v=normalize(observer-local);
  bool backlit=v.y*lightDir.y<0.;
  float side=backlit?.36:1.;
  float a=1.-pow(max(.002,1.-ring.a),.4/max(.03,abs(v.y)));
  vec3 base=pow(ring.rgb,vec3(2.2));
  float brightness=.04+side*lit*(.7+1.32*sqrt(abs(lightDir.y)));
  gl_FragColor=vec4(display(base*brightness),a*ringMix);
}`
