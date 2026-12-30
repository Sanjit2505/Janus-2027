/* Three.js layer: soft bubbles that rise through the page once you scroll past the hero */
(() => {
  if (!window.THREE || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let r; try { r = new THREE.WebGLRenderer({ alpha: true }) } catch { return }
  const cv = r.domElement; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'z-index:2;pointer-events:none;opacity:0';
  document.body.appendChild(cv);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .1, 50); cam.position.z = 10;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(normalMatrix*mat3(instanceMatrix)*normal);v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec3 n,v;void main(){vec3 N=normalize(n);float f=pow(1.-abs(dot(N,normalize(v))),3.);float s=pow(max(dot(N,normalize(vec3(-.5,.6,.6))),0.),40.);gl_FragColor=vec4(mix(vec3(.3,.85,.95),vec3(1.),s),f*.5+s*.7);}'
  });
  const N = innerWidth < 860 ? 24 : 55, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), mat, N), o = new THREE.Object3D();
  const b = Array.from({ length: N }, () => ({ x: (Math.random() - .5) * 18, y: Math.random() * 14, z: (Math.random() - .5) * 6, s: .02 + Math.random() ** 3 * .15, v: .2 + Math.random() * .5 }));
  mesh.frustumCulled = false; scene.add(mesh);
  const size = () => { r.setPixelRatio(Math.min(devicePixelRatio, 1.5)); r.setSize(innerWidth, innerHeight, false); cv.style.width = cv.style.height = '100%'; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix() };
  addEventListener('resize', size); size();
  r.setAnimationLoop(t => {
    const fade = Math.min(1, Math.max(0, scrollY / innerHeight - .4));
    cv.style.opacity = fade; if (!fade) return;
    b.forEach((p, i) => {
      const y = ((p.y + t * .001 * p.v + scrollY * .002 * (p.z + 4) / 4) % 14) - 7;
      o.position.set(p.x + Math.sin(t * .001 + i) * .2, y, p.z); o.scale.setScalar(p.s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; r.render(scene, cam);
  });
})();
