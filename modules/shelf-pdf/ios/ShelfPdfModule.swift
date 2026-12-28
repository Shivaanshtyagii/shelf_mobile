import ExpoModulesCore

public class ShelfPdfModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ShelfPdf")

    AsyncFunction("pageCount") { (uri: URL) -> Int in
      try coded { try PdfPages.open(uri).numberOfPages }
    }

    AsyncFunction("renderPage") { (uri: URL, page: Int, edge: Int, target: URL) -> String in
      try coded { try PdfPages.render(uri, page: page, edge: edge, to: target) }
      return target.absoluteString
    }
  }
}

private func coded<T>(_ work: () throws -> T) throws -> T {
  do {
    return try work()
  } catch PdfFailure.locked {
    throw Exception(name: "LockedPdf", description: "This PDF needs a password.", code: "ERR_PDF_LOCKED")
  } catch PdfFailure.damaged {
    throw Exception(name: "DamagedPdf", description: "This PDF can't be read.", code: "ERR_PDF_DAMAGED")
  }
}
