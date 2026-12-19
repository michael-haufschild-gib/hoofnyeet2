/** Hinges, eye sockets and cut lines in the four 416 px paintings. The actor
 * and loose parts share the room's sampler and its one paper pass. */
export const LODGER = `
uniform sampler2D uVisitor;
uniform vec4 uLook;
uniform vec4 uProp;

vec4 paint(vec2 p) {
  return texture(uVisitor,clamp(p/416.,vec2(.003),vec2(.997)));
}

vec4 over(vec4 base,vec4 item) {
  return item+base*(1.-item.a);
}

vec2 hinge(vec2 p,vec2 pin) {
  return pin+mat2(uProp.z,-uProp.w,uProp.w,uProp.z)*(p-pin-uProp.xy);
}

// Leave the original contour and eyelash ink in place. Both lids meet on a
// bowed seam. The pupil and its painted catchlight travel together.
vec4 blink(vec4 ink,vec2 p,vec4 socket,float slope,vec3 pupil,vec3 skin) {
  vec2 local=p-socket.xy;
  vec2 q=vec2(local.x-slope*local.y,local.y)/socket.zw;
  float r=length(q);
  if (r>1.1) return ink;
  if (dot(uLook.zw,uLook.zw)>.0001) {
    float old=length(p-pupil.xy);
    ink.rgb=mix(vec3(.995,.973,.946),ink.rgb,smoothstep(pupil.z,pupil.z+1.,old));
    vec2 sampleAt=local-socket.zw*uLook.zw;
    float rim=smoothstep(pupil.z-.55,pupil.z+1.,length(sampleAt));
    if (rim<1.) ink=mix(paint(pupil.xy+sampleAt),ink,rim);
  }
  float seam=.115-.27*q.x*q.x;
  float top=mix(-1.3,seam,uLook.y);
  float bottom=mix(1.3,seam,uLook.y);
  float edge=min((1.-r)*socket.z,max(top-q.y,q.y-bottom)*socket.w+1.65);
  vec3 lid=skin*(1.-.31*q.y-.095*q.x);
  float crease=abs(q.y-seam)*socket.w+12.*(1.-uLook.y);
  vec3 fill=mix(vec3(.138,.026,.082),lid,smoothstep(.45,2.6,min(edge,crease)));
  return mix(ink,vec4(fill,1.),smoothstep(-1.3,.1,edge));
}

// The two loose bubbles take different arcs, become goggles, then burst.
vec4 bubble(vec4 ink,vec2 p,vec2 origin,float radius,vec2 move,float pop) {
  vec2 local=p-origin-move;
  float r=length(local)/radius;
  if (r>1.8 || pop>=1.) return ink;
  float crack=smoothstep(.0,.3,pop);
  if (r<1. && crack<1.) {
    vec4 soap=paint(origin+local);
    float glass=.46+.54*smoothstep(.43,.87,r);
    ink=over(ink,soap*mix(1.,glass,smoothstep(50.,100.,abs(move.x)))*(1.-crack));
  }
  float ring=1.-smoothstep(.02,.125,abs(r-.76-.94*pop));
  return over(ink,vec4(.85,.98,1.,1.)*ring*crack*(1.-pop));
}

vec4 bath(vec4 ink,vec2 p,float t) {
  if (p.y>185.) return ink;
  vec2 left=vec2(74.,119.);
  vec2 right=vec2(349.,161.);
  if (length(p-left)<16. || length(p-right)<19.) ink=vec4(0.);
  if (p.x<205.)
    ink=blink(ink,p,vec4(180.,105.,19.5,23.5),0.,vec3(190.,103.5,6.5),vec3(.97,.56,.048));
  else
    ink=blink(ink,p,vec4(225.,91.,13.4,17.5),.308,vec3(219.5,95.5,6.),vec3(.97,.56,.048));
  ink=bubble(ink,p,left,16.,uProp.xy,smoothstep(.757,.843,t));
  return bubble(ink,p,right,19.,uProp.zw,smoothstep(.796,.892,t));
}

bool monocle(vec2 p) {
  return (p.y<65. && p.x>240.) || (p.x>306. && p.y<70.);
}

vec4 tea(vec4 ink,vec2 p) {
  if (p.y>177.) return ink;
  if (p.x<215.)
    ink=blink(ink,p,vec4(200.5,80.,12.7,15.4),-.21,vec3(205.8,79.8,4.4),vec3(.66,.51,.58));
  else if (length((p-vec2(230.,94.))/vec2(14.,11.))>1.)
    ink=blink(ink,p,vec4(228.,79.,10.6,14.3),.19,vec3(224.5,79.7,4.2),vec3(.66,.51,.58));
  if (monocle(p)) ink=vec4(0.);
  vec2 lens=hinge(p,vec2(248.,65.));
  if (monocle(lens)) ink=over(ink,paint(lens));
  return ink;
}

float tiara(vec2 p) {
  float lower=53.+.0057*(p.x-222.)*(p.x-222.);
  float left=p.y<47. ? max(168.,204.-p.y) : 158.+.66*max(0.,p.y-53.);
  float right=237.-.42*max(0.,p.y-42.);
  return min(lower-p.y,min(p.x-left,right-p.x));
}

vec4 news(vec4 ink,vec2 p) {
  if (p.y>139.) return ink;
  if (p.x<215.)
    ink=blink(ink,p,vec4(194.5,114.,15.6,18.4),-.027,vec3(201.2,111.7,5.),vec3(.99,.66,.54));
  else if (length((p-vec2(231.,125.))/vec2(21.,11.))>1.)
    ink=blink(ink,p,vec4(234.,105.,13.6,16.1),.255,vec3(228.5,106.,4.9),vec3(.99,.66,.54));
  float cut=tiara(p);
  if (cut>-3.) {
    // The crown uncovers a row of wool behind the fringe.
    vec2 root=vec2(p.x,min(p.y,53.));
    float tuft=min(length(root-vec2(189.,51.))-18.,length(root-vec2(215.,52.))-21.);
    tuft=min(tuft,min(length(root-vec2(167.,55.))-15.,length(root-vec2(236.,57.))-15.));
    vec3 curl=mix(vec3(.865,.62,.53),vec3(.998,.946,.856),smoothstep(.0,11.,-tuft));
    ink=mix(vec4(.135,.027,.081,1.),vec4(curl,1.),smoothstep(.2,2.7,-tuft))
      * (1.-smoothstep(-.4,.4,tuft));
  }
  vec2 gold=hinge(p,vec2(201.,44.));
  float edge=tiara(gold);
  if (edge>.0) {
    vec4 jewel=paint(gold);
    jewel.rgb=mix(vec3(.125,.028,.079)*jewel.a,jewel.rgb,smoothstep(.2,2.2,edge));
    ink=over(ink,jewel*smoothstep(.0,.8,edge));
  }
  return ink;
}

bool receiver(vec2 p) {
  float x=p.x,y=p.y;
  if (y<64. || y>170. || x<229. || x>312.) return false;
  if (y<122.) return x>258.+.009*(y-98.)*(y-98.) && x<(y<77. ? 298. : 307.);
  if (x>285.) return y<158.-.108*(x-299.)*(x-299.);
  float base=x<238. ? 154.+.69*(x-230.) : 169.5-.021*(x-249.)*(x-249.);
  return y>122.+.04*max(0.,252.-x)*max(0.,252.-x) && y<base;
}

vec4 hotline(vec4 ink,vec2 p) {
  if (p.y>200.) return ink;
  if (length(p-vec2(190.,75.))>11. && length(p-vec2(229.,75.))>11.) {
    if (p.x<210.)
      ink=blink(ink,p,vec4(169.,55.,23.8,25.3),-.08,vec3(179.5,56.7,6.),vec3(.64,.7,.084));
    else
      ink=blink(ink,p,vec4(241.5,57.,19.1,23.9),.08,vec3(234.,57.9,6.),vec3(.64,.7,.084));
  }
  if (receiver(p)) {
    float vest=p.x-236.-.8*(p.y-150.);
    vec3 velvet=mix(vec3(.91,.49,.048),vec3(.12,.02,.08),smoothstep(-3.,-1.,vest));
    ink=vec4(velvet,1.)*(1.-smoothstep(-.5,.5,vest));
    float chin=length(p-vec2(219.,107.))-45.;
    vec3 cheek=mix(vec3(.69,.72,.052),vec3(.12,.02,.08),smoothstep(-4.,-2.,chin));
    ink=over(ink,vec4(cheek,1.)*(1.-smoothstep(-.5,.5,chin)));
  }
  vec2 phone=hinge(p,vec2(255.,166.));
  if (receiver(phone)) {
    vec4 hand=paint(phone);
    if (phone.x>287. && phone.y>142.) {
      float cuff=158.-phone.y-.108*(phone.x-299.)*(phone.x-299.);
      hand.rgb=mix(vec3(.12,.02,.08)*hand.a,hand.rgb,smoothstep(.6,2.6,cuff));
    }
    ink=over(ink,hand);
  }
  return ink;
}

vec4 lodger(vec2 p,float t) {
  if (min(p.x,p.y)<-52. || max(p.x,p.y)>416.) return vec4(0.);
  vec4 ink=paint(p);
  if (t<.36) return ink;
  if (uLook.x<.5) return bath(ink,p,t);
  if (uLook.x<1.5) return tea(ink,p);
  if (uLook.x<2.5) return news(ink,p);
  return hotline(ink,p);
}
`;
