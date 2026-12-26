// The night city and sky around the stadium.
import * as T from 'three';
export function buildCity(scene) {
  const G = new T.Group(); scene.add(G); let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const B = [], red = [];
  for (let i = 0; i < 620; i++) {
    const a = rnd() * 6.283, r = 175 + rnd() ** 1.15 * 760, x = Math.cos(a) * r * .92, z = Math.sin(a) * r; if (Math.abs(x) < 95 && Math.abs(z) < 118) continue;
    const near = 1 - Math.min(1, (r - 175) / 700), end = Math.abs(z) > Math.abs(x) ? 1 : .8; let h = (20 + rnd() ** 2.8 * 185) * (.75 + .6 * Math.exp(-(((r - 300) / 150) ** 2))) * end; if (near > .80) h = Math.min(h, 34 + rnd() * 26); const w = 15 + rnd() * 22, d = 15 + rnd() * 22, rot = rnd() < .2 ? rnd() : 0, k = rnd();
    B.push([x, 0, z, w, h, d, rot, k]); if (h > 90) { B.push([x, h, z, w * .7, h * .16, d * .7, rot, k]); if (rnd() < .6) B.push([x, h * 1.16, z, w * .4, h * .1, d * .4, rot, k]); if (h > 135) { B.push([x, h * 1.16, z, .9, h * .28, .9, 0, -1]); red.push([x, h * 1.44, z]); } else red.push([x + w * .3, h * 1.17, z]); }
  }
  const g = new T.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); const bk = new Float32Array(B.length); const m = new T.MeshStandardMaterial({ color: 0x1a2236, roughness: .45, metalness: .35, envMapIntensity: .5 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bk; varying vec3 vO; flat varying vec3 vS,vNo; flat varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vO=position*sc; vS=sc; vK=bk; vNo=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; flat varying vec3 vS,vNo; flat varying float vK; float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        if(vK>=0.&&abs(vNo.y)<.5){ float u=abs(vNo.x)>.5?vO.z+vNo.x*77.:vO.x+vNo.z*31.; vec2 cell=vec2(vK<.4?2.1:(vK<.75?3.2:1.5),3.5); vec2 q=vec2(u+200.,vO.y)/cell, id=floor(q), f=fract(q); vec2 aa=fwidth(q);
          vec2 e=vK<.4?vec2(.16,.24):(vK<.75?vec2(.05,.34):vec2(.10,.10)); vec2 w=smoothstep(e-aa,e+aa,f)*smoothstep(e-aa,e+aa,1.-f); float win=mix(w.x*w.y,(1.-2.*e.x)*(1.-2.*e.y),smoothstep(.35,.9,max(aa.x,aa.y)));
          float fl=hh(vec2(id.y,vK*91.)), r=hh(id+vK*37.), on=step(.72-.25*step(.8,fl),r)*step(.10,fl); float avg=.17; on=mix(on,avg,smoothstep(.6,1.6,max(aa.x,aa.y)));
          float t=hh(id*1.7+vK*11.); vec3 col=mix(vec3(1.,.62,.28),vec3(.62,.82,1.),step(.68,t*.7+fract(vK*7.)*.45)); totalEmissiveRadiance+=col*win*on*(.10+.75*pow(hh(id+3.3),3.))*1.25; diffuseColor.rgb*=.6+.4*win;
          float crown=smoothstep(vS.y-2.2,vS.y-1.8,vO.y)*step(.70,fract(vK*13.)); vec3 cc=fract(vK*29.)<.4?vec3(.1,.5,1.):(fract(vK*29.)<.7?vec3(1.,.25,.55):vec3(.1,.9,.9)); totalEmissiveRadiance+=cc*crown*1.3; }
        else if(vK>=0.) diffuseColor.rgb*=.4;`);
  };
  const im = new T.InstancedMesh(g, m, B.length), o = new T.Object3D(); B.forEach((b, i) => { o.position.set(b[0], b[1], b[2]); o.scale.set(b[3], b[4], b[5]); o.rotation.y = b[6]; o.updateMatrix(); im.setMatrixAt(i, o.matrix); bk[i] = b[7]; }); g.setAttribute('bk', new T.InstancedBufferAttribute(bk, 1)); im.frustumCulled = false; G.add(im);
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(red.flat(), 3)); const pm = new T.PointsMaterial({ color: new T.Color(9, .5, .3), size: 2.4, transparent: true }); G.add(new T.Points(pg, pm));
  const gr = new T.Mesh(new T.CircleGeometry(1500, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x0a0e18, roughness: 1 })); gr.position.y = -.4; G.add(gr);
  const sky = new T.Mesh(new T.SphereGeometry(2400, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: /* glsl */`varying vec3 vD; uniform float uT; float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(vec3(i,1.)),h(vec3(i+vec2(1,0),1.)),f.x),mix(h(vec3(i+vec2(0,1),1.)),h(vec3(i+1.,1.)),f.x),f.y);} float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+7.;a*=.5;}return s;}
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(vec3(.030,.052,.135),vec3(.003,.009,.040),pow(y,.42)); c+=vec3(.20,.105,.055)*exp(-y*9.)*.35+vec3(.02,.06,.13)*exp(-y*3.5);
        vec2 q=d.xz/(y+.16)*1.1+uT*.004; float cl=smoothstep(.44,.86,fb(q)); c=mix(c,vec3(.045,.052,.095)+vec3(.11,.06,.035)*exp(-y*4.),cl*.65*smoothstep(.02,.2,y));
        vec3 g=floor(d*210.); float s=step(.9972,h(g))*smoothstep(.55,.0,length(fract(d*210.)-.5)); c+=s*(1.-cl)*vec3(.8,.9,1.)*.9*smoothstep(.12,.4,y);
        float m=dot(d,normalize(vec3(-.42,.52,.74))); c+=vec3(.95,.93,.85)*smoothstep(.99955,.99965,m)*1.6+vec3(.10,.13,.2)*pow(max(m,0.),500.); gl_FragColor=vec4(c,1.); }` })); G.add(sky);
  return { group: G, sky, update(t) { sky.material.uniforms.uT.value = t; pm.opacity = .35 + .65 * (Math.sin(t * 2.4) > 0 ? 1 : .15); } };
}
