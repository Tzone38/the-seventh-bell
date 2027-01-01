// VESPER, THE UNRUNG: a tower-sized mourner fused into the bell that never rang.
// The bell is her skirt, the shroud is silence made cloth. Phase II splits the bronze and lets the fire out.
// P0 phase (0..1)  P1 sway  P2 breath  P3 near-arm raise  P4 near-arm reach  P5 far-arm raise  P6 far-arm reach
// P7 head tilt  P8 glow  P9 lean  P10 sink  P11 shard spread  P12 cloth time  P13 halo turn
// Materials: 1 bronze 2 verdigris 3 steel 4 ash 6 void 7 ember 8 hush 9 dark cloth 10 bone mask 12 hot crack 13 shroud
vec3 BP;
vec3 body(vec3 p){ p.y+=P[10]; p.x-=.05*P[1]; p.xy=rot(P[9]*smoothstep(0.,3.,p.y)+.02*P[1])*p.xy; return p; }
float crackField(vec3 b){
  float a=atan(b.z,b.x)-2.1; float y=b.y;
  float c=abs(a+.2*sin(y*6.+1.)+.08*sin(y*17.)+.03*sin(y*41.));
  float w=mix(.02,.05,P[0])+P[0]*.2*smoothstep(1.05,.1,y);
  float d=(c-w);
  if(P[0]>.01){
    d=min(d,abs(a-.85+.16*sin(y*8.)+.07*sin(y*23.))-.1*P[0]*smoothstep(1.25,.3,y));
    d=min(d,abs(a+1.0-.14*sin(y*7.)+.06*sin(y*21.))-.12*P[0]*smoothstep(1.3,.2,y));
    d=min(d,max(abs(y-.78-.08*sin(a*7.)-.03*sin(a*19.))-.018*P[0],abs(a)-1.));
  }
  return max(d*.45,y-1.3);
}
float arm(vec3 p,float s,float up,float reach,out float hand,out float cuff){
  vec3 sh=vec3(-.02,2.48,s*.47);
  float a=mix(-1.15,1.25,up);
  vec3 el=sh+vec3(-.3*cos(a)-.12*reach,.52*sin(a)-.06,s*.3*(1.-.5*reach));
  float c=mix(-.75,1.05,up*.9);
  vec3 wr=el+vec3(-.56*cos(c*.8)-.2*reach,.6*sin(c)-.06,-s*.08*(1.+reach));
  float d=smin(limb(p,sh,el,.105,.062),limb(p,el,wr,.062,.042),.05);
  vec3 dir=normalize(wr-el);
  hand=sphere((p-wr-dir*.05)*vec3(1.,1.,1.),.066);
  vec3 sd=normalize(cross(dir,vec3(0,0,1)));
  for(float i=0.;i<4.;i++){
    vec3 off=vec3(0,0,1)*(i-1.5)*.05;
    vec3 k=wr+dir*(.19)+off+sd*(.045), t=k+dir*(.16)+off*.9-sd*(.1);
    hand=min(hand,min(limb(p,wr+dir*.05+off*.6,k,.024,.02),limb(p,k,t,.02,.004)));
  }
  vec3 t=wr+dir*.02-sd*.06; hand=min(hand,limb(p,t,t+dir*.16-sd*.1,.022,.005));
  cuff=min(limb(p,mix(el,wr,.32),mix(el,wr,.88),.088,.074),limb(p,el-dir*.05,el+dir*.05,.11,.09));
  return d;
}
vec2 map(vec3 p){
  vec2 r=vec2(9.,0.);
  vec3 b=body(p); BP=b;
  float ck=crackField(b);
  // --- the bell
  vec3 q=b-vec3(0,.06,0);
  float bl=bell(q,1.5,1.0,.045);
  float lip=torus(q-vec3(0,.05,0),.965,.075);
  float bands=min(torus(q-vec3(0,.33,0),.745,.028),min(torus(q-vec3(0,.41,0),.72,.016),torus(q-vec3(0,1.08,0),.585,.028)));
  // raised frieze of seven small bells around the waist, one blank
  float seg=6.28318/9.; float az=atan(q.z,q.x); float id=floor(az/seg+.5); float la=az-id*seg;
  vec3 fq=vec3(la*.66,q.y-.63,length(q.xz)-.66);
  float fr=max(length(vec2(fq.x,max(fq.y,0.)))-.075-.03*smoothstep(.02,-.1,fq.y),-fq.y-.1);
  float frz=max(fr,abs(fq.z)-.035);
  float shell=min(min(bl,lip),min(bands,frz*.7));
  shell=max(shell,-ck);
  // missing lip fragments in phase two
  if(P[0]>.01){ float a2=atan(q.z,q.x); shell=max(shell,-(max(abs(a2-1.3)-.28*P[0],q.y-.3*P[0]-.06*sin(a2*25.))*.4)); }
  U(r,shell*.75,1.);
  // what is inside
  if(P[0]>.01) U(r,ell(q-vec3(0,.72,0),vec3(.56,.7,.56)*(.6+.4*P[0])),12.); else U(r,ell(q-vec3(0,.72,0),vec3(.5,.68,.5)),6.);
  // the clapper: a hanging fist of iron that never struck
  U(r,min(limb(q,vec3(0,.3,0),vec3(.06*P[1],-.02,0),.04,.05),sphere(q-vec3(.07*P[1],.1,0),.1)),P[0]>.5?7.:3.);
  // --- torso
  vec3 t=b-vec3(0,1.62,0);
  float br=.012*P[2];
  float ts=smin(ell(t-vec3(0,.02,0),vec3(.22,.3,.24)),ell(t-vec3(0,.52,0),vec3(.235+br,.37,.345+br)),.16);
  float ribs=.018*smoothstep(.2,1.,sin(t.y*40.+abs(t.z)*6.))*smoothstep(.15,.3,t.y)*smoothstep(.75,.6,t.y);
  U(r,ts+ribs,6.);
  // breastplate, gorget and tiered pauldrons
  float bp=max(abs(ell(t-vec3(-.02,.54,0),vec3(.255,.38,.39))+.0)-.022,-(t.y-.18-.3*abs(t.z)));
  bp=max(bp,t.y-.82); bp=max(bp,-(max(abs(t.z)-.06-.12*(t.y-.4),t.x+.0)));
  U(r,max(bp,P[0]>.01?-ck:-9.)*.7,1.);
  for(float s=-1.;s<2.;s+=2.) for(float i=0.;i<3.;i++){
    vec3 k=b-vec3(.0,2.56-.1*i,s*(.44+.07*i)); k.yz=rot(s*(.42+.2*i))*k.yz;
    float pd=max(abs(ell(k,vec3(.25-.02*i,.17,.23))+.0)-.02,-k.y-.02);
    U(r,pd*.7,1.);
    U(r,limb(b,vec3(.0,2.7-.1*i,s*(.5+.09*i)),vec3(.03,2.98-.13*i+.1*P[0],s*(.62+.13*i)),.03,.004),i<1.5?1.:3.);
  }
  // --- head: cracked porcelain face under a veil
  vec3 h=b-vec3(-.1,2.96,0); h.xy=rot(P[7])*h.xy;
  U(r,limb(b,vec3(0,2.4,0),vec3(-.06,2.85,0),.085,.068),6.);
  float fc=smin(ell(h-vec3(-.02,.04,0),vec3(.155,.2,.135)),ell(h-vec3(-.055,-.1,0),vec3(.09,.13,.085)),.07);
  for(float s=-1.;s<2.;s+=2.) fc=smax(fc,-ell(h-vec3(-.165,.03,s*.058),vec3(.05,.03,.036)),.02);
  fc=min(fc,limb(h,vec3(-.172,.045,0),vec3(-.19,-.035,0),.012,.02));
  if(P[0]>.01) fc=max(fc,-max(abs(h.z-.02-.02*sin(h.y*40.))-.012*P[0],-(h.x*-1.-.0)));
  U(r,fc*.8,10.);
  for(float s=-1.;s<2.;s+=2.) U(r,sphere(h-vec3(-.125,.03,s*.058),.03),P[0]>.5?7.:8.);
  U(r,box(h-vec3(-.155,-.12,0),vec3(.012,.01,.034),.004),6.);
  // veil / hood
  vec3 v=h-vec3(.06,.03,0);
  float hood=abs(ell(v,vec3(.235,.3,.21))+.0)-.018;
  hood=max(hood,-(v.x+.1+.12*v.y)*1.); hood+=.012*sin(atan(v.z,v.y)*15.);
  U(r,hood*.6,P[0]>.5?9.:13.);
  // crown: a broken ring of tower spires
  for(float i=0.;i<9.;i++){
    float a=(i-4.)*.42; if(P[0]>.5&&(i==2.||i==5.)) continue;
    float l=.34+.16*cos(i*2.4)+.24*exp(-abs(i-4.)*.8)+.1*P[0];
    vec3 o=vec3(.05,.17+.08*cos(a),.19*sin(a)), d=normalize(vec3(.16+.1*P[0],cos(a)*.95,sin(a)*.95));
    U(r,limb(h,o,o+d*l,.03,.003),1.);
    U(r,sphere(h-o-d*l*.35,.032),i==4.?(P[0]>.5?7.:8.):1.);
  }
  // halo: the clock ring behind her, turning or broken
  vec3 w=b-vec3(.34+.1*P[0],2.94,0); float wa=atan(w.z,w.y)+P[13]; float wr=length(w.yz);
  float R=.74+.12*P[0];
  float ring=max(abs(wr-R)-.035,abs(w.x)-.025);
  float tick=max(max(abs(fract(wa*12./6.28318)-.5)*6.28318/12.*wr-.02,abs(wr-R-.07)-.06),abs(w.x)-.02);
  float gap=P[0]>.01?abs(mod(wa+.4,2.1)-1.05)-.16*P[0]:9.;
  ring=max(min(ring,tick),-gap);
  U(r,ring*.7,1.);
  U(r,max(max(abs(wr-R+.13)-.012,abs(w.x)-.012),-gap)*.8,P[0]>.5?7.:8.);
  // --- arms
  float hd,cf; float am=arm(b,1.,P[3],P[4],hd,cf);
  U(r,am,6.); U(r,hd,3.); U(r,cf*.9,1.);
  am=arm(b,-1.,P[5],P[6],hd,cf);
  U(r,am,6.); U(r,hd,3.); U(r,cf*.9,1.);
  // --- shroud: long ragged cloth falling from the shoulders and over the bell
  for(float s=-1.;s<2.;s+=2.) for(float i=0.;i<3.;i++){
    float z0=s*(.3+.2*i);
    vec3 c=b-vec3(.2+.05*i,2.5-.05*i,z0);
    float f=-c.y; float flow=.09*sin(f*3.2+i*1.7+P[12]*6.283+s)*f;
    c.x-=.16*f+flow+.12*P[0]*f; c.z-=s*(.2*f*f*.55+.03*sin(f*5.+P[12]*6.283+i));
    float len=1.9-.34*i+.16*sin(c.z*38.+i*2.)+.08*sin(c.z*87.);
    float wd=.1+.055*f;
    float cl=max(max(abs(c.x-.03*sin(c.z*34.))-.014,abs(c.z)-wd),max(-f-.05,f-len));
    U(r,cl*.55,i<.5||i>1.5?13.:9.);
  }
  // waist sash over the bell crown
  vec3 sa=b-vec3(0,1.52,0);
  float skirt=max(abs(length(sa.xz)-.42-.42*clamp(-sa.y,0.,1.)*.55-.035*sin(atan(sa.z,sa.x)*11.+P[12]*6.283*0.)*clamp(-sa.y*4.,0.,1.))-.014,
              max(sa.y-.1,-sa.y-.3-.13*sin(atan(sa.z,sa.x)*5.+1.)-.07*sin(atan(sa.z,sa.x)*19.)));
  U(r,skirt*.55,13.);
  U(r,smax(ell(b-vec3(0,1.56,0),vec3(.4,.42,.4)),-(b.y-1.42),.05),9.);
  for(float i=0.;i<4.;i++) U(r,torus(b-vec3(0,1.66+.085*i,0),.235-.012*i,.024),i==1.?1.:9.);
  // broken chains
  for(float s=-1.;s<2.;s+=2.){ for(float i=0.;i<9.;i++){
    vec3 c=b-vec3(-.3-.02*i,1.5-.1*i+.02*sin(P[12]*6.283+i),s*(.42+.05*i)*1.); if(mod(i,2.)>.5) c=c.zyx; 
    U(r,(length(vec2(length(c.xy*vec2(1.4,1.))-.042,c.z))-.012)*.8,3.); } }
  // phase-two shards torn from the bell, orbiting
  if(P[11]>.01) for(float i=0.;i<8.;i++){
    float a=i*.83+.5+P[13]*.6; float o=.95+.34*P[11]+.14*sin(i*3.);
    vec3 c=b-vec3(cos(a)*o,.55+.27*i+.06*sin(P[12]*6.283+i*2.),sin(a)*o*.8);
    c.xy=rot(i*1.3+.2*sin(P[12]*6.283+i))*c.xy; c.yz=rot(i*.9)*c.yz;
    float sz=(.13+.05*sin(i*5.))*min(1.,P[11]*1.5);
    U(r,max(abs(c.z)-.025,max(abs(c.x)*1.6+c.y*.8-sz,-c.y-sz*.7))*.6,1.);
  }
  r.x=max(r.x,-p.y);
  return r;
}
void detail(vec3 p,vec3 n,inout float mat,inout float lit){
  vec3 b=body(p);
  if(mat==1.){
    float v=fbm(b*5.)+.13*(1.-clamp(b.y/2.,0.,1.));
    float streak=noise(vec3(atan(b.z,b.x)*14.,b.y*1.6,2.));
    float ck=crackField(b);
    if(b.y<1.62&&P[0]>.3&&ck<.014) { mat=7.; lit=.3+.5*P[8]; return; }
    float under=smoothstep(.12,.0,abs(b.y-.26))+smoothstep(.2,.0,abs(b.y-.98))+smoothstep(.16,.0,abs(b.y-1.32)); if(v*.55+streak*.34+.11*under>.63) mat=2.;
    lit*=.88+.2*noise(b*vec3(30.,90.,30.));
    if(b.y<1.5&&ck<.02&&P[0]<.3) { mat=6.; lit=.1; }
    if(b.y<1.5&&b.y>.08) lit+=.02*step(.5,fract(b.y*34.));
  }
  if(mat==12.){ float f=fbm(vec3(b.x*6.,b.y*4.-P[12]*4.,b.z*6.)); lit=.28+.6*f+.25*P[8]-.1*smoothstep(.8,1.4,b.y); }
  if(mat==7.||mat==8.) lit=.55+.4*P[8]*.7+.1*n.z;
  if(mat==10.){ vec3 h=b-vec3(-.1,2.96,0); lit=lit*.85+.16; float c=abs(h.y*.6+h.z-.02+.03*sin(h.y*50.)); if(c<.009&&h.y<.15) { mat=6.; lit=.3; }
    if(abs(h.z-.06)<.011&&h.y<.02&&h.y>-.11) { mat=P[0]>.5?7.:6.; lit=.4; } }
  if(mat==13.||mat==9.) lit=lit*.94+.05*sin(b.z*60.)*.5;
}
