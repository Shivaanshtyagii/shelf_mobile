import * as Print from "expo-print";
import { ApiError } from "./errors";

/** Opens the system's print screen for a PDF on this phone. Resolves when it is closed or handed over. */
export async function printPdf(uri: string) {
  try {
    await Print.printAsync({ uri });
  } catch (error) {
    // iOS rejects when someone closes the print screen without printing.
    if ((error as { code?: string } | null)?.code === "ERR_PRINT_INCOMPLETE" || /did not complete/i.test((error as Error)?.message ?? "")) return;
    throw new ApiError(500, "Printing isn’t available on this phone right now. Save the PDF and print it from another app.", "PRINT");
  }
}
