import PDFKit
import AppKit
let a=CommandLine.arguments; let d=PDFDocument(url:URL(fileURLWithPath:a[1]))!
for s in a[3...] { let i=Int(s)!-1; let img=d.page(at:i)!.thumbnail(of:CGSize(width:1100,height:1400),for:.mediaBox)
 let r=NSBitmapImageRep(data:img.tiffRepresentation!)!; try! r.representation(using:.jpeg,properties:[.compressionFactor:0.6])!.write(to:URL(fileURLWithPath:a[2]+"-\(i+1).jpg")) }
