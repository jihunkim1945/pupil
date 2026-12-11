// Pull still frames from a video for 3D reconstruction.
// Usage: swift tools/frames.swift <video> <outdir> <step-seconds> <from> <to> [skipFrom-skipTo ...]
// Writes full-resolution JPEGs and skips blurry frames (sharpness below 70% of the median).
import AVFoundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let url = URL(fileURLWithPath: a[1]), outDir = URL(fileURLWithPath: a[2])
let step = Double(a[3])!, t0 = Double(a[4])!, t1 = Double(a[5])!
let skips: [(Double, Double)] = a.dropFirst(6).map { let p = $0.split(separator: "-").map { Double($0)! }; return (p[0], p[1]) }
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

let asset = AVURLAsset(url: url)
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero; gen.requestedTimeToleranceAfter = .zero

func sharpness(_ img: CGImage) -> Double {
  let w = 480, h = Int(Double(img.height) * 480.0 / Double(img.width))
  var px = [UInt8](repeating: 0, count: w * h)
  let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: 0)!
  ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
  var s = 0.0
  for y in 1..<(h - 1) { for x in 1..<(w - 1) {
    let i = y * w + x
    s += abs(4 * Double(px[i]) - Double(px[i - 1]) - Double(px[i + 1]) - Double(px[i - w]) - Double(px[i + w]))
  } }
  return s / Double((w - 2) * (h - 2))
}

var got: [(Double, CGImage, Double)] = []
var t = t0
while t <= t1 {
  if !skips.contains(where: { t >= $0.0 && t <= $0.1 }),
     let img = try? gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil) {
    got.append((t, img, sharpness(img)))
  }
  t += step
}
let med = got.map { $0.2 }.sorted()[got.count / 2]
var kept = 0
for (t, img, s) in got where s >= med * 0.7 {
  let f = outDir.appendingPathComponent(String(format: "f%05.2f.jpg", t))
  let d = CGImageDestinationCreateWithURL(f as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(d, img, [kCGImageDestinationLossyCompressionQuality: 0.95] as CFDictionary)
  CGImageDestinationFinalize(d); kept += 1
}
print("frames: \(got.count), kept: \(kept), median sharpness: \(String(format: "%.1f", med))")
