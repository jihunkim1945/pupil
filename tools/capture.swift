// Photos → 3D with Apple's Object Capture (RealityKit photogrammetry). Runs on Apple Silicon Macs.
// Usage: swiftc -O tools/capture.swift -o capture && ./capture <photo-dir> <out-dir> [scene]
// Add "scene" to keep the surroundings (bed, floor) instead of cutting the subject out.
// Writes <out-dir>/points.bin (float32 x,y,z + uint8 r,g,b,a per point) and <out-dir>/model.usdz.
import Foundation
import RealityKit

let a = CommandLine.arguments
let input = URL(fileURLWithPath: a[1], isDirectory: true)
let outDir = URL(fileURLWithPath: a[2], isDirectory: true)
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

var config = PhotogrammetrySession.Configuration()
config.sampleOrdering = .sequential       // frames come from one walk around the cat
config.featureSensitivity = .high         // fur has soft texture
config.isObjectMaskingEnabled = !(a.count > 3 && a[3] == "scene")   // default: keep the cat, drop the bed

let session = try PhotogrammetrySession(input: input, configuration: config)

Task {
  do {
    for try await output in session.outputs {
      switch output {
      case .requestProgress(_, let f):
        print(String(format: "progress %.0f%%", f * 100)); fflush(stdout)
      case .requestComplete(let req, let result):
        switch result {
        case .pointCloud(let pc):
          var data = Data()
          for p in pc.points {
            var xyz = [p.position.x, p.position.y, p.position.z]
            data.append(Data(bytes: &xyz, count: 12))
            data.append(contentsOf: [p.color.x, p.color.y, p.color.z, p.color.w])
          }
          try data.write(to: outDir.appendingPathComponent("points.bin"))
          print("points: \(pc.points.count)")
        case .modelFile(let url):
          print("model: \(url.path)")
        default:
          print("done: \(req)")
        }
      case .requestError(let req, let err):
        print("error in \(req): \(err)")
      case .invalidSample(let id, let reason):
        print("skip sample \(id): \(reason)")
      case .skippedSample(let id):
        print("skipped sample \(id)")
      case .processingComplete:
        print("complete"); exit(0)
      case .processingCancelled:
        print("cancelled"); exit(1)
      default:
        break
      }
    }
  } catch {
    print("failed: \(error)"); exit(1)
  }
}

try session.process(requests: [
  .pointCloud,
  .modelFile(url: outDir.appendingPathComponent("model.usdz"), detail: .reduced),
])
RunLoop.main.run()
