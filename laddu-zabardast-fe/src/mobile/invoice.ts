import { Capacitor, registerPlugin } from "@capacitor/core";
import { toast } from "@/hooks/use-toast";

const InvoiceDownloads = registerPlugin<{ save(options: { name: string; data: string }): Promise<void> }>("InvoiceDownloads");

export async function saveInvoice(response: Response, orderId: string): Promise<void> {
  if (!response.headers.get("content-type")?.includes("application/pdf")) {
    throw new Error("The server did not return a PDF.");
  }
  const filename = response.headers.get("content-disposition")?.match(/filename="(invoice-\d{14}\.pdf)"/i)?.[1]
    ?? `invoice-${orderId.replace(/[^a-zA-Z0-9-]/g, "")}.pdf`;
  await saveDownload(response, filename);
}

export async function saveInvoiceArchive(response: Response, month: string): Promise<void> {
  if (!response.headers.get("content-type")?.includes("application/zip")) {
    throw new Error("The server did not return an invoice archive.");
  }
  await saveDownload(response, `invoices-${month}.zip`);
}

async function saveDownload(response: Response, filename: string): Promise<void> {
  const blob = await response.blob();
  if (Capacitor.isNativePlatform()) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read the download."));
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(blob);
    });
    if (Capacitor.getPlatform() === "android") {
      await InvoiceDownloads.save({ name: filename, data: base64 });
      toast({ title: "Saved to Downloads" });
    } else {
      const { Filesystem, Directory } = await import("@capacitor/filesystem");
      await Filesystem.writeFile({ path: filename, data: base64, directory: Directory.Documents });
      toast({ title: "Saved to Files", description: "On My iPhone → Laddu Zabardast" });
    }
    return;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
