// sheathe.swift in.png out.png — paint the claws out of a paw photo (claw polygons in 3x coords, hand-placed)
import Foundation; import CoreGraphics; import ImageIO; import UniformTypeIdentifiers
let a = CommandLine.arguments
let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil)!
let img = CGImageSourceCreateImageAtIndex(src, 0, nil)!
let W = img.width, H = img.height
let buf = UnsafeMutablePointer<UInt8>.allocate(capacity: W * H * 4); buf.initialize(repeating: 0, count: W * H * 4)
let ctx = CGContext(data: buf, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.draw(img, in: CGRect(x: 0, y: 0, width: W, height: H))
var px = Array(UnsafeBufferPointer(start: buf, count: W * H * 4))
// (polygon, y at which the toe ends: above it patch with fur from higher up, below it erase)
let claws: [([(Double, Double)], Double)] = [
  ([(0,280),(46,266),(88,290),(76,332),(62,360),(64,450),(0,450)], -1),
  ([(50,400),(95,372),(134,382),(140,420),(114,442),(90,472),(80,550),(50,550),(46,470)], 478),
  ([(296,400),(330,366),(358,372),(364,410),(344,442),(330,482),(326,545),(296,540),(300,470)], 492),
  ([(610,350),(640,326),(668,342),(680,400),(696,470),(686,526),(660,520),(648,452),(620,412)], 444),
]
func inside(_ p: [(Double, Double)], _ x: Double, _ y: Double) -> Bool {
  var c = false; var j = p.count - 1
  for i in 0..<p.count { let (xi, yi) = p[i], (xj, yj) = p[j]
    if (yi > y) != (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi { c.toggle() }; j = i }
  return c
}
let s = Double(W) / 284.0 / 3.0   // polygons were placed on a 3x view of the 284-wide cut
let orig = px
var mask = [Bool](repeating: false, count: W * H)
var fadeA = [Double](repeating: 1, count: W * H)
for (poly, toe) in claws {
  let P = poly.map { ($0.0 * s, $0.1 * s) }, T = toe * s
  for y in 0..<H { for x in 0..<W {
    // bitmap rows run top-down
    let yy = Double(y)
    if !inside(P, Double(x) + 0.5, yy + 0.5) { continue }
    let i = (y * W + x) * 4
    // fur on both sides of the claw on this row? then the claw lies over the toe: patch; otherwise erase
    var l = x, r = x
    while l > 0 && inside(P, Double(l) + 0.5, yy + 0.5) { l -= 1 }
    while r < W - 1 && inside(P, Double(r) + 0.5, yy + 0.5) { r += 1 }
    let lo = orig[(y * W + max(0, l - 2)) * 4 + 3] > 160, ro = orig[(y * W + min(W - 1, r + 2)) * 4 + 3] > 160
    if toe < 0 || yy > T || !(lo || ro) { px[i] = 0; px[i+1] = 0; px[i+2] = 0; px[i+3] = 0; continue }
    // fur from above: walk up until we leave the claw
    var k = 1; while k < 60 && inside(P, Double(x) + 0.5, yy - Double(k) + 0.5) { k += 1 }
    let sy = y - k - 2
    if sy >= 0 { let j = (sy * W + x) * 4
      if orig[j+3] < 160 { for c in 0..<4 { px[i+c] = 0 }; continue }
      for c in 0..<4 { px[i+c] = orig[j+c] } }
    mask[y * W + x] = true
    fadeA[y * W + x] = min(1, (T - yy) / (8 * s * 3))
  } }
}
// blend the patches: smooth fill diffused in from the surrounding fur, plus the clone's fine texture
let clone = px
var f = px.map { Double($0) }
for _ in 0..<60 { let g = f
  for y in 1..<(H-1) { for x in 1..<(W-1) where mask[y * W + x] {
    for c in 0..<4 { let i = (y * W + x) * 4 + c
      f[i] = (g[i - 4] + g[i + 4] + g[i - W * 4] + g[i + W * 4]) / 4 } } } }
for y in 1..<(H-1) { for x in 1..<(W-1) where mask[y * W + x] {
  for c in 0..<4 { let i = (y * W + x) * 4 + c
    var b = 0.0; for dy in -1...1 { for dx in -1...1 { b += Double(clone[i + (dy * W + dx) * 4]) } }
    let v = f[i] + 0.35 * (Double(clone[i]) - b / 9)
    px[i] = UInt8(max(0, min(255, v * fadeA[y * W + x]))) } } }
for i in 0..<(W * H * 4) { buf[i] = px[i] }
let out = ctx.makeImage()!
let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[2]) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dst, out, nil); CGImageDestinationFinalize(dst); print("ok", W, H)
