// HUMAN: one posable figure used for Tamsin (battle, field, portraits) and, with other outfits, for townsfolk.
// Faces +x at yaw 0, so her right side (+z) is toward the camera when she looks right.
// Materials: 1 bronze 2 verdigris 3 steel 6 dark 9 trousers 11 crimson 14 skin 15 hair 16 coat 17 canvas
//            18 eye white 19 leather 20 iris 21 accent 22 cloak
#define FIT P[36]
#define HAIR P[37]
vec3 gH;                 // last head-space point, for face paint
vec3 joint(vec3 a,vec3 c,float l1,float l2,vec3 pole){
  vec3 d=c-a; float L=min(length(d),(l1+l2)*.999); d=normalize(d);
  float x=(l1*l1-l2*l2+L*L)/(2.*L); float h=sqrt(max(l1*l1-x*x,0.));
  vec3 n=normalize(pole-d*dot(pole,d)); return a+d*x+n*h;
}
vec3 reach(vec3 a,vec3 c,float m){ vec3 d=c-a; float L=length(d); return L>m?a+d/L*m:c; }
vec3 whole(vec3 p){ p.y-=P[38]; p.x-=P[45]; p.xy=rot(P[32])*p.xy; return p; }
vec3 torso(vec3 p){ p-=vec3(P[1],.95+P[0],0); p.xy=rot(-P[2])*p.xy; return p; }
vec3 chest(vec3 t){ float k=smoothstep(-.05,.45,t.y); t.xz=rot(-P[3]*k)*t.xz; return t; }
vec3 headp(vec3 c){ c-=vec3(.012,.64,0); c.xz=rot(-P[4])*c.xz; c.xy=rot(-P[5])*c.xy; c.zy=rot(P[6])*c.zy; c-=vec3(.022,.175,0); return c; }

// lock of hair: a tapered, slightly curved strand
float lock_(vec3 p,vec3 a,vec3 b,vec3 c,float r){ return smin(limb(p,a,b,r*.75,r),limb(p,b,c,r,.004),.012); }

void hairTamsin(vec3 h,inout vec2 r){
  float lag=P[27];
  float cap=ell(h-vec3(-.022,.03,0),vec3(.162,.168,.152));
  cap=max(cap,-(ell(h-vec3(.145,-.07,0),vec3(.12,.16,.122))));
  cap+=.0035*sin(atan(h.z,h.x+.03)*26.+h.y*6.);
  U(r,cap*.8,15.);
  float d=9.;
  // swept fringe, parted over the left eye
  d=min(d,lock_(h,vec3(.03,.175,-.03),vec3(.13,.125,.012),vec3(.156,.045,.058),.03));
  d=min(d,lock_(h,vec3(.03,.18,-.02),vec3(.116,.125,.056),vec3(.122,.015,.112),.033));
  d=min(d,lock_(h,vec3(.03,.18,-.04),vec3(.136,.125,-.03),vec3(.163,.065,-.004),.027));
  d=min(d,lock_(h,vec3(.02,.175,-.05),vec3(.113,.118,-.085),vec3(.13,.03,-.112),.031));
  // long side locks
  d=min(d,lock_(h,vec3(.02,.14,.1),vec3(.07,.0,.14),vec3(.085-lag*.05,-.19,.118),.03));
  d=min(d,lock_(h,vec3(.02,.14,-.1),vec3(.07,.0,-.14),vec3(.085-lag*.05,-.2,-.118),.03));
  d=min(d,lock_(h,vec3(-.02,.1,.12),vec3(.01,-.03,.147),vec3(.02-lag*.05,-.14,.128),.034));
  d=min(d,lock_(h,vec3(-.02,.1,-.12),vec3(.01,-.03,-.147),vec3(.02-lag*.05,-.14,-.128),.034));
  // ragged crop at the nape and a stray cowlick
  for(float i=-2.;i<3.;i++) d=min(d,lock_(h,vec3(-.11,.02,i*.045),vec3(-.15,-.08,i*.05),vec3(-.14-lag*.04,-.17-.02*cos(i*3.),i*.04),.034));
  U(r,d*.85,15.);
  // high tail, tied with a strip of banner
  vec3 a=vec3(-.13,.115,0); U(r,limb(h,a+vec3(.03,-.01,0),a+vec3(-.035,.02,0),.046,.04),11.);
  float tl=9.; vec3 dir=vec3(-.085,.03,0);
  for(float i=0.;i<6.;i++){
    dir.y-=.034-.008*lag; dir.x+=.014-.009*lag; dir.z=.016*sin(i*1.1+P[26]*6.283);
    vec3 b=a+dir; float w=.052+.014*sin((i+1.)*.6)-.0035*i;
    tl=smin(tl,limb(h,a,b,w,w-.007),.02); a=b;
  }
  tl=smin(tl,limb(h,a,a+dir*.75,.03,.004),.02);
  tl+=.004*sin(h.z*120.+h.x*50.);
  U(r,tl*.75,15.);
}
void hairOther(vec3 h,inout vec2 r){
  float cap=ell(h-vec3(-.022,.03,0),vec3(.16,.166,.15));
  float low=HAIR<1.5?.11:.14;
  cap=max(cap,-(ell(h-vec3(.14,-.075,0),vec3(.12,.165,.13))));
  cap+=.0035*sin(atan(h.z,h.x+.03)*24.+h.y*6.);
  if(HAIR>3.5&&HAIR<4.5) cap=max(cap,h.y+.01-.3*(-h.x)*0.);     // balding ring
  if(HAIR>.5) U(r,cap*.8,15.);
  float d=9.;
  if(HAIR<1.5){ for(float i=-2.;i<3.;i++) d=min(d,lock_(h,vec3(.02,.17,i*.03),vec3(.11,.135,i*.045),vec3(.145,.055+.015*cos(i*2.),i*.05),.032));
    for(float i=-2.;i<3.;i++) d=min(d,lock_(h,vec3(-.1,.04,i*.045),vec3(-.15,-.05,i*.05),vec3(-.135,-.13,i*.04),.036)); }
  else if(HAIR<2.5){ // bun
    d=min(d,sphere(h-vec3(-.13,.14,0),.075)+.004*sin(h.y*90.));
    for(float s=-1.;s<2.;s+=2.) d=min(d,lock_(h,vec3(.05,.16,0),vec3(.11,.1,s*.09),vec3(.06,-.03,s*.142),.034)); }
  else if(HAIR<3.5){ // long
    for(float i=-3.;i<4.;i++) d=min(d,lock_(h,vec3(-.08,.06,i*.035),vec3(-.15,-.13,i*.045),vec3(-.13-.03*P[27],-.36-.02*cos(i*4.),i*.043),.044));
    for(float s=-1.;s<2.;s+=2.) { d=min(d,lock_(h,vec3(.04,.16,0),vec3(.12,.09,s*.085),vec3(.075,-.1,s*.145),.036)); d=min(d,lock_(h,vec3(.0,.1,s*.1),vec3(.03,-.1,s*.145),vec3(.04,-.3,s*.12),.034)); } }
  if(P[39]>.5) { // beard
    float b=ell(h-vec3(.075,-.125,0),vec3(.085,.085,.092)); b=max(b,h.y+.055-.25*max(0.,.13-h.x)); b=min(b,lock_(h,vec3(.1,-.13,0),vec3(.12,-.18,0),vec3(.1,-.27,0),.05));
    for(float s=-1.;s<2.;s+=2.) b=min(b,limb(h,vec3(.155,-.062,s*.01),vec3(.13,-.085,s*.062),.016,.006));
    U(r,(b+.004*sin(h.z*110.))*.8,15.); }
  U(r,d*.85,15.);
  if(P[40]>.5&&P[40]<1.5){ // flat cap
    U(r,smax(ell(h-vec3(-.01,.1,0),vec3(.19,.105,.18)),-(h.y-.07),.02)*.8,21.);
    U(r,smax(ell(h-vec3(.13,.082,0),vec3(.1,.022,.11)),-(h.x-.07),.01)*.7,21.); }
  if(P[40]>1.5&&P[40]<2.5){ // headscarf
    float hs=abs(ell(h-vec3(-.02,.03,0),vec3(.178,.182,.166)))-.01; hs=max(hs,-(ell(h-vec3(.16,-.05,0),vec3(.13,.17,.125)))); U(r,hs*.7,21.);
    U(r,limb(h,vec3(.06,-.15,.03),vec3(.05,-.25,.05),.03,.02),21.); }
  if(P[40]>2.5){ // wide hat
    U(r,max(length(h.xz+vec2(.02,0))-.27,abs(h.y-.095-.35*dot(h.xz,h.xz))-.014)*.7,21.);
    U(r,smax(ell(h-vec3(-.02,.11,0),vec3(.155,.15,.145)),-(h.y-.09),.02)*.8,21.); U(r,torus(h-vec3(-.02,.118,0),.143,.016),19.); }
}
void head(vec3 h,inout vec2 r){
  gH=h;
  float sk=ell(h-vec3(-.01,.025,0),vec3(.145,.152,.132));
  float jaw=ell(h-vec3(.045,-.075,0),vec3(.088,.092,.085));
  float chin=ell(h-vec3(.088,-.132,0),vec3(.036,.03,.036));
  float f=smin(smin(sk,jaw,.07),chin,.05);
  f=smax(f,-ell(h-vec3(.172,-.008,.06),vec3(.035,.026,.036)),.03);
  f=smax(f,-ell(h-vec3(.172,-.008,-.06),vec3(.035,.026,.036)),.03);
  f=smin(f,limb(h,vec3(.132,.0,0),vec3(.155,-.048,0),.007,.0125),.016);
  f=smin(f,ell(h-vec3(.128,-.094,0),vec3(.014,.011,.024)),.014);
  for(float s=-1.;s<2.;s+=2.) f=smin(f,ell(h-vec3(-.005,-.02,s*.134),vec3(.028,.04,.014)),.01);
  U(r,f*.85,14.);
  if(FIT<.5) hairTamsin(h,r); else hairOther(h,r);
}
float sleeveFold(vec3 p){ return .006*sin(p.y*70.+p.x*30.); }
vec2 map(vec3 p){
  vec2 r=vec2(9.,0.);
  float ground=p.y;
  p=whole(p);
  vec3 t=torso(p), c=chest(t);
  float wide=FIT>.5?P[41]:0.;
  // --- legs
  for(float s=-1.;s<2.;s+=2.){
    vec3 hip=vec3(P[1],.93+P[0],s*.088);
    vec3 ank=s>0.?vec3(P[13],P[14],P[15]):vec3(P[16],P[17],P[18]); ank+=vec3(0,.085,0);
    float fp=s>0.?P[19]:P[20];
    ank=reach(hip,ank,.878);
    vec3 kn=joint(hip,ank,.44,.44,vec3(1,.1,s*.22));
    float lg=smin(limb(p,hip,kn,.096+wide*.3,.064),limb(p,kn,mix(kn,ank,.5),.062,.058),.03);
    if(FIT>1.5) lg+=.04;                                       // long skirts hide the knees
    U(r,lg,9.);
    vec3 bt=mix(kn,ank,.3);
    float bo=limb(p,bt,ank,.071,.048);
    vec3 ft=p-ank; ft.xy=rot(fp)*ft.xy;
    bo=smin(bo,limb(ft,vec3(-.018,-.035,0),vec3(.115,-.05,0),.046,.036),.035);
    bo=max(bo,-(ft.y+.088));
    U(r,bo*.9,19.);
    vec3 cu=normalize(ank-bt); vec3 q=p-bt-cu*.02; float al=dot(q,cu); U(r,max(length(q-cu*al)-.078,abs(al)-.022)*.9+(FIT>1.5?.04:0.),FIT<.5?17.:19.);
    if(FIT<.5){ vec3 k=p-kn-vec3(.022,0,0); U(r,max(ell(k,vec3(.062,.078,.066)),-(k.x+.0)),3.); // knee cops
      vec3 g=p-mix(bt,ank,.5)-vec3(.018,0,0); U(r,max(limb(p,mix(bt,ank,.16)+vec3(.014,0,0),mix(bt,ank,.8)+vec3(.014,0,0),.072,.054),-(g.x+.0)),3.); }
  }
  // --- torso
  float tor=smin(ell(t-vec3(0,.0,0),vec3(.125+wide,.13,.155+wide)),ell(c-vec3(.0,.38,0),vec3(.12+wide*.8,.2,.158+wide*.6)),.16);
  tor=smin(tor,limb(c,vec3(-.005,.49,-.14),vec3(-.005,.49,.14),.07,.07),.07);
  U(r,tor,16.);
  U(r,limb(c,vec3(-.01,.52,0),vec3(.012,.68,0),.062,.054),14.);
  // --- arms: hands are given in chest space
  for(float s=-1.;s<2.;s+=2.){
    vec3 sh=vec3(-.005,.49,s*.185); vec3 ha=s>0.?vec3(P[7],P[8],P[9]):vec3(P[10],P[11],P[12]);
    ha=reach(sh,ha,.515);
    vec3 el=joint(sh,ha,.265,.255,vec3(-.55,-.75,s*.55));
    U(r,smin(limb(c,sh,el,.068+wide*.15,.05),limb(c,el,mix(el,ha,.5),.05,.046),.03)+sleeveFold(c)*.5,FIT<.5?16.:16.);
    vec3 wr=mix(el,ha,.86);
    if(FIT<.5){ float w=limb(c,mix(el,ha,.22),wr,.056,.043); U(r,(w+.004*sin(dot(c-el,normalize(ha-el))*190.))*.9,17.); }
    else { U(r,limb(c,mix(el,ha,.4),wr,.052,.05),16.); U(r,limb(c,mix(el,ha,.78),wr,.056,.056),21.); }
    vec3 d=normalize(ha-el);
    float hd=ell(c-ha-d*.02,vec3(.047,.045,.04));
    hd=smin(hd,limb(c,ha+d*.01,ha+d*.065+vec3(0,-.012,0),.032,.022),.02);
    hd=smin(hd,limb(c,ha+vec3(.01,.02,-s*.02),ha+d*.045+vec3(.01,.028,-s*.03),.016,.012),.012);
    U(r,hd,14.);
  }
  if(FIT<.5){
    // breastplate with a keel and a bronze rim
    float bp=abs(smin(ell(c-vec3(.008,.37,0),vec3(.14,.19,.168)),ell(c-vec3(.05,.33,0),vec3(.11,.13,.1)),.06))-.008;
    bp=max(max(bp,c.y-.485+.9*max(0.,.1-abs(c.z))*.6),-(c.y-.19-.25*abs(c.z))); U(r,bp*.7,3.);
    U(r,max(abs(length((c-vec3(.0,.5,0)).xz*vec2(1.,.92))-.088)-.016,abs(c.y-.515)-.035),3.);     // gorget
    U(r,max(abs(ell(c-vec3(.01,.19,0),vec3(.146,.5,.164)))-.006,abs(c.y-.185-.18*abs(c.z))-.012)*.8,1.);
    // belt, and the long divided skirt of a campaign coat
    U(r,max(abs(length(t.xz*vec2(1.,.84))-.128)-.014,abs(t.y-.085)-.024)*.8,19.);
    U(r,box(t-vec3(.132,.085,0),vec3(.012,.03,.032),.006),1.);
    float f=max(0.,.07-t.y); float a=atan(t.z,t.x);
    float rad=.128+.2*f+.05*P[25]*f*smoothstep(.3,-1.,cos(a)); float len=.44+.03*sin(a*9.);
    vec2 q=t.xz*vec2(1.,.86)+vec2(.14*P[25]*f*f*3.,0);
    float sk=max(abs(length(q)-rad-.014*sin(a*8.)*min(1.,f*5.))-.01,max(t.y-.07,-t.y-len));
    sk=max(sk,-(abs(abs(a)-.0)-.1-.55*f)*.14);                               // split at the front
    U(r,sk*.6,16.);
    // steel tassets on the hips
    for(float s=-1.;s<2.;s+=2.) for(float i=0.;i<2.;i++){ vec3 k=t-vec3(.02,-.035-.085*i,s*(.168+.022*i)); k.yz=rot(s*.2)*k.yz;
      U(r,box(k,vec3(.082-.006*i,.055,.012),.01)*.9,3.); }
    // layered pauldron on the right, bare cloak clasp on the left
    for(float i=0.;i<3.;i++){ vec3 k=c-vec3(-.005,.515-.055*i,.205+.028*i); k.yz=rot(.5+.22*i)*k.yz;
      U(r,max(abs(ell(k,vec3(.108-.008*i,.075,.085)))-.008,-k.y-.012)*.75,3.); U(r,max(abs(ell(k,vec3(.112-.008*i,.079,.089)))-.006,abs(k.y+.006)-.009)*.75,1.); }
    U(r,sphere(c-vec3(.085,.475,-.115),.026),1.);
    // crimson banner strip: knotted at the hip, trailing behind
    vec3 kn=t-vec3(.07,.07,.15); U(r,ell(kn,vec3(.034,.03,.03)),11.);
    for(float i=0.;i<2.;i++){ vec3 b=t-vec3(.06-.03*i,.06,.168+.016*i); float g=-b.y; b.x+=P[25]*.5*g*g+.02*sin(g*14.+P[26]*6.283+i*2.)+.1*g*i; b.z-=.1*g+.01*sin(g*9.+P[26]*6.283);
      U(r,max(max(abs(b.z)-.007,abs(b.x)-.034+.006*sin(g*60.)),max(-g,g-.42+.12*i+.3*abs(b.x)))*.6,11.); }
    // cloak: hangs from both shoulders, heavier on the left
    vec3 k=c-vec3(-.1,.52,-.02); float g=max(0.,-k.y); float w=P[25];
    k.x+=.05+.14*g+w*.42*g*g+.03*sin(g*6.+P[26]*6.283)*g*(1.+w); k.x-=-.0+.9*k.z*k.z*(1.-.45*g);
    float fold=.018*sin(k.z*42.+.8*sin(g*4.))*min(1.,g*3.);
    float hem=.98+.03*sin(k.z*31.)+.05*sin(k.z*13.+1.)+.02*sin(k.z*83.);
    float cl=max(max(abs(k.x+fold)-.012,abs(k.z)-.185-.14*g),max(-g-.0+(-k.y<0.?k.y:0.),g-hem));
    U(r,cl*.55,22.);
    // rolled collar of the cloak
    vec3 o=c-vec3(-.02,.53,0); o.xy=rot(.25)*o.xy; U(r,(length(vec2(length(o.xz*vec2(1.,.82))-.118,o.y*.8))-.036-.003*sin(atan(o.z,o.x)*11.+o.y*40.))*.8,22.);
  } else {
    float f=max(0.,.1-t.y), a=atan(t.z,t.x);
    float len=P[42]; float rad=.135+wide+P[43]*f;
    float sk=max(abs(length(t.xz*vec2(1.,.86))-rad-.012*sin(a*9.)*min(1.,f*4.))-.012,max(t.y-.1,-t.y-len-.01*sin(a*7.)));
    if(FIT<1.5) sk=max(sk,-(abs(a)-.08-.5*f)*.14);
    U(r,sk*.6,16.);
    U(r,max(abs(length(t.xz*vec2(1.,.86))-.134-wide)-.014,abs(t.y-.09)-.024)*.8,19.);
    U(r,box(t-vec3(.14+wide,.09,0),vec3(.01,.026,.028),.006),1.);
    if(FIT<1.5||FIT>2.5){ // lapels and buttons
      U(r,max(abs(ell(c-vec3(.004,.37,0),vec3(.132+wide*.8,.22,.17+wide*.6)))-.01,max(-(abs(c.z)-.03-.24*max(0.,c.y-.28)),abs(c.y-.3)-.22))*.7,16.);
      for(float i=0.;i<3.;i++) U(r,sphere(c-vec3(.135+wide*.9-.012*i,.18+.09*i,.045),.012),1.); }
    // scarf / shawl
    vec3 o=c-vec3(0,.53,0); U(r,(length(vec2(length(o.xz*vec2(1.,.84))-.105,o.y*.75))-.04-.003*sin(atan(o.z,o.x)*9.+o.y*50.))*.8,21.);
    if(FIT<1.5) U(r,max(limb(c,vec3(.1,.5,.05),vec3(.15+wide,.26,.07),.032,.036),abs(c.x-.11-wide*.6)-.06),21.);
    if(FIT>1.5&&FIT<2.5){ // apron
      float ap=max(abs(length(t.xz*vec2(1.,.86))-rad-.022)-.009,max(abs(a)-.72,max(t.y-.1,-t.y-len*.82))); U(r,ap*.55,17.);
      U(r,max(abs(ell(c-vec3(.006,.35,0),vec3(.138+wide*.8,.24,.172+wide*.6)))-.008,max(abs(c.z)-.085,abs(c.y-.24)-.15))*.7,17.); }
    if(FIT>2.5){ // heavy cape over the shoulders
      float cp=max(abs(ell(c-vec3(-.01,.36,0),vec3(.21+wide,.27,.27+wide)))-.012,-(c.y-.18-.03*sin(a*9.))); cp=max(cp,-(.07+.3*max(0.,.5-c.y)-abs(c.z)+max(0.,-c.x)*9.)); U(r,cp*.6,21.); }
  }
  head(headp(c),r);
  // --- lance
  if(P[23]>.5){
    vec3 sh=vec3(-.005,.49,.185), ha=reach(sh,vec3(P[7],P[8],P[9]),.515);
    float la=P[21]+P[2]; vec3 d=normalize(vec3(cos(la)*cos(P[22]),sin(la),sin(P[22])*cos(la)));
    vec3 q=c-ha-vec3(.008,0,.0); float al=dot(q,d); vec3 v=q-d*al; 
    vec3 up=normalize(cross(d,vec3(0,0,1))); float a=dot(v,up), b=dot(v,cross(d,up)); al+=P[24];
    U(r,max(length(v)-.0165,abs(al)-.82),19.);
    U(r,max(length(v)-.022-.003*sin(al*210.),abs(al)-.17),17.);
    U(r,limb(vec3(a,al,b),vec3(0,-.82,0),vec3(0,-.93,0),.026,.004),1.);
    float bl=al-.84; float prof=bl<.07?mix(.02,.062,clamp(bl/.07,0.,1.)):.062*(1.-clamp((bl-.07)/.31,0.,1.));
    U(r,max(abs(b)*1.6+abs(a)-prof,max(-bl,bl-.38))*.5,3.);
    U(r,limb(vec3(a,al,b),vec3(-.085,.845,0),vec3(.085,.845,0),.016,.016),1.); U(r,sphere(vec3(a,al-.82,b),.034),1.);
    vec3 w=c-ha-d*(.76-P[24]); float g=-w.y; w.x+=P[25]*.5*max(g,0.)+.03*sin(g*16.+P[26]*6.283); w.z+=.012*sin(g*11.);
    U(r,max(max(abs(w.z)-.007,abs(w.x)-.03),max(-g-.02,g-.3+.4*abs(w.x)))*.6,11.);
    if(P[33]>.01) { float gl=max(abs(length(vec2(al-1.0,a))-.2-.14*P[33])-.009,abs(b)-.008); U(r,gl*.8,8.); }
  }
  r.x=max(r.x,-ground);
  return r;
}
void detail(vec3 p,vec3 n,inout float mat,inout float lit){
  vec3 c=chest(torso(whole(p))); vec3 h=headp(c);
  if(mat==14.){
    lit=clamp(lit*.72+.27,0.,.96);
    if(length(h)<.2&&h.x>.0){
      float side=sign(h.z); float z=abs(h.z);
      // --- eyes
      vec2 e=vec2(z-.0605,h.y+.012); float open=1.-P[28];
      float ex=e.x+.006; float top=.03*open*(1.-pow(abs(ex/.037),2.4))+.003, bot=-.024*mix(open,.4,step(open,.2))*(1.-pow(abs(ex/.036),3.));
      bool inEye=e.y<top&&e.y>bot&&abs(ex)<.036;
      float gx=e.x*side-P[34]*.014;
      if(inEye&&open>.25){
        mat=18.; lit=.82-.4*smoothstep(.0,.03,e.y+.012);
        vec2 i=vec2(gx,e.y-.001); float R=length(i*vec2(1.25,1.));
        if(R<.0265){ mat=20.; lit=.3+.5*smoothstep(.012,-.022,i.y); if(R>.0215) lit=.06; if(R<.0095) { mat=6.; lit=.05; } }
        if(length(i-vec2(-.0085,.0105))<.0062) { mat=18.; lit=1.; }
      }
      // upper lash, thicker outward; lower lash hint
      float lash=abs(e.y-top-.002); 
      if(abs(ex)<.0385&&lash<(.0055+.0035*smoothstep(-.02,.035,ex))) { mat=15.; lit=.02; }
      if(open>.25&&abs(ex-.01)<.02&&abs(e.y-bot+.001)<.0022) { mat=14.; lit=.3; }
      // --- brows
      float by=.0505+P[35]*.014+.005*(1.-pow(abs(e.x/.04),2.))+P[29]*(e.x+.01)*.5;
      if(abs(e.x-.002)<.036&&abs(e.y-by)<.0058-.0035*smoothstep(-.02,.04,e.x)) { mat=15.; lit=.2; }
      // --- mouth
      float mx=h.z; float mw=.023+.01*abs(P[31])+.004*P[30]; float my=-.096+P[31]*mx*mx*22.-P[31]*.006;
      float mo=.0024+.017*P[30]*(1.-pow(abs(mx)/mw,2.));
      if(abs(mx)<mw&&abs(h.y-my)<mo){ mat=P[30]>.15?11.:14.; lit=P[30]>.15?(.12+.4*smoothstep(.0,-.014,h.y-my)):.16; if(P[30]>.3&&h.y-my>mo*.45) { mat=18.; lit=.85; } }
      if(P[30]<.15&&abs(mx)<.014&&abs(h.y-my+.013)<.002) lit-=.14;
      // small scar over the left cheek, warm blush
      if(FIT<.5&&h.z<0.&&abs((h.y+.052)+(h.z+.085)*.9)<.0026&&abs(h.z+.085)<.016) lit-=.22;
      if(P[44]>.01&&length(vec2(z-.075,h.y+.05)*vec2(1.,1.8))<.03) lit-=.1*P[44];
    }
  }
  if(mat==15.){ float s=.5+.5*sin(atan(h.z,h.x+.03)*52.+h.y*9.+noise(h*vec3(30.,9.,30.))*4.); lit=lit*(.86+.22*s); if(h.y>.06&&h.y<.1+.03*s&&n.x<.3) lit+=.13*s; }
  if(mat==3.) lit=lit*.86+.05*noise(p*60.);
  if(mat==22.||mat==16.) lit=lit*.95+.06*(fbm(c*18.)-.45);
  if(mat==17.) lit=lit*.88+.1;
  if(mat==19.) lit=lit*.95+.06*noise(c*50.);
  if(mat==8.) lit=.8;
}
