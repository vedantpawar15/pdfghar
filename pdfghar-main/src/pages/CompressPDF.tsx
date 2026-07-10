import { useState, useCallback, useEffect } from "react";
import { Header } from "@/components/Header";
import { ConversionLoadingOverlay } from "@/components/ConversionLoadingOverlay";
import { Download, Upload, File as FileIcon, X, CheckCircle2 } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { useToast } from "@/hooks/use-toast";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

type CompressionLevel = "extreme" | "recommended" | "less";

const levels: { key: CompressionLevel; title: string; desc: string; ratio: number }[] = [
  { key: "extreme", title: "EXTREME COMPRESSION", desc: "Less quality, high compression", ratio: 0.30 },
  { key: "recommended", title: "RECOMMENDED COMPRESSION", desc: "Good quality, good compression", ratio: 0.55 },
  { key: "less", title: "LESS COMPRESSION", desc: "High quality, less compression", ratio: 0.78 },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface CompressionResult {
  originalSize: number;
  compressedSize: number;
  savingsPercent: string;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

const CompressPDF = () => {
  const [file, setFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [level, setLevel] = useState<CompressionLevel>("recommended");
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<CompressionResult | null>(null);
  const { toast } = useToast();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      if (acceptedFiles[0].size > MAX_FILE_SIZE) {
        toast({ title: "File too large", description: `Maximum file size is 25 MB. Your file is ${(acceptedFiles[0].size / 1024 / 1024).toFixed(1)} MB.`, variant: "destructive" });
        return;
      }
      setFile(acceptedFiles[0]);
    }
  }, [toast]);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    maxSize: MAX_FILE_SIZE,
    multiple: false,
    maxFiles: 1,
    noClick: true,
    noKeyboard: true,
  });

  useEffect(() => {
    if (!file) { setThumbnail(null); setResult(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: 0.5 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d")!;
        await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
        if (!cancelled) setThumbnail(canvas.toDataURL("image/png"));
      } catch {
        if (!cancelled) setThumbnail(null);
      }
    })();
    return () => { cancelled = true; };
  }, [file]);

  const handleCompress = async () => {
    if (!file) return;
    setIsProcessing(true);
    try {
      const apiUrl = import.meta.env.VITE_LIBREOFFICE_API_URL;
      const apiKey = import.meta.env.VITE_LIBREOFFICE_API_KEY;
      if (!apiUrl || !apiKey) throw new Error("LibreOffice API not configured");

      const formData = new FormData();
      formData.append("file", file);
      formData.append("level", level);

      const response = await fetch(`${apiUrl}/compress-pdf`, {
        method: "POST",
        headers: { "x-api-key": apiKey },
        body: formData,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Compression failed" }));
        throw new Error(err.error || "Compression failed");
      }

      const originalSize = parseInt(response.headers.get("X-Original-Size") || "0", 10);
      const compressedSize = parseInt(response.headers.get("X-Compressed-Size") || "0", 10);
      const savings = response.headers.get("X-Savings-Percent") || "0";

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = response.headers.get("X-Original-Name") || "compressed.pdf";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setResult({ originalSize, compressedSize, savingsPercent: savings });
      toast({ title: "Compression complete!", description: `${formatSize(originalSize)} → ${formatSize(compressedSize)} (${savings}% saved)` });
    } catch (error: any) {
      toast({ title: "Compression failed", description: error?.message || "Please try again.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" {...getRootProps()}>
      <ConversionLoadingOverlay open={isProcessing} statusText="Compressing PDF..." />
      <Header />

      {isDragActive && (
        <div className="fixed inset-0 z-40 bg-primary/5 border-4 border-dashed border-primary flex items-center justify-center">
          <div className="bg-card rounded-2xl p-10 shadow-2xl text-center">
            <Upload className="h-16 w-16 text-primary mx-auto mb-4 animate-bounce" />
            <p className="text-2xl font-bold text-primary">Drop your PDF here</p>
          </div>
        </div>
      )}

      <input {...getInputProps()} />

      <main className="flex-1 flex flex-col items-center justify-center px-4">
        {!file ? (
          <div className="w-full max-w-2xl text-center py-16 md:py-24">
            <h1 className="text-3xl sm:text-4xl md:text-[42px] font-bold text-foreground leading-tight mb-4">
              Compress PDF
            </h1>
            <p className="text-muted-foreground text-base md:text-lg mb-10 max-w-lg mx-auto">
              Reduce PDF file size while maintaining quality
            </p>
            <div className="border border-dashed border-gray-300 dark:border-gray-600 rounded-3xl px-8 py-12 sm:px-16 sm:py-14 hover:border-primary/40 transition-all max-w-xl mx-auto">
              <div className="flex flex-col items-center gap-4">
                <Upload className="h-6 w-6 text-muted-foreground" />
                <button
                  type="button"
                  onClick={open}
                  className="inline-flex items-center justify-center min-w-[280px] sm:min-w-[360px] px-12 py-4 rounded-lg bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 active:scale-[0.98]"
                >
                  Select PDF files
                </button>
                <p className="text-muted-foreground text-sm">or drop PDFs here</p>
                <p className="text-muted-foreground/60 text-xs mt-1">Max file size: 25 MB</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-4xl py-10 md:py-16">
            <div className="flex flex-col lg:flex-row gap-8">
              {/* Left: File preview */}
              <div className="flex-1">
                <div className="border rounded-xl p-6 bg-card">
                  <div className="flex items-start gap-4">
                    <div className="w-28 h-36 rounded-lg border bg-muted/30 overflow-hidden flex items-center justify-center shrink-0">
                      {thumbnail ? (
                        <img src={thumbnail} alt="PDF preview" className="w-full h-full object-contain" />
                      ) : (
                        <FileIcon className="h-10 w-10 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pt-1">
                      <p className="font-medium text-foreground text-sm truncate">{file.name}</p>
                      <p className="text-muted-foreground text-xs mt-1">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setFile(null); }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-all shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={open}
                    className="text-primary text-sm font-medium hover:underline mt-4 block"
                  >
                    + Add more files
                  </button>
                </div>
              </div>

              {/* Right: Compression levels */}
              <div className="w-full lg:w-80 shrink-0">
                <h3 className="font-bold text-lg text-foreground mb-4">Compression level</h3>
                <div className="space-y-3">
                  {levels.map((l) => {
                    const estimatedSize = file ? file.size * l.ratio : 0;
                    return (
                      <button
                        key={l.key}
                        type="button"
                        onClick={() => { setLevel(l.key); setResult(null); }}
                        className={`w-full text-left px-4 py-3.5 rounded-xl border-2 transition-all ${
                          level === l.key
                            ? "border-primary bg-primary/5"
                            : "border-transparent bg-muted/40 hover:bg-muted/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className={`text-sm font-bold ${
                              level === l.key ? "text-primary" : "text-foreground"
                            }`}>
                              {l.title}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">{l.desc}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {file && (
                              <span className={`text-xs font-semibold px-2 py-1 rounded-md ${
                                level === l.key
                                  ? "bg-primary/10 text-primary"
                                  : "bg-muted text-muted-foreground"
                              }`}>
                                ~{formatSize(estimatedSize)}
                              </span>
                            )}
                            {level === l.key && (
                              <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {result && (
                  <div className="mt-5 p-4 rounded-xl bg-green-500/10 border border-green-500/30">
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                      <span className="text-sm font-bold text-green-600 dark:text-green-400">Compressed!</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Original</span>
                      <span className="font-medium text-foreground">{formatSize(result.originalSize)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
                      <span>Compressed</span>
                      <span className="font-medium text-green-600 dark:text-green-400">{formatSize(result.compressedSize)}</span>
                    </div>
                    <div className="mt-2 w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full transition-all duration-700"
                        style={{ width: `${100 - parseFloat(result.savingsPercent)}%` }}
                      />
                    </div>
                    <p className="text-xs font-bold text-green-600 dark:text-green-400 mt-1.5 text-center">
                      {result.savingsPercent}% file size reduction
                    </p>
                  </div>
                )}

                <button
                  onClick={handleCompress}
                  disabled={isProcessing}
                  className="w-full mt-5 flex items-center justify-center gap-2 py-4 rounded-xl bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {isProcessing ? (
                    "Compressing..."
                  ) : (
                    <>
                      <Download className="h-5 w-5" />
                      Compress PDF
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t py-6">
        <div className="container mx-auto px-4 text-center">
          <p className="text-xs text-muted-foreground">
            © PDF Ghar {new Date().getFullYear()} ® - Your PDF Editor
          </p>
        </div>
      </footer>
    </div>
  );
};

export default CompressPDF;
