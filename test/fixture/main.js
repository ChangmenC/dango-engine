import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer(); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100); camera.position.set(0, 3, 8); camera.lookAt(0, 0.5, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2));
const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0x778877 })); floor.position.y = -0.1; floor.name = 'floor'; scene.add(floor);
const crate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xcc6633, roughness: 0.71 })); crate.position.set(-1.5, 0.5, 0.25); crate.name = 'crate'; scene.add(crate);
function makeLamp(x) { const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2), new THREE.MeshStandardMaterial({ color: 0x222222 })); pole.position.y = 1; g.add(pole); g.position.set(x, 0, -1); g.name = 'lamp'; scene.add(g); return g; }
makeLamp(2.25);
const hero = new THREE.Mesh(new THREE.SphereGeometry(0.4), new THREE.MeshStandardMaterial({ color: 0x3366ff })); hero.name = 'hero'; hero.position.set(0, 0.4, 2); scene.add(hero);
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05), new THREE.MeshStandardMaterial()); ring.name = 'ring'; ring.position.set(Math.sqrt(9), 0.3, 1.5); scene.add(ring);
const keys = {}; addEventListener('keydown', (e) => (keys[e.code] = 1)); addEventListener('keyup', (e) => (keys[e.code] = 0)); let on = false, last = performance.now(); document.querySelector('#go').onclick = () => { on = true; };
const wobble = Math.random();
(function loop() { requestAnimationFrame(loop); const now = performance.now(), dt = (now - last) / 1000; last = now; if (on && keys.KeyD) hero.position.x += 2 * dt; hero.scale.y = 1 + 0.05 * Math.sin(now / 300 + wobble * 6); renderer.render(scene, camera); })();
