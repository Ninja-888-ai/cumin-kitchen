import Foundation
import PDFKit
import Vision
import AppKit
func ocr(_ cg: CGImage) -> String {
  let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; r.recognitionLanguages = ["en-US"]
  try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([r])
  return (r.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
}
for a in CommandLine.arguments.dropFirst() {
  print("##### \((a as NSString).lastPathComponent)")
  if a.hasSuffix(".pdf"), let d = PDFDocument(url: URL(fileURLWithPath: a)) {
    for i in 0..<d.pageCount { let p = d.page(at: i)!
      let t = p.string ?? ""; let b = p.bounds(for: .mediaBox); let s = 2000/max(b.width,b.height)
      let img = p.thumbnail(of: CGSize(width: b.width*s, height: b.height*s), for: .mediaBox)
      let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil)!
      print("--- page \(i+1) textlayer=\(t.count)\n\(t)\n[OCR]\n\(ocr(cg))") }
  } else if let im = NSImage(contentsOfFile: a), let cg = im.cgImage(forProposedRect: nil, context: nil, hints: nil) {
    print("size \(cg.width)x\(cg.height)\n\(ocr(cg))") }
}
