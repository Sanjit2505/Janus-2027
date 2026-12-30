    try {
      const cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
      const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw Error('WebGL2 unavailable');
      const prog = (vs, fs) => { const P = gl.createProgram();[[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, c]) => { const o = gl.createShader(k); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + c); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(P, o) }); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P)); const c = {}; return { P, u: n => n in c ? c[n] : (c[n] = gl.getUniformLocation(P, n)) } };

      /* ---------- shaders ---------- */
      const COMMON = `uniform vec3 eye,fw,rt,up;uniform vec2 off,res;uniform float F,asp,t;
vec4 project(vec3 w){vec3 d=w-eye;float z=dot(d,fw);vec2 p=vec2(dot(d,rt)*F/asp,dot(d,up)*F)+off*z;
 return vec4(p,z*(30.+.5)/(30.-.5)-2.*30.*.5/(30.-.5),z);}
float eh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float en(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(eh(i),eh(i+vec2(1,0)),f.x),mix(eh(i+vec2(0,1)),eh(i+1.),f.x),f.y);}
vec3 env(vec3 d){vec3 c=mix(vec3(.012,.042,.058),vec3(.004,.016,.026),smoothstep(0.,.8,d.y));
 c+=vec3(.03,.2,.25)*exp(-abs(d.y+.05)*5.);
 c+=vec3(.8,.98,1.08)*smoothstep(.35,.6,d.y)*smoothstep(.5,.15,abs(d.x+.25));
 c+=vec3(.55,.75,.85)*smoothstep(.09,.02,abs(d.x-.75))*smoothstep(-.3,.2,d.y);
 c+=vec3(.08,.7,.85)*smoothstep(.14,0.,abs(d.x+.85));
 c+=vec3(1.,.72,.34)*smoothstep(.07,0.,abs(d.y-.02))*smoothstep(.2,.9,d.x);
 vec2 k=d.xz/(abs(d.y)+.25);float cl=en(k*2.)*.6+en(k*5.3)*.28+en(k*13.)*.12;
 c+=vec3(.05,.13,.17)*smoothstep(.45,.85,cl)*smoothstep(0.,.2,d.y);
 float m=max(dot(d,normalize(vec3(.34,.3,-.89))),0.);
 c+=vec3(.9,.82,.65)*(pow(m,900.)*3.+pow(m,40.)*.12);return c;}`;
      const QUAD = `in vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}`;

      const WL = -1.25; // mean water level
      const G = v => v.toFixed(5);
      /* large swells first, then medium and short waves: [dirX, dirZ, wavelength, amplitude, phase] */
      const WAVES = [[.28, .96, 6.6, .21, 0], [-.58, .81, 4.1, .12, 1.7], [.93, .37, 2.7, .072, 4.1], [-.97, .24, 1.9, .04, 2.6], [.41, .91, 1.3, .024, 5.3], [.78, -.63, .97, .009, .9], [-.22, .98, .66, .0055, 3.4], [.66, .75, .47, .0036, 2.2], [-.82, -.57, .33, .0022, 4.7]]
        .map(([x, z, L, a, p]) => { const l = Math.hypot(x, z), k = 2 * Math.PI / L; return { x: x / l, z: z / l, k, a, p, w: Math.sqrt(3.2 * k) } });
      const SEA = `uniform float wt;uniform sampler2D sim;uniform vec4 rip[8];uniform vec3 con[2];
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 noised(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f);
 float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));
 return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}
/* returns xyz displacement; fills slope and crest sharpness */
vec3 sea(vec2 p,out vec2 slope,out float pinch){
 vec3 o=vec3(0);slope=vec2(0);pinch=0.;
 vec2 q=p+1.1*vec2(noised(p*.23+vec2(wt*.03,0)).x,noised(p*.27+vec2(5.2,-wt*.035)).x);
 float calm=1.-.5*exp(-dot(p,p)*.16);
${WAVES.map((w, i) => ` {vec2 D=vec2(${G(w.x)},${G(w.z)});float group=.45+1.1*noised(q*${G(.11 + .05 * i)}-D*wt*${G(.09 + .02 * i)}+${G(i * 7.3)}).x;
  float A=${G(w.a)}*group*calm,f=dot(D,q)*${G(w.k)}-wt*${G(w.w)}+${G(w.p)},c=cos(f),n=sin(f);
  o.y+=A*n;o.xz+=D*A*${i < 3 ? '1.25' : '.9'}*c;slope+=D*${G(w.k)}*A*c;pinch+=${G(w.k)}*A*n;}`).join('\n')}
 return o;}
/* interaction: heightfield + expanding rings + contact ripples. x=height, yz=slope */
vec3 touchWater(vec2 p){vec3 r=vec3(0);
 vec2 st=(p-vec2(-7.,-8.))/14.;
 if(st.x>0.&&st.x<1.&&st.y>0.&&st.y<1.)r=texture(sim,st).rgb*vec3(.3,.34,.34);
 for(int i=0;i<8;i++){float age=t-rip[i].z;if(rip[i].w<=0.||age<0.||age>3.5)continue;
  vec2 d=p-rip[i].xy;float l=length(d)+1e-4,x=l-age*1.35;
  float a=rip[i].w*exp(-age*1.1)*exp(-x*x*5.)*smoothstep(0.,.12,age);
  r.x+=a*sin(x*13.);r.yz+=d/l*a*(13.*cos(x*13.)-10.*x*sin(x*13.));}
 for(int i=0;i<2;i++){vec2 d=p-con[i].xy;float l=length(d)+1e-4,e=exp(-l*1.7)*con[i].z,f=l*15.-wt*4.2;
  float sw=.11*exp(-l*l*4.)*con[i].z*(.85+.15*sin(wt*2.1+float(i)*3.));
  r.x+=sw+.014*e*sin(f);r.yz+=d/l*(e*(.21*cos(f)-.024*sin(f))-8.*l*sw);}
 return r;}`;

      const SKYF = COMMON + `in vec2 v;out vec4 o;
void main(){vec2 n=v*2.-1.-off;vec3 rd=normalize(fw+rt*n.x*asp/F+up*n.y/F);
 vec3 col=rd.y<0.?env(vec3(rd.x,0.,rd.z)):env(rd)*(1.-.8*smoothstep(.1,.45,rd.y));
 col+=vec3(.02,.16,.2)*exp(-abs(rd.y+.03)*14.)*exp(-pow(rd.x-.15,2.)*5.);
 o=vec4(col,1);}`;

      const SEAV = COMMON + SEA + `in vec2 uv;out vec3 wp;out vec2 base;out float hgt;
void main(){float g=uv.y/6.2831853,u=uv.x/6.2831853-.5;
 float z=8.6-(g*9.+pow(g,3.)*22.);
 float x=u*2.*(4.2+1.35*max(8.6-z,0.));
 base=vec2(x,z);vec2 sl;float pn;vec3 d=sea(base,sl,pn);
 hgt=d.y;d.y+=touchWater(base+d.xz).x;
 wp=vec3(x+d.x,${G(WL)}+d.y,z+d.z);gl_Position=project(wp);}`;

      const SEAF = COMMON + SEA + `in vec3 wp;in vec2 base;in float hgt;out vec4 o;uniform sampler2D refl;uniform float grow,detail;
float caustic(vec2 p){vec2 a=p+.5*vec2(noised(p*1.3+wt*.21).x,noised(p*1.3-wt*.17+4.).x);
 float n=noised(a*2.1+vec2(wt*.13,-wt*.09)).x,m=noised(a*2.6-vec2(wt*.11,wt*.12)+9.).x;return pow(1.-abs(n-m),9.);}
void main(){vec2 sl;float pn;sea(base,sl,pn);
 vec3 tw=touchWater(wp.xz);
 float dist=length(eye-wp);vec3 V=(eye-wp)/dist;
 /* multi-scale ripple normals */
 vec2 p=wp.xz,rg=vec2(0);
 rg+=noised(p*2.3+vec2(.31,.55)*wt).yz*.050;
 rg+=noised(mat2(.8,.6,-.6,.8)*p*4.9+vec2(-.62,.74)*wt).yz*mat2(.8,.6,-.6,.8)*.030*detail;
 rg+=noised(mat2(.28,-.96,.96,.28)*p*10.7+vec2(.9,1.1)*wt).yz*mat2(.28,-.96,.96,.28)*.011*detail;
 rg+=noised(mat2(.6,.8,-.8,.6)*p*23.+vec2(-1.4,1.7)*wt).yz*mat2(.6,.8,-.8,.6)*.0045*detail*(1.-smoothstep(3.,9.,dist));
 rg*=1.-smoothstep(6.,17.,dist);
 vec2 s=(sl+rg+tw.yz)/(1.+max(dist-9.,0.)*.12);
 vec3 N=normalize(vec3(-s.x,1.,-s.y));
 if(dot(N,V)<.04)N=normalize(N+V*(.04-dot(N,V)));
 float nv=max(dot(N,V),0.),fr=.02+.98*pow(1.-nv,5.);
 vec3 R=reflect(-V,N);R.y=abs(R.y);
 float h=clamp(hgt*1.7+.45,0.,1.);
 /* body colour: absorption by depth */
 vec3 body=mix(vec3(.002,.024,.036),vec3(.006,.13,.17),smoothstep(.15,.95,h));
 body*=.65+.55*max(dot(N,normalize(vec3(-.5,.65,.35))),0.);
 float face=max(dot(N,normalize(vec3(.75,.35,.55)))-.2,0.);
 body+=vec3(.008,.16,.2)*face*(.35+.65*h)*(1.-smoothstep(12.,22.,dist));
 /* refraction into the deep, with caustics */
 vec3 T=refract(-V,N,.75);vec2 floorP=wp.xz+T.xz/max(-T.y,.25)*.8;
 body+=vec3(.03,.38,.44)*caustic(floorP)*.26*nv*exp(-dist*.09);
 /* light through the crests */
 float thru=smoothstep(.42,1.,h)*(.35+.65*pow(max(dot(V,normalize(vec3(.25,.1,1.))),0.),2.))*(1.-nv*.55);
 body+=vec3(.02,.52,.62)*thru*.62;
 vec3 sky=env(R)*(1.-.62*smoothstep(.22,.55,R.y));
 vec3 L=normalize(vec3(.34,.3,-.89));
 float sss=pow(max(dot(V,-normalize(vec3(L.x,-.2,L.z))),0.),4.)*h*h*(1.-nv);
 body+=vec3(.0,.42,.38)*sss*.7;
 body*=exp(-vec3(.9,.16,.08)*(1.-h)*.35);
 vec3 col=mix(body,sky,clamp(fr*1.08+.025,0.,1.));
 /* GGX sun glint: roughness grows with distance so it does not shimmer */
 vec3 Hm=normalize(L+V);float rough=.07+dist*.006,a2=rough*rough*rough*rough,nh=max(dot(N,Hm),0.),den=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159*den*den),Fh=.02+.98*pow(1.-max(dot(V,Hm),0.),5.);
 col+=vec3(1.,.86,.62)*min(D*Fh/(4.*max(nv,.1)),3.)*max(dot(N,L),0.)*1.4;
 /* mirrored sculpture and gold orbit */
 vec2 ru=gl_FragCoord.xy/res+N.xz*vec2(.045,.075),px=vec2(3.,7.)/res;
 vec4 m=(texture(refl,ru)*2.+texture(refl,ru+px)+texture(refl,ru-px)+texture(refl,ru+vec2(px.x,-px.y))+texture(refl,ru+vec2(-px.x,px.y)))/6.;
 col=mix(col,m.rgb/max(m.a,.35),clamp(m.a,0.,1.)*(.22+.55*fr+.18));
 col+=m.rgb*(1.-m.a)*.35;
 /* cyan and ice highlights */
 float sp=max(dot(R,normalize(vec3(-.42,.34,-.84))),0.);
 col+=vec3(.55,.9,1.)*(pow(sp,260.)*1.3+pow(sp,30.)*.07);
 float rim=smoothstep(.62,.95,h)*smoothstep(.25,.9,pn);
 col+=vec3(.1,.72,.82)*rim*.42;
 /* champagne gold glitter path and travelling glints */
 float gs=max(dot(R,normalize(vec3(.34,.2,-.92))),0.);
 float gl2=max(dot(R,normalize(vec3(.8+.12*sin(wt*.23),.3,-.5))),0.);
 col+=vec3(1.,.73,.36)*(pow(gs,420.)*1.5+pow(gs,45.)*.13+pow(gl2,240.)*.9);
 float band=pow(.5+.5*sin(wp.x*1.1+wp.z*.7-wt*.55+2.*noised(p*.6).x),24.);
 col+=vec3(1.,.72,.34)*band*smoothstep(.55,.9,h)*.2;
 /* foam on sharp crests and around contact points */
 float fn=noised(p*9.+wt*vec2(.4,.7)).x*.6+noised(p*23.-wt*.8).x*.4;
 vec2 fp=p*7.+wt*vec2(.12,.2)+fn,fi=floor(fp);float cell=1.;
 for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 g=fi+vec2(a,b),o2=vec2(hash(g),hash(g+17.));cell=min(cell,length(g+o2-fp));}
 float foam=smoothstep(.72,1.25,pn+(h-.6)*.5)*smoothstep(.48,.78,fn)*(.35+smoothstep(.25,.75,cell));
 for(int i=0;i<2;i++){float l=length(p-con[i].xy);foam+=exp(-pow((l-.2)*7.,2.))*smoothstep(.5,.8,fn)*.6*con[i].z;
  col+=vec3(.02,.55,.7)*exp(-l*l*1.5)*(.22+.2*caustic(p*1.4))*con[i].z*grow;}
 col=mix(col,vec3(.55,.82,.86),clamp(foam,0.,1.)*.62);
 col+=vec3(.35,.9,1.)*(clamp(tw.x*1.6,0.,.16)+pow(clamp(length(tw.yz)*.7,0.,1.),2.)*.22);
 /* keep the copy readable on wide screens */
 col*=1.-.45*(1.-smoothstep(.2,.55,gl_FragCoord.x/res.x))*step(1.,asp);
 /* atmosphere */
 vec3 fog=env(vec3(-V.x,0.,-V.z))+vec3(.02,.16,.2)*.8*exp(-pow(-V.x-.15,2.)*5.);
 col=mix(col,fog,smoothstep(8.,24.,dist));
 col+=(hash(gl_FragCoord.xy+fract(wt))-.5)/255.;
 o=vec4(col,1);}`;

      /* separate curling breakers: a spiral cross-section swept along a short spine */
      const CURLV = COMMON + SEA + `in vec2 uv;uniform vec4 crest,life;out vec3 wp,wn;out vec3 q;
vec3 shape(float a,float s){
 float len=life.x,amp=life.y,curl=life.z,seed=life.w;
 float e=pow(max(sin(3.14159*a),0.),.85);
 float wob=noised(vec2(a*3.5+seed,wt*.45)).x;
 vec2 P=vec2(0);float ds=s/22.;
 for(int k=0;k<22;k++){float u=(float(k)+.5)*ds;
  float th=.12+1.15*smoothstep(0.,.45,u)+curl*(.8+.4*wob)*e*pow(u,2.6);
  P+=vec2(cos(th),sin(th))*ds;}
 float H=crest.w*amp*e*(.75+.5*wob);
 vec2 fwd=vec2(cos(crest.z),sin(crest.z)),side=vec2(-fwd.y,fwd.x);
 float f=(P.x-.55)*H*1.8+.22*sin(a*5.+seed+wt*.6)*e;
 vec2 g=crest.xy+side*(a-.5)*len+fwd*f;
 vec2 sl;float pn;vec3 d=sea(g,sl,pn);
 float y=${G(WL)}+d.y+touchWater(g+d.xz).x-.035+P.y*H*1.8+.018*sin(a*31.+s*9.-wt*3.)*s*e;
 return vec3(g.x+d.x*(1.-s),y,g.y+d.z*(1.-s));}
void main(){float a=uv.x/6.2831853,s=uv.y/6.2831853;
 vec3 p=shape(a,s),du=shape(min(a+.01,1.),s)-shape(max(a-.01,0.),s),dv=shape(a,min(s+.02,1.))-shape(a,max(s-.02,0.));
 wn=normalize(cross(du,dv)+vec3(0,1e-5,0));wp=p;q=vec3(a,s,life.y);gl_Position=project(p);}`;

      const CURLF = COMMON + SEA + `in vec3 wp,wn,q;out vec4 o;uniform vec4 life;
void main(){float a=q.x,s=q.y;vec3 V=normalize(eye-wp),N=normalize(wn);if(dot(N,V)<0.)N=-N;
 float nv=max(dot(N,V),0.),fr=.04+.96*pow(1.-nv,4.);
 vec3 R=reflect(-V,N);
 /* glassy flow striations running up the face */
 float n=noised(vec2(a*26.+life.w+sin(s*5.)*1.4,s*2.5-wt*1.1)).x;
 float streak=pow(noised(vec2(a*55.+n*2.,s*4.-wt*1.6)).x,4.);
 vec3 col=mix(vec3(.004,.07,.1),vec3(.02,.46,.56),smoothstep(.05,.85,s));
 col=mix(col,env(vec3(R.x,abs(R.y),R.z)),clamp(fr*.8+.06,0.,1.));
 col+=vec3(.3,.85,.95)*streak*(.25+.5*s);
 col+=vec3(.1,.7,.85)*pow(1.-nv,2.5)*.5;
 col+=vec3(.75,.95,1.)*pow(max(dot(R,normalize(vec3(-.4,.75,.55))),0.),70.)*1.1;
 col+=vec3(1.,.74,.36)*pow(max(dot(R,normalize(vec3(.8,.25,.4))),0.),35.)*.85;
 float lip=smoothstep(.83,.99,s),line=exp(-pow((s-.9)*38.,2.));
 col+=vec3(.55,.95,1.)*line*.65;
 float fn=noised(vec2(a*70.+life.w,s*24.-wt*2.2)).x;
 float foam=smoothstep(.45,.75,fn)*smoothstep(.8,.97,s);
 col+=vec3(.2,.9,1.)*lip*.55;
 col=mix(col,vec3(.82,.96,.98),foam*.8);
 float alpha=clamp(.55+.4*fr+.24*streak+.4*lip+foam*.5,0.,.95);
 alpha*=smoothstep(0.,.3,s)*smoothstep(0.,.3,a)*smoothstep(1.,.7,a)*smoothstep(0.,.35,q.z);
 alpha*=1.-smoothstep(.93,1.,s)*(1.-smoothstep(.35,.6,fn));
 if(alpha<.015)discard;
 o=vec4(col,alpha);}`;

      /* bubbles and floating motes around the sculpture */
      const MOTEV = COMMON + `in vec4 d;out float k;uniform float wt;void main(){
 float c=fract(d.w+wt*(.025+.04*fract(d.w*7.13)));
 vec3 p=d.xyz+vec3(sin(wt*.5+d.w*40.)*.12,c*.9,cos(wt*.4+d.w*23.)*.1);
 k=sin(3.14159*c);gl_Position=project(p);gl_PointSize=clamp((.008+.016*fract(d.w*13.7))*F*res.y/max(gl_Position.w,.1),1.5,14.);}`;
      const MOTEF = `in float k;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;
 float ring=smoothstep(.45,.8,r)*smoothstep(1.,.8,r)+.12;o=vec4(vec3(.35,.85,.95)*ring*k*.2,0);}`;

      const TUBEV = COMMON + `in vec3 pos,nor,info;uniform float rot,grow,mirror,wt;uniform vec4 poke[12];uniform vec4 push[12];
out vec3 wp,wn,q;
void main(){
 /* water running through the glass */
 float wob=.012*sin(info.x*23.-wt*2.6+info.z*3.)+.008*sin(info.x*41.+info.y*3.-wt*3.7);
 vec3 p=pos+nor*wob*(.3+.7*sin(3.14159*fract(info.x)));
 for(int i=0;i<12;i++){float age=t-poke[i].w;if(age<0.||age>4.||push[i].w<=0.)continue;
  float d=distance(pos,poke[i].xyz),a=push[i].w*exp(-age*1.5)*smoothstep(0.,.08,age);
  p+=nor*a*.07*sin(d*13.-age*12.)*exp(-d*1.6)+push[i].xyz*a*.7*exp(-d*d*3.)*cos(age*9.);}
 float c=cos(rot),n=sin(rot);mat3 M=mat3(c,0,-n,0,1,0,n,0,c);
 p=M*p*grow;p.y+=(1.-grow)*(${G(WL)})+.025*sin(t*.9);vec3 nn=M*nor;
 if(mirror>.5){p.y=2.*(${G(WL)})-p.y;nn.y=-nn.y;}
 wp=p;wn=nn;q=info;gl_Position=project(p);}`;

      const TUBEF = COMMON + `in vec3 wp,wn,q;out vec4 o;uniform sampler2D scene;uniform float wt;
void main(){vec3 N=normalize(wn),V=normalize(eye-wp);if(dot(N,V)<0.)N=normalize(N-2.*dot(N,V)*V);
 float nv=max(dot(N,V),0.),fr=.04+.96*pow(1.-nv,5.);
 float u=q.x,v=q.y,edge=pow(abs(cos(v)),6.);
 vec2 s=gl_FragCoord.xy/res,b=vec2(dot(N,rt),dot(N,up))*(.085+.10*(1.-nv));
 vec3 T=vec3(texture(scene,s-b*.82).r,texture(scene,s-b).g,texture(scene,s-b*1.18).b);
 /* subtle internal optical striations */
 float warp=sin(u*7.+q.z*2.1-wt*.9)*1.3+sin(u*17.-v+wt*.6)*.5;
 float a1=.5+.5*sin(v*5.+warp*2.+u*4.),a2=pow(.5+.5*sin(v*9.+warp*2.-u*6.+wt*1.4),10.),a3=pow(.5+.5*sin(v*19.+warp*3.+q.z),26.);
 vec3 tint=mix(vec3(.02,.14,.18),vec3(.06,.58,.72),smoothstep(.15,.95,a1));
 T=mix(T*vec3(.78,.96,.99),tint,.22);
 T+=vec3(.25,.85,.98)*a2*.16+vec3(.82,.98,1.)*a3*.12;
 /* light rising from the water */
 float low=exp(-max(wp.y-(${G(WL)}),0.)*1.7);
      T += vec3(.04, .72, .90) * low * (.18 + .42 * a1);
 vec3 R = reflect(-V, N);vec3 col = mix(T, env(R), clamp(fr + .05, 0., 1.));
 /* polished crystal-glass rims */
 float rim = max(smoothstep(.50, .96, edge), smoothstep(.50, .14, nv));
 vec3 chrome = vec3(.004, .014, .020) + env(R) * .52 + vec3(.78, .95, 1.) * pow(.5 + .5 * sin(R.y * 9. + R.x * 4.), 24.) * .85;
      col = mix(col, chrome, rim * .78);
      col += vec3(.65, .96, 1.) * exp(-pow((edge - .42) * 12., 2.)) * (.18 + .28 * a1);
      col += pow(max(dot(R, normalize(vec3(-.4, .75, .55))), 0.), 240.) * 2.2 + vec3(.85, .97, 1.) * pow(max(dot(R, normalize(vec3(.55, .55, .62))), 0.), 480.) * 2.0;
      col += vec3(1., .78, .46) * pow(max(dot(R, normalize(vec3(.85, .05, .45))), 0.), 80.) * .65;
      o = vec4(col, clamp(.72 + .24 * rim + .14 * a3 + .22 * fr, 0., 1.));
    }`;

      const RINGV = COMMON + `uniform float mirror;in vec2 uv;out float a;out float s; void main(){
      a = uv.x; s = uv.y;float r = 2.62 + uv.y * .022;
 vec3 p = vec3(cos(a) * r, 0., sin(a) * r);float c = cos(.27), n = sin(.27); p = vec3(p.x, p.z * n + p.x * .09 + .05, p.z * c); if (mirror > .5) p.y = 2. * (-1.25) - p.y; gl_Position = project(p);
    } `;
      const RINGF = `in float a, s;out vec4 o;uniform float t, grow; void main(){float k = (1. - s * s) * (.25 + pow(.5 + .5 * cos(a - t * .6), 10.) * 1.3) * grow; o = vec4(vec3(1., .74, .36) * k, 0); } `;

      const DROPV = COMMON + `in vec4 d;out float life; void main(){ gl_Position = project(d.xyz); gl_PointSize = clamp(d.w * F * res.y / max(gl_Position.w, .1), 1., 40.); life = d.w; } `;
      const DROPF = COMMON + `in float life;out vec4 o;uniform sampler2D scene; void main(){vec2 p = gl_PointCoord * 2. - 1.; p.y = -p.y;float r = dot(p, p); if (r > 1.) discard;
 vec3 N = vec3(p, sqrt(1. - r));vec3 c = texture(scene, gl_FragCoord.xy / res - p * .025).rgb * .85 + vec3(.03, .2, .27);
      c += vec3(.6, .95, 1.) * pow(1. - N.z, 2.) * .8 + pow(max(dot(N, normalize(vec3(-.5, .7, .5))), 0.), 30.); o = vec4(c, 1);
    } `;

      const sky = prog(QUAD, SKYF), water = prog(SEAV, SEAF), curl = prog(CURLV, CURLF), mote = prog(MOTEV, MOTEF), tube = prog(TUBEV, TUBEF), ring = prog(RINGV, RINGF), drop = prog(DROPV, DROPF),
        copy = prog(QUAD, `in vec2 v;out vec4 o;uniform sampler2D s, z; void main(){ o = texture(s, v); gl_FragDepth = texture(z, v).r; } `);

      /* ---------- geometry ---------- */
      const buf = (data, type = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, use); return b };
      const vao = (P, name, size, b, ib) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); const l = gl.getAttribLocation(P.P, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); if (ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null); return a };
      const grid = (nu, nv, v0, v1) => {
        const p = [], i = []; for (let a = 0; a <= nu; a++)for (let b = 0; b <= nv; b++)p.push(a / nu * Math.PI * 2, v0 + (v1 - v0) * b / nv);
        for (let a = 0; a < nu; a++)for (let b = 0; b < nv; b++) { const k = a * (nv + 1) + b, m = k + nv + 1; i.push(k, m, k + 1, k + 1, m, m + 1) }
        return { p: new Float32Array(p), i: new Uint32Array(i) }
      };
      const tri = buf(new Float32Array([-1, -1, 3, -1, -1, 3]));
      const qS = vao(sky, 'a', 2, tri), qC = vao(copy, 'a', 2, tri);
      const mk = (P, g) => { const b = buf(g.p), ib = gl.createBuffer(); const a = vao(P, 'uv', 2, b, ib); gl.bindVertexArray(a); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { a, n: g.i.length } };
      const small = () => innerWidth < 860;
      const rm = mk(ring, grid(240, 1, -1, 1));
      const seaM = mk(water, grid(small() ? 150 : 300, small() ? 150 : 280, 0, Math.PI * 2)), curlM = mk(curl, grid(small() ? 48 : 96, small() ? 22 : 36, 0, Math.PI * 2));
      const NM = small() ? 35 : 90, md = new Float32Array(NM * 4); for (let i = 0; i < NM; i++) { const a = Math.random() * 6.283, r = .4 + Math.random() ** .7 * 2.6; md.set([Math.cos(a) * r, -1.3 + Math.random() * .25, Math.sin(a) * r * .6 + .2, Math.random()], i * 4) }
      const mv = vao(mote, 'd', 4, buf(md));
      const MAXD = small() ? 160 : 420, dd = new Float32Array(MAXD * 4), db = buf(dd, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), dv = vao(drop, 'd', 4, db);

      /* ---------- liquid water orb ---------- */
      const SC = innerWidth < 860 ? .92 : 1.03, spine = [];
      const world = ([px, py, z, w]) => [(px - 445) * .0032 * SC, WL - .04 + (1245 - py) * .00293 * SC, z * SC, w * .0038 * SC];
      const PARTS = [ /* closed, thickness ratio, twist, taper, points — listed back to front */
        /* upper-left breaking curls */
        { r: .55, tw: 1.6, tp: 1, p: [[300, 760, -.45, 40], [215, 610, -.45, 62], [205, 450, -.4, 60], [140, 350, -.35, 52], [125, 265, -.3, 42], [180, 218, -.25, 32], [245, 250, -.2, 22], [245, 310, -.18, 12], [210, 320, -.17, 3]] },
        { r: .5, tw: 2.2, tp: 1, p: [[330, 700, -.3, 44], [200, 610, -.3, 58], [90, 575, -.28, 52], [25, 510, -.25, 40], [45, 440, -.2, 28], [100, 430, -.18, 17], [122, 470, -.17, 8], [95, 492, -.17, 2]] },
        { r: .5, tw: -1.8, tp: 1, p: [[320, 640, -.5, 26], [270, 500, -.5, 36], [290, 400, -.45, 28], [255, 355, -.4, 14], [215, 375, -.4, 3]] },
        /* tall ring */
        { closed: 1, r: .5, tw: 1, p: [[565, 205, -.15, 62], [730, 250, -.1, 74], [812, 400, 0, 70], [815, 600, .05, 64], [755, 800, 0, 76], [640, 925, -.1, 80], [505, 915, -.2, 66], [415, 775, -.3, 62], [385, 560, -.3, 66], [425, 340, -.25, 60]] },
        { closed: 1, r: .4, tw: -1, p: [[560, 285, .02, 24], [690, 330, .08, 40], [740, 470, .12, 30], [725, 660, .14, 42], [640, 810, .08, 36], [515, 800, -.05, 26], [455, 650, -.12, 36], [450, 460, -.12, 28], [485, 345, -.08, 22]] },
        /* right-hand fin and the foam swirl inside the ring */
        { r: .2, tw: 1.4, tp: 1, p: [[885, 590, -.05, 4], [830, 680, .15, 58], [720, 790, .25, 84], [590, 880, .2, 62], [440, 880, .05, 28], [360, 830, 0, 4]] },
        { r: .45, tw: 2.5, tp: 1, p: [[690, 830, -.15, 30], [615, 775, -.05, 40], [540, 800, .02, 30], [525, 855, .06, 18], [570, 880, .07, 8], [600, 850, .07, 2]] },
        /* broad crossing ribbons */
        { r: .24, tw: 2.6, tp: 1, p: [[40, 700, 0, 10], [180, 590, .2, 70], [330, 645, .3, 95], [440, 800, .32, 82], [570, 930, .35, 105], [650, 1055, .3, 80], [560, 1170, .15, 55], [400, 1180, 0, 8]] },
        { r: .28, tw: -2.2, tp: 1, p: [[10, 760, .05, 8], [85, 930, .3, 70], [220, 1070, .45, 92], [400, 1115, .5, 70], [545, 1030, .48, 60], [640, 900, .35, 34], [720, 760, .2, 3]] },
        /* front loop */
        { closed: 1, r: .45, tw: 1, p: [[330, 605, .3, 42], [170, 665, .4, 58], [62, 810, .45, 48], [55, 1000, .5, 62], [180, 1150, .55, 64], [380, 1208, .55, 54], [565, 1165, .45, 66], [640, 1040, .35, 52], [590, 890, .25, 48], [470, 740, .2, 40]] },
        { r: .3, tw: 1.8, tp: 1, p: [[120, 760, .35, 4], [120, 960, .6, 36], [270, 1100, .68, 46], [450, 1150, .68, 34], [590, 1100, .55, 4]] }];
      const spline = (P, closed, f) => {
        const n = P.length, m = closed ? n : n - 1, x = Math.min(f * m, m - 1e-6), i = Math.floor(x), k = x - i, at = j => P[closed ? (j + n) % n : Math.max(0, Math.min(n - 1, j))];
        const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); return b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k * k + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k * k * k))
      };
      const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l) }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const sculpt = (() => {
        const NU = small() ? 110 : 200, NV = small() ? 28 : 44, pos = [], nor = [], info = [], idx = [], tips = [];
        PARTS.forEach((S, pi) => {
          const P = S.p.map(world), closed = !!S.closed, base = pos.length / 3, ring = [];
          const at = f => spline(P, closed, closed ? ((f % 1) + 1) % 1 : Math.max(0, Math.min(1, f)));
          for (let i = 0; i <= NU; i++) {
            const f = i / NU, c = at(f), T = unit(at(f + .004).map((x, j) => x - at(f - .004)[j]).slice(0, 3));
            const side = unit(crs([0, 0, 1], T)), front = crs(T, side), a = S.tw * Math.sin(f * Math.PI * 2 + pi) * .55, ca = Math.cos(a), sa = Math.sin(a);
            const W = side.map((x, j) => x * ca + front[j] * sa), H = front.map((x, j) => x * ca - side[j] * sa);
            const w = Math.max(.004, c[3] * (S.tp ? Math.min(1, .12 + Math.sin(Math.PI * Math.min(.98, f * .9 + .02)) * 1.15) : 1)), h = w * S.r;
            if (i % 5 === 0) spine.push(c.slice(0, 3));
            for (let k = 0; k <= NV; k++) {
              const v = k / NV * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v);
              for (let j = 0; j < 3; j++) { pos.push(c[j] + W[j] * cv * w + H[j] * sv * h) }
              nor.push(...unit([0, 1, 2].map(j => W[j] * cv / w + H[j] * sv / h))); info.push(f, v, pi)
            }
          }
          if (S.tp && pi < 3) tips.push(at(.93).slice(0, 3));
          for (let i = 0; i < NU; i++)for (let k = 0; k < NV; k++) { const a = base + i * (NV + 1) + k, b = a + NV + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
        });
        /* wind every triangle to match its outward normal, so back faces can be culled */
        for (let i = 0; i < idx.length; i += 3) {
          const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], g = j => pos.slice(j * 3, j * 3 + 3), p = g(a),
            n = crs(g(b).map((x, j) => x - p[j]), g(c).map((x, j) => x - p[j]));
          if (n[0] * nor[a * 3] + n[1] * nor[a * 3 + 1] + n[2] * nor[a * 3 + 2] < 0) { idx[i + 1] = c; idx[i + 2] = b }
        }
        const va = gl.createVertexArray(); gl.bindVertexArray(va);
        for (const [name, d] of [['pos', pos], ['nor', nor], ['info', info]]) { buf(new Float32Array(d)); const l = gl.getAttribLocation(tube.P, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0) }
        buf(new Uint32Array(idx), gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null);
        return { a: va, n: idx.length, tips }
      })();

      /* ---------- textures and targets ---------- */
      const tex = () => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x };
      const target = depth => ({ t: tex(), f: gl.createFramebuffer(), d: depth && gl.createRenderbuffer() });
      const sceneT = target(false), reflT = target(true);
      /* multisampled scene, resolved to colour and depth textures */
      const msF = gl.createFramebuffer(), msC = gl.createRenderbuffer(), msD = gl.createRenderbuffer(), depthT = tex(), SAMPLES = Math.min(small() ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES));
      gl.bindTexture(gl.TEXTURE_2D, depthT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      const sizeScene = (w, h) => {
        size(sceneT, w, h);
        gl.bindTexture(gl.TEXTURE_2D, depthT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthT, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, msF);
        for (const [r, f, a] of [[msC, gl.RGBA8, gl.COLOR_ATTACHMENT0], [msD, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r) }
      };
      const size = (o, w, h) => {
        gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0);
        if (o.d) { gl.bindRenderbuffer(gl.RENDERBUFFER, o.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.d) }
      };

      /* ---------- water simulation ---------- */
      const S = 220, CELL = 14 / S; let cur = new Float32Array(S * S), prev = new Float32Array(S * S); const field = new Float32Array(S * S * 3), simT = tex();
      const splash = (wx, wz, amp, rad = 3) => { const cx = Math.round((wx + 7) / CELL), cz = Math.round((wz + 8) / CELL); for (let j = -rad; j <= rad; j++)for (let i = -rad; i <= rad; i++) { const x = cx + i, z = cz + j, d = Math.hypot(i, j) / rad; if (x > 1 && z > 1 && x < S - 2 && z < S - 2 && d < 1) cur[z * S + x] -= amp * (.5 + .5 * Math.cos(d * Math.PI)) } };
      const step = () => { for (let z = 1; z < S - 1; z++)for (let x = 1, i = z * S + 1; x < S - 1; x++, i++) { const e = Math.min(x, z, S - 1 - x, S - 1 - z); prev[i] = ((cur[i - 1] + cur[i + 1] + cur[i - S] + cur[i + S]) * .5 - prev[i]) * (e < 12 ? .92 : .986) } [cur, prev] = [prev, cur] };
      const upload = () => {
        for (let z = 1; z < S - 1; z++)for (let x = 1, i = z * S + 1; x < S - 1; x++, i++) { field[i * 3] = cur[i]; field[i * 3 + 1] = (cur[i + 1] - cur[i - 1]) / (2 * CELL); field[i * 3 + 2] = (cur[i + S] - cur[i - S]) / (2 * CELL) }
        gl.bindTexture(gl.TEXTURE_2D, simT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB16F, S, S, 0, gl.RGB, gl.FLOAT, field)
      };

      /* ---------- wave height on the CPU (for droplets) ---------- */
      let wt = 0;
      const seaY = (x, z) => WAVES.reduce((h, w, i) => i < 4 ? h + w.a * Math.sin((w.x * x + w.z * z) * w.k - wt * w.w + w.p) : h, WL);
      const rip = new Float32Array(32); let ri = 0;
      const ripple = (x, z, amp) => { rip.set([x, z, C.t, amp], ri * 4); ri = (ri + 1) % 8 };
      const con = new Float32Array(6);

      /* ---------- curling crests: position, heading, height, spine length, period ---------- */
      const CRESTS = (innerWidth < 860 ? [
        { x: -1.7, z: -1, yaw: .3, H: .9, len: 2.5, T: 11, o: .34 },
        { x: 1.8, z: .3, yaw: 2.95, H: .7, len: 2.2, T: 12, o: .7 }] : [
        { x: -2.6, z: -.9, yaw: .12, H: .85, len: 2.4, T: 12, o: .34 },
        { x: 2.55, z: .75, yaw: 2.7, H: .85, len: 2.3, T: 13, o: .72 },
        { x: 1.5, z: 2.3, yaw: 3.3, H: .5, len: 2.4, T: 10, o: .2 },
        { x: -3.6, z: -5.2, yaw: .5, H: 1, len: 4.6, T: 16, o: .55 }]).map((c, i) => ({ ...c, seed: i * 7.31 + 1.3, cr: new Float32Array(4), lf: new Float32Array(4) }));
      const crests = (dt) => {
        for (const c of CRESTS) {
          const ph = still ? .45 : (wt / c.T + c.o) % 1, rise = Math.sin(Math.PI * ph), amp = Math.pow(rise, .45), curlA = 2.2 + 2.8 * Math.min(1, ph / .65);
          const fx = Math.cos(c.yaw), fz = Math.sin(c.yaw), run = (ph - .5) * .7, x = c.x + fx * run, z = c.z + fz * run;
          c.cr.set([x, z, c.yaw, c.H]); c.lf.set([c.len, amp, curlA, c.seed]);
          /* spray torn from the lip */
          if (!still && ph > .45 && ph < .85 && Math.random() < dt * 7) {
            const a = (Math.random() - .5) * .5, h = c.H * amp;
            spill([x - fz * a * c.len + fx * h * .15, seaY(x, z) + h * 1.15, z + fx * a * c.len + fz * h * .15], [fx * .45, .35, fz * .45], 1, .5)
          }
        }
      };

      /* ---------- droplets ---------- */
      const drops = [];
      const spill = (p, v, n, spread) => {
        for (let i = 0; i < n && drops.length < MAXD; i++) {
          const r = () => (Math.random() - .5) * spread;
          drops.push({ x: p[0] + r() * .12, y: p[1] + r() * .12, z: p[2] + r() * .12, vx: v[0] + r(), vy: v[1] + Math.random() * spread * .7, vz: v[2] + r(), s: .01 + Math.random() ** 3 * .03 })
        }
      };
      const fall = dt => {
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i]; d.vy -= 6.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
          if (d.vy < 0 && d.y < seaY(d.x, d.z)) { splash(d.x, d.z, d.s * 1.6, 3); drops.splice(i, 1) }
        }
      };

      /* ---------- camera and pointer ---------- */
      const norm = a => { const l = Math.hypot(...a); return a.map(x => x / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const C = { eye: [0, .9, 7.2], off: [0, 0], F: 2.5, asp: 1, rot: 0, grow: 1, t: 0 };
      const poke = new Float32Array(48), push = new Float32Array(48); let pi = 0;
      const ray = (cx, cy) => { const nx = cx / innerWidth * 2 - 1 - C.off[0], ny = 1 - cy / innerHeight * 2 - C.off[1]; return norm(C.fw.map((f, i) => f + C.rt[i] * nx * C.asp / C.F + C.up[i] * ny / C.F)) };
      const hitTube = rd => {
        const o = C.eye.map((v, i) => v - OC[i]), b = dot(o, rd), h = b * b - dot(o, o) + (OR * C.grow) ** 2; if (h < 0) return null;
        const k = -b - Math.sqrt(h), p = o.map((v, i) => v + rd[i] * k), n = norm(p);
        if (C.t - oh[3] > .25) oh = [...n, C.t];
        return { m: n, w: p.map((v, i) => v + OC[i]) }
      };
      let last = null, lastPoke = 0;
      const act = (cx, cy, down) => {
        if (!C.fw) return; const now = performance.now();
        const dx = last ? cx - last.x : 0, dy = last ? cy - last.y : 0, dt = last ? Math.max(8, now - last.n) : 16; last = { x: cx, y: cy, n: now };
        const speed = Math.min(1, Math.hypot(dx, dy) / dt / 2.2), rd = ray(cx, cy), h = hitTube(rd);
        if (h) {
          if (down || (speed > .04 && now - lastPoke > 70)) {
            lastPoke = now;
            let d = down ? C.fw.map(x => x) : C.rt.map((r, i) => r * dx - C.up[i] * dy); d = norm(d[0] || d[1] || d[2] ? d : C.fw);
            const a = Math.cos(C.rot), b = Math.sin(C.rot), power = down ? 1 : .25 + speed * .75;
            poke.set([...h.m, C.t], pi * 4); push.set([(a * d[0] - b * d[2]) * .34, d[1] * .34, (b * d[0] + a * d[2]) * .34, power], pi * 4); pi = (pi + 1) % 12;
            spill(h.w, C.rt.map((r, i) => (r * dx - C.up[i] * dy) / dt * .7 + (down ? 0 : 0)), down ? 70 : Math.round(speed * 16), down ? 2.6 : 1.1)
          }
        }
        else if (rd[1] < -.02) {
          const k = (WL - C.eye[1]) / rd[1], x = C.eye[0] + rd[0] * k, z = C.eye[2] + rd[2] * k;
          if (down) { splash(x, z, .55, 7); ripple(x, z, .11); spill([x, seaY(x, z) + .05, z], [0, 1.5, 0], innerWidth < 860 ? 22 : 40, 1.4) }
          else { splash(x, z, .05 + speed * .22, 4); if (speed > .45) spill([x, seaY(x, z) + .05, z], [dx / dt * .5, 1.2 * speed, dy / dt * .3], Math.round(speed * 5), .9) }
        }
      };
      let mx = 0, my = 0, x = 0, y = 0;
      addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; if (e.pointerType !== 'touch') act(e.clientX, e.clientY) });
      const ui = e => e.target.closest('a,button,summary,details');
      addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || ui(e)) return; last = null; act(e.clientX, e.clientY, true) });
      /* touch: splash on a tap only, so scrolling never splashes by accident */
      let tap = null;
      addEventListener('touchstart', e => { const p = e.touches[0]; last = null; tap = ui(e) || e.touches.length > 1 ? null : { x: p.clientX, y: p.clientY, n: performance.now() } }, { passive: true });
      addEventListener('touchend', e => { if (!tap) return; const p = e.changedTouches[0]; if (Math.hypot(p.clientX - tap.x, p.clientY - tap.y) < 12 && performance.now() - tap.n < 450) { last = null; act(p.clientX, p.clientY, true) } tap = null }, { passive: true });
      addEventListener('touchmove', e => { const p = e.touches[0]; act(p.clientX, p.clientY) }, { passive: true });

      /* ---------- liquid water orb ---------- */
      const OR=1.38, OC=[0,.2,0];
      const ORBF=COMMON+`in vec2 v;out vec4 o;uniform float wt,rot,mirror,grow;uniform vec4 hit;uniform sampler2D scene;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1)),f.x),f.y),f.z);}
/* swirling flow coordinates: twist around the view axis, then warp */
vec3 flow(vec3 p){float a=rot+wt*.12+p.y*1.5+.35*sin(p.x*2.+wt*.5);float c=cos(a),s=sin(a);p.xz=mat2(c,-s,s,c)*p.xz;
 p+=.55*(vec3(n3(p*1.5+wt*.22),n3(p*1.5+7.-wt*.18),n3(p*1.5+13.+wt*.2))-.5);return p;}
float folds(vec3 q){return sin(q.y*3.6+q.x*2.+n3(q*1.3)*3.-wt*.8);}
float map(vec3 p){float l=length(p);vec3 n=p/l,q=flow(n);
 float rim=smoothstep(.55,.95,n3(n*5.+vec3(0,-wt*.5,wt*.2)));
 float d=.055*folds(q)+.08*(n3(q*2.)-.5)+.09*rim*n3(n*11.+wt*.6);
 float age=t-hit.w;if(age>0.&&age<3.)d+=.08*sin(24.*distance(n,hit.xyz)-age*14.)*exp(-age*2.-distance(n,hit.xyz)*2.);
 return l-${OR.toFixed(2)}*grow-d;}
void main(){
 vec2 a=v*2.-1.-off;vec3 rd=normalize(fw+rt*a.x*asp/F+up*a.y/F),ro=eye;
 if(mirror>.5){ro.y=${G(2*WL)}-ro.y;rd.y=-rd.y;}
 vec3 C=vec3(${OC.map(G).join()});C.y+=.06*sin(t*.9);
 vec3 oc=ro-C;float b=dot(oc,rd),h=b*b-dot(oc,oc)+2.9;if(h<0.)discard;
 float s=max(0.,-b-sqrt(h)),end=-b+sqrt(h),near=9.,d=0.;bool ok=false;
 for(int i=0;i<64&&s<end;i++){d=map(oc+rd*s);near=min(near,d);if(d<.002){ok=true;break;}s+=d*.6;}
 float cover=ok?1.:smoothstep(.012,.002,near);if(cover<=0.)discard;
 vec3 p=oc+rd*s;vec2 e=vec2(.008,-.008);
 vec3 N=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
 vec3 q=flow(normalize(p));float f=folds(q),g=n3(q*3.4+3.),fr=pow(1.-max(0.,dot(N,-rd)),3.);
 vec3 bend=refract(rd,N,.75),R=reflect(rd,N);
 vec3 back=env(bend)*2.;if(mirror<.5)back=texture(scene,clamp(v+vec2(dot(N,rt),dot(N,up))*.09,0.,1.)).rgb*1.3;
 float nv=max(dot(N,-rd),0.),F0=.02+.98*pow(1.-nv,5.);
 float thick=clamp(2.*1.38*grow*max(dot(-N,bend),0.),.05,2.8);
 vec3 xp=p+bend*thick,xn=normalize(xp+.16*(vec3(n3(xp*3.+wt*.4),n3(xp*3.+5.-wt*.3),n3(xp*3.+9.))-.5));
 vec3 out_=refract(bend,-xn,1.333);if(dot(out_,out_)<.01)out_=reflect(bend,-xn);
 vec3 through;
 for(int k=0;k<3;k++){vec3 d2=normalize(mix(bend,out_,.94+.06*float(k)));
  vec3 bg=env(d2)*1.5;
  if(mirror<.5){vec2 uv2=clamp(v+vec2(dot(d2-rd,rt),dot(d2-rd,up))*.22,0.,1.);bg=mix(bg,texture(scene,uv2).rgb*1.5,.75);}
  through[k]=bg[k];}
 vec3 trans=exp(-vec3(1.15,.36,.26)*thick);
 vec3 col=through*trans+vec3(.006,.11,.14)*(1.-trans);
 float ca=pow(1.-abs(n3(xp*3.6+vec3(0,wt*.5,0))-n3(xp*4.3-vec3(wt*.4,0,0)+9.)),10.);
 col+=vec3(.18,.62,.68)*ca*.18*thick*.6;
 col+=vec3(.03,.22,.27)*smoothstep(.1,1.,f)*.18;
 col=mix(col,env(R)*1.2+vec3(.015,.075,.095),clamp(F0*1.15+.04,0.,1.));
 vec3 L1=normalize(vec3(-.5,.7,.55)),L2=normalize(vec3(.75,.15,.45));
 col+=vec3(.85,.96,.98)*(pow(max(0.,dot(R,L1)),420.)*1.8+pow(max(0.,dot(R,L1)),40.)*.14);
 col+=vec3(1.,.78,.46)*pow(max(0.,dot(R,L2)),180.)*1.1;
 col+=vec3(.18,.62,.70)*pow(1.-nv,3.)*.26;
 col=col/(1.+max(col-.8,0.)*.6);
 o=vec4(col,cover);vec4 cp=project(eye+rd*s);gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,1.);}`;
      const orbP=prog(QUAD,ORBF),orbV=vao(orbP,'a',2,tri);
      let oh=[0,0,1,-9];
      const drawOrb=mirror=>{set(orbP);const u=n=>orbP.u(n);gl.uniform1f(u('wt'),wt);gl.uniform1f(u('rot'),C.rot);gl.uniform1f(u('mirror'),mirror);gl.uniform4fv(u('hit'),oh);gl.uniform1i(u('scene'),2);
        gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindVertexArray(orbV);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.BLEND)};

      /* ---------- render loop ---------- */
      const dpr = devicePixelRatio || 1, top = Math.min(dpr, 2); let Q = top, prevNow = 0, sum = 0, n = 0, acc = 0, W = 0, H = 0, amb = 0;
      const set = P => {
        gl.useProgram(P.P); gl.uniform3fv(P.u('eye'), C.eye); gl.uniform3fv(P.u('fw'), C.fw); gl.uniform3fv(P.u('rt'), C.rt); gl.uniform3fv(P.u('up'), C.up);
        gl.uniform2fv(P.u('off'), C.off); gl.uniform2f(P.u('res'), W, H); gl.uniform1f(P.u('F'), C.F); gl.uniform1f(P.u('asp'), C.asp); gl.uniform1f(P.u('t'), C.t); gl.uniform1f(P.u('grow'), C.grow)
      };
      const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE0) };
      const drawTube = (mirror) => {
        set(tube); gl.uniform1f(tube.u('rot'), C.rot); gl.uniform1f(tube.u('mirror'), mirror); gl.uniform4fv(tube.u('poke'), poke); gl.uniform4fv(tube.u('push'), push);
        gl.uniform1i(tube.u('scene'), 2); gl.uniform1f(tube.u('wt'), wt);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.CULL_FACE); gl.cullFace(mirror ? gl.FRONT : gl.BACK);
        gl.bindVertexArray(sculpt.a); gl.drawElements(gl.TRIANGLES, sculpt.n, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND)
      };
      (function loop(now = 0) {
        requestAnimationFrame(loop);
        const el = prevNow ? Math.min(now - prevNow, 100) : 16;
        if (prevNow) { sum += el; if (++n === 90) { const ms = sum / n; if (ms > 24) Q = Math.max(.7, Q * .85); else if (ms < 17.5) Q = Math.min(top, Q * 1.1); sum = n = 0 } } prevNow = now;
        const w = Math.round(innerWidth * Q), h = Math.round(innerHeight * Q);
        if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; sizeScene(W, H); size(reflT, W >> 1, H >> 1) }
        const time = now / 1000, sc = scrollY / innerHeight, ease = 1 - Math.exp(-el / 300); x += (mx - x) * ease; y += (my - y) * ease;
        const k = Math.min(1, Math.max(0, time - t0 - .4) / 2.2), e = still ? 1 : k * k * (3 - 2 * k);
        C.t = time; C.asp = W / H; C.grow = .7 + .3 * e;
        C.eye = [x * .3, .9 - y * .2, 7.2]; C.fw = norm([-C.eye[0], -.15 - C.eye[1], -C.eye[2]]); C.rt = norm(cross(C.fw, [0, 1, 0])); C.up = cross(C.rt, C.fw);
        C.off = small() ? [0, -.64 + Math.min(sc, 1.6) * 2] : [.44, .02];
        C.F = small() ? Math.min(2.6, 2.6 * C.asp) : Math.min(2.55, 1.4 * C.asp);
        C.rot = (still ? 0 : Math.sin(time * .2) * .16) + x * .2 + Math.min(sc, 3) * .3;
        wt += el / 1000 * (still ? .2 : 1);
        /* where the base of the sculpture meets the sea */
        [[-.2, .5], [.55, 0]].forEach(([mx, mz], i) => {
          const ca = Math.cos(C.rot), sa = Math.sin(C.rot);
          con.set([(ca * mx + sa * mz) * C.grow * SC, (-sa * mx + ca * mz) * C.grow * SC, e], i * 3);
          if (!still && Math.random() < el / 1000 * 1.1) spill([con[i * 3] + (Math.random() - .5) * .8, seaY(con[i * 3], con[i * 3 + 1]) + .1, con[i * 3 + 1]], [0, .9, .1], 1, .7)
        });
        /* spray from the curl tips */
        if (!still && e > .9 && Math.random() < el / 1000 * 2.4) {
          const q = Math.random() * 6.283, m = [Math.cos(q) * OR, OC[1] + Math.sin(q) * OR, .2], ca = Math.cos(C.rot), sa = Math.sin(C.rot);
          spill([ca * m[0] + sa * m[2], m[1], -sa * m[0] + ca * m[2]], [-.3, .7, 0], 2, .5)
        }
        crests(el / 1000);
        acc += el; let s = 0; while (acc >= 16 && s < 3) {
          step(); fall(.016); acc -= 16; s++;
          if (!still && ++amb % 40 === 0) splash((Math.random() - .5) * 7, (Math.random() - .5) * 5, .05, 3);
          if (!still && amb % 150 === 0) ripple(con[(amb / 150 & 1) * 3], con[(amb / 150 & 1) * 3 + 1], .022)
        }
        if (acc > 48) acc = 0; upload();

        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
        const seaSet = P => { set(P); gl.uniform1f(P.u('wt'), wt); gl.uniform4fv(P.u('rip'), rip); gl.uniform3fv(P.u('con'), con); gl.uniform1i(P.u('sim'), 0) };
        /* 1: mirrored sculpture and gold orbit */
        gl.bindFramebuffer(gl.FRAMEBUFFER, reflT.f); gl.viewport(0, 0, W >> 1, H >> 1); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        bind(2, null); bind(1, null); drawOrb(1);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); set(ring); gl.uniform1f(ring.u('mirror'), 1); gl.bindVertexArray(rm.a); gl.drawElements(gl.TRIANGLES, rm.n, gl.UNSIGNED_INT, 0); gl.depthMask(true); gl.disable(gl.BLEND);
        /* 2: sky, 3D sea and curling crests */
        gl.bindFramebuffer(gl.FRAMEBUFFER, msF); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
        set(sky); gl.bindVertexArray(qS); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.DEPTH_TEST); bind(0, simT); bind(1, reflT.t);
        seaSet(water); gl.uniform1i(water.u('refl'), 1); gl.uniform1f(water.u('detail'), small() ? .6 : 1); gl.bindVertexArray(seaM.a); gl.drawElements(gl.TRIANGLES, seaM.n, gl.UNSIGNED_INT, 0);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.BLEND);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneT.f);
        gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        /* 3: screen, keeping water depth so waves can pass in front of the glass */
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.ALWAYS);
        gl.useProgram(copy.P); bind(2, sceneT.t); bind(1, depthT); gl.uniform1i(copy.u('s'), 2); gl.uniform1i(copy.u('z'), 1); gl.bindVertexArray(qC); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthFunc(gl.LESS); bind(1, null); drawOrb(0);
        drops.forEach((d, i) => dd.set([d.x, d.y, d.z, d.s], i * 4));
        if (drops.length) { set(drop); gl.uniform1i(drop.u('scene'), 2); gl.bindBuffer(gl.ARRAY_BUFFER, db); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dd, 0, drops.length * 4); gl.bindVertexArray(dv); gl.drawArrays(gl.POINTS, 0, drops.length) }
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); set(ring); gl.uniform1f(ring.u('mirror'), 0); gl.bindVertexArray(rm.a); gl.drawElements(gl.TRIANGLES, rm.n, gl.UNSIGNED_INT, 0);
        set(mote); gl.uniform1f(mote.u('wt'), wt); gl.bindVertexArray(mv); gl.drawArrays(gl.POINTS, 0, NM); gl.depthMask(true);
        panels.forEach((p, i) => { p.style.transform = `translate(${ x * (i + 1) * 7}px, ${ y * (i + 1) * 5 }px)`; p.style.opacity = Math.max(0, e - sc * 2) })
      })();
    } catch (err) { console.error(err); document.querySelector('canvas')?.remove(); document.body.style.background = 'radial-gradient(circle at 70% 40%,#087E89,#031014 60%)' }
