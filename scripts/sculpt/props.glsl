// PROPS: set dressing that shares the cast's light, ramps and ink. P0 picks the prop, P1 is its loop time (0..1).
// Materials: 1 bronze 2 verdigris 3 steel 6 dark 7 ember 9 cloth 12 flame 16 foliage/fur 19 wood 21 stone/moss
float tm(){ return P[1]*6.28318; }
vec2 pine(vec3 p){
  vec2 r=vec2(9.,0.); float v=P[2];
  p.x+=.03*sin(p.y*1.3+v*3.);
  U(r,limb(p,vec3(0,-.05,0),vec3(0,3.3,0),.17,.03)+.02*sin(atan(p.z,p.x)*7.+p.y*3.),19.);
  for(float i=0.;i<4.;i++) { float a=i*1.57+v; U(r,limb(p,vec3(cos(a)*.1,.12,sin(a)*.1),vec3(cos(a)*.34,-.02,sin(a)*.34),.07,.02),19.); }
  float d=9.;
  for(float i=0.;i<8.;i++){
    float y=.85+i*.4, R=(1.16-.13*i)*(.92+.1*sin(i*2.3+v*5.));
    vec3 q=p-vec3(.04*sin(i*2.+v),y,.03*cos(i)); float a=atan(q.z,q.x)+i*.9+v; float l=length(q.xz);
    float n=7.; float s=abs(fract(a*n/6.28318)-.5)*2.;            // separate boughs around each whorl
    float top=.34-.62*l/R*.62-.16*s*l, edge=R*(.74+.26*(1.-s))-.05*sin(a*31.);
    float c=max(max(q.y-top,-(q.y+.3*l/R*1.1-.0)),l-edge);
    c+=.035*noise(vec3(a*6.,l*9.,i*3.+q.y*9.));
    d=min(d,c);
  }
  U(r,d*.45,16.); return r;
}
vec2 oldtree(vec3 p){
  vec2 r=vec2(9.,0.); p.x-=.25*sin(p.y*.9)*.5;
  float k=.035*sin(atan(p.z,p.x)*6.+p.y*2.5)+.03*noise(p*7.);
  float d=limb(p,vec3(0,-.1,0),vec3(.05,1.7,0),.34,.24);
  for(float i=0.;i<5.;i++){ float a=i*1.26+.3; d=smin(d,limb(p,vec3(cos(a)*.16,.3,sin(a)*.16),vec3(cos(a)*.66,-.06,sin(a)*.6),.13,.04),.16); }
  vec3 h=vec3(.05,1.7,0);
  for(float i=0.;i<6.;i++){ float a=i*1.05+.4; vec3 m=h+vec3(cos(a)*.62,.5+.16*mod(i,3.),sin(a)*.45), e=m+vec3(cos(a+.5)*.5,.5-.1*mod(i,2.),sin(a+.5)*.3);
    d=smin(d,limb(p,h-vec3(0,.15,0),m,.14,.075),.1); d=smin(d,limb(p,m,e,.075,.015),.03); d=min(d,limb(p,m,m+vec3(cos(a-.9)*.42,.3,.1),.05,.01)); }
  d=smax(d,-ell(p-vec3(-.05,1.1,.33),vec3(.11,.2,.16)),.05);
  U(r,(d+k)*.7,19.);
  float mo=9.; for(float i=0.;i<6.;i++){ float a=i*1.05+.4; vec3 m=h+vec3(cos(a)*.62,.5+.16*mod(i,3.),sin(a)*.45); vec3 q=p-m; q.y=max(q.y,0.)+min(q.y+.28+.14*sin(i*3.),0.); mo=min(mo,length(q*vec3(1.,1.,1.))-.045-.02*noise(p*20.)); }
  U(r,mo*.8,16.); U(r,ell(p-vec3(-.05,1.1,.27),vec3(.08,.15,.05)),6.); return r;
}
vec2 fern(vec3 p){
  vec2 r=vec2(9.,0.); float d=9.;
  for(float i=0.;i<11.;i++){ float a=i*.571+P[2]; float L=.55+.16*sin(i*2.7); vec3 q=p; q.xz=rot(a)*q.xz; float x=q.x/L; float y=.62*sin(clamp(x,0.,1.)*2.3)*L*(1.+.25*sin(i*1.9));
    float w=.1*sin(clamp(x,0.,1.)*3.0)*(.55+.45*step(.35,fract(x*9.))); d=min(d,max(max(abs(q.y-y)-.012,abs(q.z+.02*sin(tm()+i)*x)-w-.006),max(-q.x,q.x-L))); }
  U(r,d*.5,16.);
  for(float i=0.;i<3.;i++){ vec3 m=p-vec3(-.3+.27*i,0,.25-.1*i); U(r,limb(m,vec3(0),vec3(.01,.12+.04*i,0),.018,.014),10.); U(r,max(ell(m-vec3(.01,.13+.04*i,0),vec3(.065,.05,.065)),-(m.y-.12-.04*i)),P[2]>1.?8.:21.); }
  return r;
}
vec2 hearth(vec3 p){
  vec2 r=vec2(9.,0.);
  vec3 q=p-vec3(0,1.,0); float b=box(q,vec3(1.05,1.,.36),.03);
  b=max(b,-max(box(q-vec3(0,-.42,.2),vec3(.58,.5,.4),.02)*1.,-9.)); b=max(b,-(length((q-vec3(0,.04,.25)).xy*vec2(1.,1.25))-.58+step(.35,-q.z)*9.));
  // stone courses
  float row=floor(p.y/.2); vec2 c=vec2(fract((p.x+.17*mod(row,2.))/.34)-.5,fract(p.y/.2)-.5); float gr=min(.5-abs(c.x),(.5-abs(c.y))*.6);
  U(r,(b+.022*(1.-smoothstep(.0,.1,gr))+.01*noise(p*9.))*.8,21.);
  U(r,box(p-vec3(0,1.52,.12),vec3(1.2,.07,.42),.02),19.); U(r,box(p-vec3(0,2.2,-.08),vec3(.72,.7,.26),.03)+.012*step(.42,abs(c.x)),21.);
  U(r,box(p-vec3(0,.03,.34),vec3(1.15,.06,.5),.02),21.);
  U(r,box(p-vec3(0,.75,-.16),vec3(.66,.74,.04),.0),6.);
  for(float i=0.;i<3.;i++) U(r,limb(p,vec3(-.36+.05*i,.14+.09*i,.18-.1*i),vec3(.36-.08*i,.16+.06*i,.1+.06*i),.06,.055),19.);
  float f=9.; for(float i=0.;i<5.;i++){ float x=-.28+.14*i, h=.42+.12*sin(tm()+i*2.1)-.3*abs(x); vec3 a=vec3(x,.22,.12); f=smin(f,limb(p,a,a+vec3(.06*sin(tm()+i*1.7),h,0),.1,.008),.09); }
  U(r,f,12.);
  // mantel: three little bells and a candle
  for(float i=0.;i<3.;i++) U(r,bell(p-vec3(-.8+.26*i,1.59,.2),.2-.02*i,.1-.01*i,.012),1.);
  U(r,limb(p,vec3(.75,1.6,.2),vec3(.75,1.76,.2),.045,.04),10.); U(r,ell(p-vec3(.75+.008*sin(tm()),1.86,.2),vec3(.024,.07,.024)),7.);
  return r;
}
vec2 cat(vec3 p){
  vec2 r=vec2(9.,0.); float br=.012*sin(tm());
  float d=smin(ell(p-vec3(.1,.2,0),vec3(.2,.2+br,.15)),ell(p-vec3(-.03,.34,0),vec3(.12,.2+br,.11)),.1);
  for(float s=-1.;s<2.;s+=2.){ d=smin(d,limb(p,vec3(-.1,.3,s*.06),vec3(-.13,.03,s*.055),.04,.032),.04); d=smin(d,ell(p-vec3(.06,.07,s*.13),vec3(.13,.07,.05)),.04); }
  vec3 h=p-vec3(-.1,.56+br,0); h.xz=rot(.25*sin(tm()))*h.xz;
  d=smin(d,ell(h,vec3(.115,.1,.11)),.05); d=smin(d,ell(h-vec3(-.1,-.03,0),vec3(.045,.035,.05)),.03);
  for(float s=-1.;s<2.;s+=2.){ vec3 e=h-vec3(0,.1,s*.065); d=min(d,max(max(abs(e.x)-.018,abs(e.z)+e.y*.55-.05),-e.y-.04)*.8); U(r,sphere(h-vec3(-.1,.012,s*.045),.018),7.); }
  vec3 a=vec3(.26,.1,0); for(float i=0.;i<6.;i++){ float t=i*.5; vec3 b=a+vec3(.09*cos(t),.07+.03*i*.6,.05*sin(tm()+t)); d=smin(d,limb(p,a,b,.036,.033),.02); a=b; }
  U(r,d,16.); U(r,torus((p-vec3(-.07,.455+br,0)),.085,.014),11.); U(r,bell(p-vec3(-.165,.4+br,0),.06,.03,.006),1.); return r;
}
vec2 stone(vec3 p){
  vec2 r=vec2(9.,0.); vec3 q=p; q.xy=rot(-.06)*q.xy;
  float d=max(abs(q.z)-.16-.02*noise(p*5.),max(length(vec2(q.x,max(q.y-1.05,0.)))-.55,-q.y-.1)); d+=.03*noise(p*6.);
  float ck=abs(q.x-.2+.12*sin(q.y*5.)+.04*sin(q.y*17.))-.014; d=max(d,-max(ck,.55-q.y));
  float ring=min(abs(length(q.xy-vec2(0,1.05))-.3)-.018,abs(length(q.xy-vec2(0,1.05))-.2)-.012);
  float gl=9.; for(float i=0.;i<4.;i++){ float y=.62-.13*i; gl=min(gl,max(abs(q.y-y-.018*sign(sin(q.x*34.+i*2.)))-.012,abs(q.x)-.36+.03*i)); }
  float cv=min(ring,gl); d=max(d,-max(cv,.13-q.z)); U(r,d*.7,21.);
  U(r,max(min(ring,gl)+.002,abs(q.z-.135)-.012),8.);
  for(float i=0.;i<5.;i++) U(r,ell(p-vec3(-.6+.3*i,.05,.2+.1*sin(i*3.)),vec3(.16,.1+.03*sin(i*5.),.14))+.02*noise(p*14.),i==2.?16.:21.);
  U(r,smax(ell(q-vec3(-.25,1.45,0),vec3(.34,.17,.22)),-(d+.03),.02)+.03*noise(p*18.),16.); return r;
}
vec2 barrel(vec3 p){
  vec2 r=vec2(9.,0.); vec3 b=p; float R=.33+.06*(1.-pow((b.y-.45)/.45,2.)); float a=atan(b.z,b.x);
  float d=max(length(b.xz)-R-.006*step(.08,abs(fract(a*2.55)-.5)),abs(b.y-.45)-.45); d=max(d,-max(length(b.xz)-.3,.84-b.y)); U(r,d*.8,19.);
  for(float i=0.;i<3.;i++) U(r,max(abs(length(b.xz)-R-.012)-.012,abs(b.y-.12-.33*i)-.03)*.8,i==1.?9.:3.);
  vec3 c=p-vec3(.74,.3,.12); c.xz=rot(.5)*c.xz; float cr=box(c,vec3(.3,.3,.3),.01); cr=max(cr,-box(c,vec3(.23,.23,.4),.0)*1.); cr=min(cr,box(c,vec3(.275,.275,.275),.0)); cr=min(cr,max(box(c,vec3(.3,.3,.3),.0),abs(abs(c.x)-abs(c.y))-.05)); U(r,cr*.8,19.);
  for(float i=0.;i<5.;i++){ vec3 s=p-vec3(.62+.07*i,.62,.16+.05*sin(i*3.)); U(r,limb(s,vec3(0),vec3(.02*sin(i),.14,0),.045,.035),i==2.?17.:21.); }
  return r;
}
vec2 map(vec3 p){
  vec2 r; float k=P[0];
  if(k<.5) r=pine(p); else if(k<1.5) r=oldtree(p); else if(k<2.5) r=fern(p); else if(k<3.5) r=hearth(p); else if(k<4.5) r=cat(p); else if(k<5.5) r=stone(p); else r=barrel(p);
  r.x=max(r.x,-p.y); return r;
}
void detail(vec3 p,vec3 n,inout float mat,inout float lit){
  if(mat==16.) lit*=.82+.4*noise(p*(P[0]<3.5?24.:60.));
  if(mat==19.) lit*=.8+.36*noise(vec3(p.x*26.,p.y*5.,p.z*26.));
  if(mat==21.){ lit*=.85+.3*fbm(p*7.); if(P[0]>2.5&&P[0]<3.5&&p.y<.9&&abs(p.x)<.7&&p.z>.0) lit+=.08; }
  if(mat==12.) lit=clamp(1.15-(p.y-.2)*1.3-abs(p.x)*.7+.2*noise(vec3(p.xy*14.,tm())),.25,.99);
  if(mat==7.) lit=.75; if(mat==8.) lit=.55+.3*noise(p*6.);
  if(mat==1.) { if(fbm(p*16.)>.62) mat=2.; }
}
