package expo.modules.shelfpdf

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import kotlin.math.max
import kotlin.math.roundToInt

private class LockedPdfException(cause: Throwable) : CodedException("ERR_PDF_LOCKED", "This PDF needs a password.", cause)
private class DamagedPdfException(cause: Throwable?) : CodedException("ERR_PDF_DAMAGED", "This PDF can't be read.", cause)

/** Reads PDFs that are already on this phone. The system renderer opens one page at a time. */
class ShelfPdfModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShelfPdf")

    AsyncFunction("pageCount") { uri: String ->
      open(uri) { it.pageCount }
    }

    // `page` starts at 1. `edge` is the longest side of the JPEG in pixels.
    AsyncFunction("renderPage") { uri: String, page: Int, edge: Int, target: String ->
      open(uri) { pdf ->
        if (page !in 1..pdf.pageCount) throw DamagedPdfException(null)
        pdf.openPage(page - 1).use { sheet ->
          val scale = edge.toFloat() / max(sheet.width, sheet.height)
          val bitmap = Bitmap.createBitmap(
            max(1, (sheet.width * scale).roundToInt()), max(1, (sheet.height * scale).roundToInt()), Bitmap.Config.ARGB_8888
          )
          try {
            bitmap.eraseColor(Color.WHITE)
            sheet.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            file(target).outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 80, it) }
          } finally {
            bitmap.recycle()
          }
        }
      }
      target
    }
  }

  private fun file(uri: String) = File(requireNotNull(Uri.parse(uri).path))

  private fun <T> open(uri: String, work: (PdfRenderer) -> T): T {
    try {
      return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY).use { descriptor ->
        PdfRenderer(descriptor).use(work)
      }
    } catch (error: SecurityException) {
      throw LockedPdfException(error)
    } catch (error: IOException) {
      throw DamagedPdfException(error)
    } catch (error: IllegalArgumentException) {
      throw DamagedPdfException(error)
    } catch (error: IllegalStateException) {
      throw DamagedPdfException(error)
    }
  }
}
