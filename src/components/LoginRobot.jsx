// Robot 3D maskot halaman login (three.js, dibangun dari bentuk dasar — tanpa file model).
// Reaksi terhadap form:
//   mode "idle"  -> melayang, kepala mengikuti kursor, tersenyum, sesekali berkedip
//   mode "look"  -> menoleh ke kolom NIS/NIP, mata membesar dan mulut "o" (penasaran)
//   mode "hide"  -> menutup mata dan tersipu saat password diketik ("peek" = satu mata mengintip)
//   mode "error" -> menggeleng, alis menukik, mulut cemberut, mata oranye
//   mode "ok"    -> melompat senang, mata menyipit, senyum lebar
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const lerp = (a, b, t) => a + (b - a) * t

export default function LoginRobot({ mode = 'idle', peek = false }) {
  const wrap = useRef(null)
  const state = useRef({ mode, peek, modeAt: performance.now() })

  useEffect(() => {
    if (state.current.mode !== mode) state.current.modeAt = performance.now()
    state.current.mode = mode
    state.current.peek = peek
  }, [mode, peek])

  useEffect(() => {
    const el = wrap.current
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
    camera.position.set(0, 0.3, 6.9)
    camera.lookAt(0, 0.15, 0)

    // Cahaya: lembut dari atas + kilau tepi berwarna teal
    scene.add(new THREE.HemisphereLight(0xffffff, 0x0d5f63, 1.6))
    const key = new THREE.DirectionalLight(0xffffff, 2.4)
    key.position.set(2.5, 4, 5)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0x7ff5ea, 2.2)
    rim.position.set(-4, 2, -3)
    scene.add(rim)

    // Material
    const shell = new THREE.MeshStandardMaterial({ color: 0xf4fbfb, roughness: 0.28, metalness: 0.08 })
    const accent = new THREE.MeshStandardMaterial({ color: 0x1a9f9a, roughness: 0.35, metalness: 0.25 })
    const joint = new THREE.MeshStandardMaterial({ color: 0x2b4b52, roughness: 0.5, metalness: 0.4 })
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x0b2a30, roughness: 0.15, metalness: 0.6 })
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x6ff7ec })
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x9ffcf3 })

    const robot = new THREE.Group()
    scene.add(robot)

    // Badan
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.35, 1.25, 1.0, 6, 0.38), shell)
    body.position.y = -0.55
    robot.add(body)
    const chest = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.36, 0.08, 4, 0.06), visorMat)
    chest.position.set(0, -0.45, 0.5)
    robot.add(chest)
    const heart = new THREE.Mesh(new THREE.CircleGeometry(0.075, 32), glowMat)
    heart.position.set(-0.14, -0.45, 0.545)
    robot.add(heart)
    const bars = []
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.16), eyeMat)
      b.position.set(0.04 + i * 0.09, -0.45, 0.545)
      robot.add(b)
      bars.push(b)
    }
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.05, 12, 48), accent)
    belt.rotation.x = Math.PI / 2
    belt.scale.set(1.08, 0.82, 1)
    belt.position.y = -1.02
    robot.add(belt)

    // Pendorong (robot melayang, tanpa kaki)
    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.18, 32), joint)
    thruster.position.y = -1.25
    robot.add(thruster)
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x8ffcf0, transparent: true, opacity: 0.55 }))
    flame.rotation.x = Math.PI
    flame.position.y = -1.55
    robot.add(flame)

    // Leher + kepala
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 24), joint)
    neck.position.y = 0.16
    robot.add(neck)
    const head = new THREE.Group()
    head.position.y = 0.72
    robot.add(head)
    head.add(new THREE.Mesh(new RoundedBoxGeometry(1.5, 1.05, 1.1, 6, 0.36), shell))
    const visor = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.62, 0.2, 5, 0.18), visorMat)
    visor.position.set(0, -0.02, 0.48)
    head.add(visor)

    // Wajah di visor: mata, alis, mulut (ikut arah pandang, berubah sesuai ekspresi)
    const eyes = new THREE.Group()
    eyes.position.set(0, 0, 0.585)
    head.add(eyes)
    const eyeGeo = new THREE.CapsuleGeometry(0.075, 0.12, 6, 16)
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat)
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat)
    eyeL.position.set(-0.25, 0.06, 0)
    eyeR.position.set(0.25, 0.06, 0)
    eyes.add(eyeL, eyeR)

    const browGeo = new THREE.CapsuleGeometry(0.018, 0.13, 4, 8)
    const browL = new THREE.Mesh(browGeo, eyeMat)
    const browR = new THREE.Mesh(browGeo, eyeMat)
    browL.position.set(-0.25, 0.25, 0)
    browR.position.set(0.25, 0.25, 0)
    browL.rotation.z = browR.rotation.z = Math.PI / 2
    browL.scale.setScalar(0.001)
    browR.scale.setScalar(0.001)
    eyes.add(browL, browR)

    // Mulut: busur setengah lingkaran; scale.y > 0 senyum, ~0 datar, < 0 cemberut
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 28, Math.PI), eyeMat)
    mouth.rotation.z = Math.PI
    mouth.position.set(0, -0.15, 0)
    eyes.add(mouth)
    const mouthO = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.02, 8, 24), eyeMat)
    mouthO.position.set(0, -0.19, 0)
    mouthO.scale.setScalar(0.001)
    eyes.add(mouthO)

    // Pipi merona (muncul saat malu / senang)
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0 })
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), blushMat)
      b.scale.y = 0.6
      b.position.set(s * 0.42, -0.13, 0.586)
      head.add(b)
    }

    // Telinga + antena
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 32), accent)
      ear.rotation.z = Math.PI / 2
      ear.position.x = s * 0.8
      head.add(ear)
    }
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 12), joint)
    stalk.position.y = 0.68
    head.add(stalk)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 24), glowMat)
    bulb.position.y = 0.9
    head.add(bulb)

    // Lengan: pivot di bahu supaya bisa melambai / menutup mata; lengan bisa memanjang (teleskopik)
    const makeArm = (s) => {
      const pivot = new THREE.Group()
      pivot.position.set(s * 0.87, -0.18, 0)
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 24), joint)
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.5, 6, 16), shell)
      upper.position.y = -0.38
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 24), accent)
      hand.position.y = -0.78
      pivot.add(shoulder, upper, hand)
      pivot.userData = { upper, hand, ext: 1 }
      robot.add(pivot)
      return pivot
    }
    const setExt = (arm, target) => {
      const d = arm.userData
      d.ext = lerp(d.ext, target, 0.12)
      d.upper.scale.y = d.ext
      d.upper.position.y = -0.38 * d.ext
      d.hand.position.y = -0.78 * d.ext
    }
    const armL = makeArm(-1)
    const armR = makeArm(1)

    // Bayangan lembut di "lantai"
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48),
      new THREE.MeshBasicMaterial({ color: 0x062f33, transparent: true, opacity: 0.28 }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -2.05
    scene.add(shadow)

    // Kursor (posisi relatif terhadap robot, -1..1)
    const pointer = { x: 0, y: 0, at: 0 }
    const onMove = (e) => {
      const r = el.getBoundingClientRect()
      // Posisi kursor relatif ke kepala robot; jangkauan ~700px supaya reaksinya terasa
      const cx = r.left + r.width / 2
      const cy = r.top + r.height * 0.32
      pointer.x = THREE.MathUtils.clamp((e.clientX - cx) / 700, -1, 1)
      pointer.y = THREE.MathUtils.clamp((e.clientY - cy) / 500, -1, 1)
      pointer.at = performance.now()
    }
    window.addEventListener('pointermove', onMove)

    const resize = () => {
      const w = el.clientWidth || 1
      const h = el.clientHeight || 1
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    const eyeCyan = new THREE.Color(0x6ff7ec)
    const eyeOrange = new THREE.Color(0xffb46b)
    const start = performance.now()
    let nextBlink = start + 2500
    let raf = 0
    let visible = true
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting })
    io.observe(el)

    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      if (!visible || document.hidden) return
      const t = (now - start) / 1000
      const { mode: md, peek: pk, modeAt } = state.current
      const since = (now - modeAt) / 1000
      const k = 0.14 // kehalusan transisi

      // Melayang naik-turun
      const float = reduce ? 0 : Math.sin(t * 1.6) * 0.08
      let jump = 0
      if (md === 'ok' && !reduce) jump = Math.max(0, Math.sin(Math.min(since, 0.6) / 0.6 * Math.PI)) * 0.35
      robot.position.y = lerp(robot.position.y, float + jump, 0.2)
      shadow.scale.setScalar(1 - (float + jump) * 0.6)
      flame.scale.y = 0.85 + Math.sin(t * 18) * 0.12
      bulb.scale.setScalar(1 + Math.sin(t * 3) * 0.12)
      bars.forEach((b, i) => { b.scale.y = 0.45 + Math.abs(Math.sin(t * 2.4 + i * 0.9)) * 0.6 })

      // Arah kepala
      let yaw = pointer.x * 0.72
      let pitch = pointer.y * 0.42
      if (md === 'look') { yaw = 0.6; pitch = 0.12 }
      if (md === 'hide') { yaw = 0.15; pitch = 0.18 }
      if (md === 'error' && since < 0.9 && !reduce) yaw = Math.sin(since * 22) * 0.35 * (1 - since / 0.9)
      head.rotation.y = lerp(head.rotation.y, yaw, k)
      head.rotation.x = lerp(head.rotation.x, pitch, k)
      head.rotation.z = lerp(head.rotation.z, -yaw * 0.12, k) // sedikit memiringkan kepala
      robot.rotation.y = lerp(robot.rotation.y, yaw * 0.35, 0.06)

      // Wajah: ikut arah pandang
      eyes.position.x = lerp(eyes.position.x, (md === 'look' ? 0.09 : pointer.x * 0.13), k)
      eyes.position.y = lerp(eyes.position.y, -pitch * 0.14, k)

      // Ekspresi per mode
      const waving = md === 'idle' && t < 2.8 && !reduce
      let eyeOpenL = 1, eyeOpenR = 1, eyeSize = 1
      let smile = 0.75, mouthW = 1, oMouth = 0
      let browTilt = 0, browUp = 0, blush = 0
      if (waving) { smile = 1.1; browUp = 0.03 }
      let brows = 0
      if (md === 'look') { eyeSize = 1.18; smile = 0; mouthW = 0; oMouth = 1; browUp = 0.05; brows = 1 }
      if (md === 'hide') {
        eyeOpenL = 0.12; eyeOpenR = pk ? 1.1 : 0.12
        smile = 0.55; mouthW = 0.8; blush = 0.55
      }
      if (md === 'error') { eyeOpenL = eyeOpenR = 0.62; smile = -0.8; mouthW = 0.85; browTilt = 0.38; browUp = -0.03; brows = 1 }
      if (md === 'ok') { eyeOpenL = eyeOpenR = 0.35; smile = 1.25; mouthW = 1.2; browUp = 0.05; blush = 0.4 }

      // Kedipan (tidak saat mata tertutup)
      let blink = 1
      if (now > nextBlink) {
        const bt = (now - nextBlink) / 140
        blink = bt < 1 ? 1 - Math.sin(bt * Math.PI) * 0.9 : 1
        if (bt >= 1) nextBlink = now + 2200 + Math.random() * 2800
      }
      eyeL.scale.y = lerp(eyeL.scale.y, eyeOpenL * eyeSize * blink, 0.5)
      eyeR.scale.y = lerp(eyeR.scale.y, eyeOpenR * eyeSize * blink, 0.5)
      eyeL.scale.x = eyeR.scale.x = lerp(eyeL.scale.x, eyeSize, k)

      // Alis: tilt > 0 = ujung dalam turun (marah/kesal)
      browL.rotation.z = lerp(browL.rotation.z, Math.PI / 2 - browTilt, k)
      browR.rotation.z = lerp(browR.rotation.z, Math.PI / 2 + browTilt, k)
      browL.position.y = browR.position.y = lerp(browL.position.y, 0.25 + browUp, k)
      const bs = Math.max(0.001, lerp(browL.scale.x, brows, k))
      browL.scale.setScalar(bs)
      browR.scale.setScalar(bs)

      // Mulut
      mouth.scale.y = lerp(mouth.scale.y, smile, k)
      mouth.scale.x = lerp(mouth.scale.x, mouthW, k)
      mouth.position.y = lerp(mouth.position.y, smile < 0 ? -0.22 : -0.15, k)
      mouthO.scale.setScalar(Math.max(0.001, lerp(mouthO.scale.x, oMouth, k)))
      blushMat.opacity = lerp(blushMat.opacity, blush, 0.1)

      eyeMat.color.lerp(md === 'error' && since < 2.5 ? eyeOrange : eyeCyan, 0.15)

      // Lengan (sudut z positif = tangan bergerak ke +x; sudut x positif = tangan maju ke depan)
      let lz = -0.18
      let rz = 0.18
      let lx = 0
      let rx = 0
      let le = 1
      let re = 1
      if (md === 'hide') {
        // kedua tangan memanjang dan menutup visor; saat "peek" tangan kanan turun sedikit
        lz = 2.66; lx = 0.72; le = 1.65
        if (!pk) { rz = -2.66; rx = 0.72; re = 1.65 } // saat mengintip, tangan kanan turun ke samping badan
      } else if (md === 'idle' && t < 2.8 && !reduce) {
        rz = 2.45 + Math.sin(t * 9) * 0.35 // melambai saat halaman dibuka
      } else if (md === 'ok') {
        lz = -2.6; rz = 2.6
      } else if (!reduce) {
        lz -= Math.sin(t * 1.6) * 0.05
        rz += Math.sin(t * 1.6) * 0.05
      }
      armL.rotation.z = lerp(armL.rotation.z, lz, k)
      armR.rotation.z = lerp(armR.rotation.z, rz, k)
      armL.rotation.x = lerp(armL.rotation.x, lx, k)
      armR.rotation.x = lerp(armR.rotation.x, rx, k)
      setExt(armL, le)
      setExt(armR, re)

      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      ro.disconnect()
      io.disconnect()
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose()
        if (o.material) o.material.dispose()
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  return <div ref={wrap} className="login-robot" aria-hidden="true" />
}
