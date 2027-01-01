#version 300 es
precision highp float;
precision highp int;
// Shared toolkit for sculpting characters as signed-distance fields.
// Each creature file supplies:  vec2 map(vec3 p)  ->  (distance, material id)
uniform vec2 uRes;
uniform vec4 uView;      // centre x, centre y, half-height in world units, yaw (radians)
uniform float uPitch;
uniform float P[48];     // pose channels, animated per frame by the driver
uniform int uPass;       // 0 = shaded value + material, 1 = normal + depth
out vec4 outColor;

mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ return noise(p)*.55+noise(p*2.1+3.)*.28+noise(p*4.3+7.)*.17; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float sphere(vec3 p,float r){ return length(p)-r; }
float ell(vec3 p,vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float torus(vec3 p,float R,float r){ return length(vec2(length(p.xz)-R,p.y))-r; }
// Capsule whose radius tapers from a to b
float limb(vec3 p,vec3 a,vec3 b,float ra,float rb){
  vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  return length(pa-ba*h)-mix(ra,rb,h);
}
// Radius of a bell profile at height t (0 = lip, 1 = crown)
float bellR(float t){
  t=clamp(t,0.,1.);
  return mix(1.,.72,smoothstep(0.,.16,t))-.12*smoothstep(.16,.62,t)-.1*smoothstep(.55,.85,t)-.46*smoothstep(.84,1.02,t);
}
// Hollow bell: lip at y=0, crown at y=h
float bell(vec3 p,float h,float R,float th){
  float t=p.y/h; float r=length(p.xz);
  float d=(r-bellR(t)*R)*.8;
  float shell=abs(d+th)-th;
  float cap=max(p.y-h,-p.y);
  return max(shell,cap);
}
void U(inout vec2 a,float d,float m){ if(d<a.x) a=vec2(d,m); }

vec2 map(vec3 p);
// Creature surface detail: may swap the material (patina, glow) and nudge the light value
void detail(vec3 p,vec3 n,inout float mat,inout float lit);

vec3 normalAt(vec3 p){
  vec2 e=vec2(.0035,-.0035);
  return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/(.5*uRes.y);
  vec3 ro=vec3(uView.xy+uv*uView.z,6.), rd=vec3(0,0,-1);
  mat2 X=rot(uPitch), Y=rot(uView.w);
  ro.yz=X*ro.yz; rd.yz=X*rd.yz; ro.xz=Y*ro.xz; rd.xz=Y*rd.xz;
  float t=0.; vec2 h=vec2(1,0); bool hit=false;
  for(int i=0;i<110;i++){ h=map(ro+rd*t); if(h.x<.002){hit=true;break;} t+=h.x*.75; if(t>12.)break; }
  if(!hit){ outColor=vec4(0); return; }
  vec3 p=ro+rd*t, n=normalAt(p);
  // Back to view space so the key light is always upper-left, per the art bible
  vec3 vn=n; vn.xz=transpose(Y)*vn.xz; vn.yz=transpose(X)*vn.yz;
  if(uPass==1){ outColor=vec4(vn*.5+.5, t/12.); return; }
  float ao=1.; for(int i=1;i<5;i++){ float s=float(i)*.09; ao-=max(0.,s-map(p+n*s).x)*.62/float(i); }
  ao=clamp(ao,0.,1.);
  vec3 L=normalize(vec3(-.58,.62,.52));
  vec3 Lw=L; Lw.yz=X*Lw.yz; Lw.xz=Y*Lw.xz;
  float sh=1.; { float s=.05; for(int i=0;i<14;i++){ float d=map(p+n*.02+Lw*s).x; sh=min(sh,8.*d/s); s+=clamp(d,.05,.3); if(sh<.02||s>3.)break; } sh=clamp(sh,0.,1.); }
  float dif=clamp(dot(vn,L),0.,1.);
  float mat=h.y;
  float spec=pow(clamp(dot(reflect(-L,vn),vec3(0,0,1)),0.,1.),18.);
  float rim=pow(1.-clamp(vn.z,0.,1.),3.)*clamp(.3-vn.x,0.,1.);
  float metal=(mat<3.5)?1.:0.;
  float lit=.14+.66*dif*mix(.35,1.,sh)+.2*clamp(vn.y*.5+.5,0.,1.);
  lit*=mix(.42,1.,ao);
  lit+=metal*spec*.55*sh+rim*.1;
  detail(p,vn,mat,lit);
  outColor=vec4(clamp(lit,0.,1.),mat/32.,0.,1.);
}
