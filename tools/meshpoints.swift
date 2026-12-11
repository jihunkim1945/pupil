// Sprinkle coloured dots over a textured 3D model (e.g. Object Capture's model.usdz).
// Usage: swift tools/meshpoints.swift <model.usdz> <out.bin> <count> [keep]
// "keep" keeps pale colours (use it for scenes with a white bed sheet).
// Output: per point float32 x,y,z + uint8 r,g,b,a. Points are spread by surface area; colour comes from the texture.
import Foundation
import ModelIO
import CoreGraphics
import simd

let a = CommandLine.arguments
let asset = MDLAsset(url: URL(fileURLWithPath: a[1]))
asset.loadTextures()
let want = Int(a[3]) ?? 60000
let keepPale = a.count > 4 && a[4] == "keep"

func meshes(_ o: MDLObject, _ m: matrix_float4x4, _ out: inout [(MDLMesh, matrix_float4x4)]) {
  let t = (o.transform?.matrix ?? matrix_identity_float4x4)
  let mm = m * t
  if let me = o as? MDLMesh { out.append((me, mm)) }
  for c in o.children.objects { meshes(c, mm, &out) }
}
var list: [(MDLMesh, matrix_float4x4)] = []
for i in 0..<asset.count { meshes(asset.object(at: i), matrix_identity_float4x4, &list) }
print("meshes: \(list.count)")

struct Tex { let w: Int, h: Int, px: [UInt8] }
func texture(_ mat: MDLMaterial?) -> Tex? {
  guard let p = mat?.property(with: .baseColor), p.type == .texture,
        let tex = p.textureSamplerValue?.texture, let cg = tex.imageFromTexture()?.takeUnretainedValue() else { return nil }
  let w = cg.width, h = cg.height
  var px = [UInt8](repeating: 0, count: w * h * 4)
  let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
  return Tex(w: w, h: h, px: px)
}

struct Tri { let p: (SIMD3<Float>, SIMD3<Float>, SIMD3<Float>); let uv: (SIMD2<Float>, SIMD2<Float>, SIMD2<Float>); let tex: Int; let area: Float }
var tris: [Tri] = [], texes: [Tex] = []
var lo = SIMD3<Float>(repeating: .infinity), hi = SIMD3<Float>(repeating: -.infinity)

for (mesh, m) in list {
  guard let pa = mesh.vertexAttributeData(forAttributeNamed: MDLVertexAttributePosition, as: .float3) else { continue }
  let ta = mesh.vertexAttributeData(forAttributeNamed: MDLVertexAttributeTextureCoordinate, as: .float2)
  let pos = { (i: Int) -> SIMD3<Float> in
    let p = pa.dataStart.advanced(by: i * pa.stride).assumingMemoryBound(to: Float.self)
    let w = m * SIMD4<Float>(p[0], p[1], p[2], 1); return SIMD3(w.x, w.y, w.z)
  }
  let uvOf = { (i: Int) -> SIMD2<Float> in
    guard let ta else { return .zero }
    let p = ta.dataStart.advanced(by: i * ta.stride).assumingMemoryBound(to: Float.self); return SIMD2(p[0], p[1])
  }
  for sm in (mesh.submeshes as? [MDLSubmesh]) ?? [] {
    var ti = -1
    if let t = texture(sm.material) { texes.append(t); ti = texes.count - 1 }
    let ib = sm.indexBuffer(asIndexType: .uInt32).map()
    let idx = ib.bytes.assumingMemoryBound(to: UInt32.self)
    for k in stride(from: 0, to: sm.indexCount - 2, by: 3) {
      let i0 = Int(idx[k]), i1 = Int(idx[k + 1]), i2 = Int(idx[k + 2])
      let p0 = pos(i0), p1 = pos(i1), p2 = pos(i2)
      lo = simd_min(lo, simd_min(p0, simd_min(p1, p2))); hi = simd_max(hi, simd_max(p0, simd_max(p1, p2)))
      tris.append(Tri(p: (p0, p1, p2), uv: (uvOf(i0), uvOf(i1), uvOf(i2)), tex: ti, area: simd_length(simd_cross(p1 - p0, p2 - p0)) / 2))
    }
  }
}
print("triangles: \(tris.count), textures: \(texes.count), bounds: \(lo) .. \(hi)")

// Area-weighted sampling.
var cum: [Float] = []; var acc: Float = 0
for t in tris { acc += t.area; cum.append(acc) }
var data = Data(capacity: want * 16)
var g = SystemRandomNumberGenerator()
for _ in 0..<want {
  let r = Float.random(in: 0..<acc, using: &g)
  var lo = 0, hi2 = cum.count - 1
  while lo < hi2 { let mid = (lo + hi2) / 2; if cum[mid] < r { lo = mid + 1 } else { hi2 = mid } }
  let t = tris[lo]
  var u = Float.random(in: 0...1), v = Float.random(in: 0...1)
  if u + v > 1 { u = 1 - u; v = 1 - v }
  let p = t.p.0 + (t.p.1 - t.p.0) * u + (t.p.2 - t.p.0) * v
  var col: [UInt8] = [200, 160, 110, 255]
  if t.tex >= 0 {
    let tx = texes[t.tex]
    // Sample a little inside the triangle so we don't pick up the texture atlas's grey gutters.
    let cu = (1 - u - v) * 0.8 + 0.2 / 3, cv1 = u * 0.8 + 0.2 / 3, cv2 = v * 0.8 + 0.2 / 3
    let uv = t.uv.0 * cu + t.uv.1 * cv1 + t.uv.2 * cv2
    let x = min(tx.w - 1, max(0, Int(uv.x * Float(tx.w)))), y = min(tx.h - 1, max(0, Int((1 - uv.y) * Float(tx.h))))
    let i = (y * tx.w + x) * 4
    let r = tx.px[i], gg = tx.px[i + 1], b = tx.px[i + 2]
    // Untextured filler is pale grey (low saturation, light). Skip it; fur is warmer or darker.
    let mx = max(r, max(gg, b)), mn = min(r, min(gg, b))
    if !keepPale && Int(mx) - Int(mn) < 14 && mx > 120 { continue }
    // White specks: bed sheet and atlas-seam pixels baked into the fur. Fur is never this pale and grey.
    let lum = (Int(r) * 299 + Int(gg) * 587 + Int(b) * 114) / 1000
    if !keepPale && lum > 160 && Int(mx) - Int(mn) < 50 { continue }
    col = [r, gg, b, 255]
  }
  var xyz = [p.x, p.y, p.z]
  data.append(Data(bytes: &xyz, count: 12)); data.append(contentsOf: col)
}
try! data.write(to: URL(fileURLWithPath: a[2]))
print("points: \(data.count / 16)")
