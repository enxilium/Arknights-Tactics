// Finds the figure in pictures with macOS's own subject cut-out.
// Usage: figure <picture> <mask> [<picture> <mask> ...]. A mask is white where the figure is.
import CoreImage
import Foundation
import ImageIO
import Vision

let paths = Array(CommandLine.arguments.dropFirst())
let context = CIContext()
let grey = CIColor(red: 0.5, green: 0.5, blue: 0.5)
for index in stride(from: 0, to: paths.count - 1, by: 2) {
  let url = URL(fileURLWithPath: paths[index])
  guard let art = CIImage(contentsOf: url) else { fatalError("unreadable: \(url.path)") }
  // Clear areas become plain grey, or the cut-out would see whatever colour hides in them.
  let flat = art.composited(over: CIImage(color: grey).cropped(to: art.extent))
  guard let picture = context.createCGImage(flat, from: art.extent) else { fatalError("undrawable: \(url.path)") }
  let request = VNGenerateForegroundInstanceMaskRequest()
  let handler = VNImageRequestHandler(cgImage: picture)
  try handler.perform([request])
  var mask = CIImage(color: .black).cropped(to: art.extent)
  if let found = request.results?.first {
    mask = CIImage(cvPixelBuffer: try found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler))
  }
  try context.writePNGRepresentation(
    of: mask, to: URL(fileURLWithPath: paths[index + 1]), format: .RGBA8,
    colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
}
