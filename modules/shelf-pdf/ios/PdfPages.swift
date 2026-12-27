import CoreGraphics
import Foundation
import ImageIO

enum PdfFailure: Error {
  case locked
  case damaged
}

/// Reads PDFs that are already on this phone. Core Graphics draws one page at a time.
enum PdfPages {
  static func open(_ url: URL) throws -> CGPDFDocument {
    guard let pdf = CGPDFDocument(url as CFURL) else { throw PdfFailure.damaged }
    // Some files are encrypted only to limit printing or copying, and open with an empty password.
    if !pdf.isUnlocked && !pdf.unlockWithPassword("") { throw PdfFailure.locked }
    guard pdf.numberOfPages > 0 else { throw PdfFailure.damaged }
    return pdf
  }

  /// `number` starts at 1. `edge` is the longest side of the JPEG in pixels.
  static func render(_ url: URL, page number: Int, edge: Int, to target: URL) throws {
    guard let page = try open(url).page(at: number) else { throw PdfFailure.damaged }
    let box = page.getBoxRect(.cropBox)
    let sideways = abs(page.rotationAngle % 180) == 90
    let size = sideways ? CGSize(width: box.height, height: box.width) : box.size
    guard size.width > 0, size.height > 0 else { throw PdfFailure.damaged }
    let scale = CGFloat(edge) / max(size.width, size.height)
    let width = max(1, Int((size.width * scale).rounded())), height = max(1, Int((size.height * scale).rounded()))
    guard let context = CGContext(
      data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
    ) else { throw PdfFailure.damaged }
    context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    // The page's own transform only ever shrinks, so scale first and let it handle rotation at its natural size.
    context.scaleBy(x: scale, y: scale)
    context.concatenate(page.getDrawingTransform(.cropBox, rect: CGRect(origin: .zero, size: size), rotate: 0, preserveAspectRatio: true))
    context.drawPDFPage(page)
    guard let image = context.makeImage(),
      let output = CGImageDestinationCreateWithURL(target as CFURL, "public.jpeg" as CFString, 1, nil)
    else { throw PdfFailure.damaged }
    CGImageDestinationAddImage(output, image, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
    guard CGImageDestinationFinalize(output) else { throw PdfFailure.damaged }
  }
}
