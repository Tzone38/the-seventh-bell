// GLOOM-MOTH: a pale moth that drinks lantern light. Its abdomen is a small cracked bell with a trapped flame.
// P0 flap  P1 bob  P2 pitch  P3 curl  P4 glow  P5 sway  P6 crumple
// Materials: 1 bronze 2 verdigris 4 wing ash 5 fur 6 dark 7 glow amber 8 eye glow 9 wing dark 10 wing pale
vec3 W; float wingEdge(vec2 q,float big){
  // q.x runs root -> tip, q.y along the body
  float top=mix(.16,.72,smoothstep(0.,1.05,q.x))*big+.06;
  float bot=-mix(.1,.5,smoothstep(0.,.8,q.x))*big;
  float tip=1.5*big+.1*sin(q.y*9.)-.18*abs(q.y-.2);
  float d=max(max(q.y-top,bot-q.y),q.x-tip);
  d+=.035*sin(q.y*16.+q.x*4.)*smoothstep(.7,1.4,q.x);      // ragged hem
  d=max(d,-(length(vec2(q.x-1.22*big,(q.y-.1)*1.4))-.055));  // moth-eaten hole
  return max(d,-q.x);
}
float wing(vec3 p,float side,float upper){
  p-=vec3(0.,.28-.18*(1.-upper),side*.13);
  p.z*=side;
  float a=(upper>.5?P[0]:P[0]*.72-.12);
  p.yz=rot(-a)*p.yz;
  p.xy=rot(upper>.5?-.52-.25*P[6]:.62+.4*P[6])*p.xy;
  // local: z = out from body, x = chord
  float big=upper>.5?1.:.74;
  vec2 q=vec2(p.z,p.x*-1.+.05);
  float curve=.16*q.x*q.x*(.4+P[3])+.012*sin(q.y*26.+q.x*7.);
  float d=wingEdge(q,big);
  W=vec3(q,big);
  return max(d*.6,abs(p.y+curve)-.016)*.7;
}
vec3 body(vec3 p){ p.y-=1.62+P[1]; p.x-=P[5]; p.xy=rot(P[2])*p.xy; return p; }
vec2 map(vec3 p){
  float W0=p.y; p=body(p); vec2 r=vec2(9.,0.);
  float fuzz=.022*noise(p*26.);
  float thorax=ell(p-vec3(0,.12,0),vec3(.27,.33,.25))-fuzz*1.6;
  float ruff=ell(p-vec3(-.12,.36,0),vec3(.23,.17,.25))-.05*noise(p*vec3(22.,9.,22.));
  U(r,smin(thorax,ruff,.08),5.);
  U(r,ell(p-vec3(-.25,.5,0),vec3(.155,.15,.15))-fuzz*.6,5.);
  for(float s=-1.;s<2.;s+=2.) U(r,sphere(p-vec3(-.34,.52,s*.1),.05),8.);
  // feathered antennae
  for(float s=-1.;s<2.;s+=2.){
    vec3 q=p-vec3(-.3,.62,s*.06); q.z-=s*.34*q.y; q.x+=.55*q.y*q.y+.12*q.y;
    float stem=max(abs(q.y-.24)-.25,length(q.xz)-.016);
    float barb=max(max(abs(q.y-.27)-.2,abs(q.x)-.085*smoothstep(.52,.1,q.y)),max(abs(q.z)-.012,abs(fract(q.y*13.)-.5)*.075-.02));
    U(r,min(stem,barb)*.7,10.);
  }
  // bell abdomen with a flame inside
  vec3 b=p-vec3(.1,-.14,0); b.xy=rot(-.2-P[3]*.5)*b.xy;
  b.y+=.58; 
  float bl=bell(b,.58,.33,.02);
  float az=atan(b.z,b.x)-2.05;                                  // crack faces the viewer
  float crack=max(abs(az+.16*sin(b.y*19.)+.07*sin(b.y*47.))-mix(.13,.03,clamp(b.y/.4,0.,1.)),b.y-.4)*.25;
  U(r,max(bl,-crack)*.8,1.);
  U(r,max(torus(b-vec3(0,.03,0),.325,.03),-crack),1.);
  U(r,torus(b-vec3(0,.43,0),.2,.022),1.);
  U(r,ell(b-vec3(0,.16,0),vec3(.2,.26,.2)),7.);
  U(r,sphere(b-vec3(0,-.08,0),.07),7.);
  // legs
  for(float s=-1.;s<2.;s+=2.) for(float i=0.;i<3.;i++){
    vec3 k=vec3(-.24+i*.1,-.2-.04*i,s*.24), f=vec3(-.4+i*.1,-.33-.03*i+.03*sin(P[1]*20.+i),s*.16);
    U(r,min(limb(p,vec3(-.1+.06*i,.0,s*.12),k,.022,.017),limb(p,k,f,.017,.008)),6.);
  }
  for(float s=-1.;s<2.;s+=2.){ U(r,wing(p,s,1.),4.); U(r,wing(p,s,0.),4.); }
  r.x=max(r.x,-W0);
  return r;
}
void detail(vec3 p,vec3 n,inout float mat,inout float lit){
  vec3 q=body(p);
  if(mat==1.){ float v=fbm(q*9.); if(v>.6) mat=2.; lit*=.9; }
  if(mat==5.){ lit*=.72+.5*noise(q*vec3(34.,12.,34.)); }
  if(mat==7.||mat==8.) lit=.62+.38*n.z*(.7+.3*P[4]);
  if(mat==4.){
    // find the wing we hit and paint its pattern in wing space
    float best=9.; vec3 w=vec3(0);
    for(float s=-1.;s<2.;s+=2.) for(float u=0.;u<2.;u++){ float d=abs(wing(q,s,u)); if(d<best){best=d; w=W;} }
    float e=-wingEdge(w.xy,w.z);
    float vein=abs(sin(atan(w.y-.02,w.x+.12)*13.));
    float eye=length((w.xy-vec2(.86*w.z,.16*w.z))*vec2(1.,1.15))/w.z;
    lit=lit*.9+.08; lit*=.84+.3*noise(vec3(w.xy*22.,1.));
    if(vein<.16&&w.x>.1) lit*=.68;
    if(e<.07) mat=9.;
    else if(abs(w.x-1.1*w.z-.05*sin(w.y*14.))<.05) mat=10.;
    else if(w.x<.34*w.z) mat=9.;
    if(eye<.235) mat=9.; if(eye<.18) { mat=10.; }
    if(eye<.125) { mat=7.; lit=.45+.4*P[4]; } if(eye<.055) { mat=6.; lit=.15; }
  }
}
