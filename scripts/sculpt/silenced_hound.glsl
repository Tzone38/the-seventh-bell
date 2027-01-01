// SILENCED HOUND: a starved hunting dog with its jaw bound in bell-bronze. Its collar bell has no clapper.
// P0-3 leg swings (near-front, far-front, near-back, far-back)  P4 body bob  P5 body pitch  P6 head pitch
// P7 jaw  P8 tail  P9 crouch  P10 collapse  P11 breath  P12 head thrust
// Materials: 1 bronze 2 verdigris 3 steel 5 hide 6 dark 8 eye 9 shroud 11 crimson
float leg(vec3 p,vec3 hip,float sw,float back){
  // four-segment leg bent the right way for front or hind limbs
  float c=P[9]; vec3 k,h,f;
  float fold=max(0.,sw)*.35+c*.35+P[10]*.5;
  if(back<.5){ k=hip+vec3(.07+.18*c,-.33+.12*c,0); h=k+vec3(-.03-sw*.24,-.3+fold*.35,0); f=h+vec3(-.03-sw*.12,-.17+fold*.3,0); }
  else { k=hip+vec3(-.13-.1*c,-.28+.1*c,0); h=k+vec3(.24-sw*.16,-.24+fold*.3,0); f=h+vec3(-.07-sw*.2,-.26+fold*.3,0); }
  f.y=max(f.y,.05);
  float d=smin(limb(p,hip,k,back>.5?.15:.12,.07),limb(p,k,h,.065,.042),.05);
  d=smin(d,limb(p,h,f,.042,.04),.04);
  d=smin(d,ell(p-f-vec3(-.05,-.005,0),vec3(.088,.042,.056)),.03);
  for(float i=-1.;i<2.;i++) d=smin(d,limb(p,f+vec3(-.1,.0,i*.033),f+vec3(-.165,-.036,i*.045),.02,.004),.012);
  return d;
}
vec3 body(vec3 p){ p.y-=.98-.26*P[9]-.66*P[10]+P[4]; p.xy=rot(P[5])*p.xy; p.yz=rot(P[10]*.5)*p.yz; return p; }
vec3 head(vec3 b){ b-=vec3(-.76-P[12]*.2,.2,0); b.xy=rot(P[6])*b.xy; return b; }
vec2 map(vec3 p){
  vec2 r=vec2(9.,0.);
  vec3 b=body(p);
  float fur=.03*noise(b*vec3(14.,26.,20.));
  // ribcage, tucked waist, hips
  float chest=ell(b-vec3(-.33,.0,0),vec3(.34,.27+.012*P[11],.2+.01*P[11]));
  float waist=ell(b-vec3(.12,.07,0),vec3(.34,.15,.125));
  float hips=ell(b-vec3(.44,.06,0),vec3(.24,.2,.165));
  float ribs=.026*smoothstep(.3,1.,sin(b.x*34.+b.y*7.))*smoothstep(.28,.05,abs(b.y+.04))*smoothstep(.12,-.02,b.x)*smoothstep(-.62,-.4,b.x);
  float tor=smin(smin(chest,waist,.16),hips,.16)+ribs-fur*.5;
  vec3 h=head(b);
  float neck=limb(b,vec3(-.5,.1,0),vec3(-.74-P[12]*.18,.24,0),.16,.105)-fur*.5;
  tor=smin(tor,neck,.1);
  // skull, snout, ears
  float sk=ell(h-vec3(-.07,.06,0),vec3(.175,.125,.115));
  float sn=limb(h,vec3(-.16,.03,0),vec3(-.46,-.04,0),.075,.046);
  sk=smin(sk,sn,.08);
  for(float s=-1.;s<2.;s+=2.){ sk=smin(sk,ell(h-vec3(-.15,.1,s*.07),vec3(.06,.03,.035)),.03); }
  tor=smin(tor,sk-fur*.3,.07);
  U(r,tor*.8,5.);
  for(float s=-1.;s<2.;s+=2.){
    vec3 e=h-vec3(.03,.13,s*.08); e.xy=rot(-.62-P[7]*.5)*e.xy; e.yz=rot(-s*.22)*e.yz;
    float ear=max(ell(e-vec3(.0,.13,0),vec3(.06+.012*sin(e.y*50.),.19,.024)),-ell(e-vec3(-.03,.13,s*.016),vec3(.04,.14,.02)));
    U(r,ear*.8,5.);
    U(r,sphere(h-vec3(-.19,.085,s*.082),.036),8.);
  }
  // jaw and bronze muzzle bands
  vec3 j=h-vec3(-.14,-.02,0); j.xy=rot(P[7]*.5)*j.xy;
  U(r,limb(j,vec3(0,-.03,0),vec3(-.27,-.05,0),.05,.034),5.);
  for(float i=0.;i<2.;i++){ vec3 m=h-vec3(-.25-.13*i,-.012-.022*i,0); m.xy=rot(1.45)*m.xy;
    vec3 q=m; q.x*=.92; U(r,max(abs(length(q.xz)-(.098-.02*i))-.014,abs(m.y)-.03)*.8,1.); }
  U(r,box(h-vec3(-.32,.052,0),vec3(.1,.014,.02),.008),1.);
  U(r,sphere(h-vec3(-.5,-.02,0),.034),6.);
  // collar with a clapperless bell
  vec3 c=b-vec3(-.63-P[12]*.1,.17,0); c.xy=rot(1.05)*c.xy;
  U(r,max(abs(length(c.xz)-.15)-.02,abs(c.y)-.042)*.8,1.);
  for(float i=0.;i<9.;i++){ float a=i*.7; U(r,limb(c,vec3(cos(a)*.15,0,sin(a)*.15),vec3(cos(a)*.24,.0,sin(a)*.24),.022,.004),3.); }
  vec3 bl=b-vec3(-.67-P[12]*.1,-.24+.02*P[4],.1); bl.xy=rot(P[5]*-1.+P[8]*.12)*bl.xy;
  U(r,bell(bl,.19,.115,.014),1.); U(r,torus((bl-vec3(0,.21,0)).xzy,.028,.01),1.);
  // dorsal plates: slivers of old bells driven into the spine
  for(float i=0.;i<6.;i++){
    float x=-.5+i*.18; float sz=.25-.022*abs(i-1.5);
    vec3 q=b-vec3(x,.2-.02*i+(i>3.?-.0:.04),0); q.xy=rot(-.5-.07*i)*q.xy;
    float pl=max(abs(q.z)-.02-.03*(1.-q.y/sz),max(abs(q.x)*1.5+q.y-sz,-q.y-.08));
    U(r,pl*.6,1.);
  }
  // torn saddle-cloth
  vec3 s=b-vec3(.1,.1,0);
  float drape=abs(length(vec2(s.y*.85-.0,s.z))-.185-.03*sin(s.x*21.)*smoothstep(.1,-.3,s.y))-.011;
  float hem=-.16-.1*sin(s.x*17.)-.07*sin(s.x*41.+1.);
  U(r,max(max(drape,abs(s.x+.02)-.17+.035*sin(s.y*25.)),hem-s.y)*.6,13.);
  for(float i=0.;i<7.;i++){ vec3 o=vec3(-.72+.07*i-P[12]*.1,.3-.022*i,.03*sin(i*4.)); U(r,limb(b,o,o+vec3(.1,.13+.03*sin(i*3.),0),.045,.004)*.9,5.); }
  // tail
  vec3 a=vec3(.62,.12,0); float td=9.;
  for(float i=0.;i<5.;i++){ vec3 n=a+vec3(.13,.05+.035*i*(1.-P[10]*2.)-.06*P[8],.03*sin(P[8]*3.+i)); td=smin(td,limb(b,a,n,.055-.008*i,.046-.008*i),.03); a=n; }
  U(r,td-fur*.6,5.);
  // legs, in world space so feet stay planted
  vec3 fh=vec3(-.36,.0,0), bh=vec3(.46,.02,0); mat2 R=rot(-P[5]); vec2 base=vec2(0,.98-.26*P[9]-.66*P[10]+P[4]);
  fh.xy=R*fh.xy+base; bh.xy=R*bh.xy+base;
  float L=min(leg(p,fh+vec3(0,0,.13),P[0],0.),leg(p,fh+vec3(.06,0,-.13),P[1],0.));
  L=min(L,min(leg(p,bh+vec3(0,0,.13),P[2],1.),leg(p,bh+vec3(.07,0,-.13),P[3],1.)));
  U(r,smin(L,tor,.07)-fur*.15,5.);
  r.x=max(r.x,-p.y);
  return r;
}
void detail(vec3 p,vec3 n,inout float mat,inout float lit){
  vec3 b=body(p);
  if(mat==1.){ if(fbm(b*13.)>.6) mat=2.; }
  if(mat==5.){
    lit*=.74+.42*noise(b*vec3(16.,40.,26.));
    float dark=smoothstep(.02,.24,b.y)+.5*noise(b*9.)-.35;     // dark saddle and legs
    if(dark>.62||p.y<.34+.14*noise(p*12.)) mat=9.;
    vec3 h=head(b); if(h.x<-.3&&h.x>-.9&&abs(h.y)<.2) mat=9.;
  }
  if(mat==8.) lit=.85;
  if(mat==13.) lit=lit*.9+.05*sin(b.x*40.);
}
