import { useState, useCallback, useEffect } from "react";
import { Header } from "@/components/Header";
import { ConversionLoadingOverlay } from "@/components/ConversionLoadingOverlay";
import { Upload, RotateCw, RotateCcw, Download, X, File as FileIcon, Loader2 } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { useToast } from "@/hooks/use-toast";
import { PDFDocument, degrees } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

type RotationDirection = "right" | "left";

const RotatePDF = () => {
  const [file, setFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [direction, setDirection] = useState<RotationDirection>("right");
  const [previewRotation, setPreviewRotation] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      if (acceptedFiles[0].size > MAX_FILE_SIZE) {
        toast({ title: "File too large", description: `Maximum file size is 25 MB. Your file is ${(acceptedFiles[0].size / 1024 / 1024).toFixed(1)} MB.`, variant: "destructive" });
        return;
      }
      setFile(acceptedFiles[0]);
      setPreviewRotation(0);
    }
  }, [toast]);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    multiple: false,
    maxFiles: 1,
    maxSize: MAX_FILE_SIZE,
    noClick: true,
    noKeyboard: true,
  });

  useEffect(() => {
    if (!file) { setThumbnail(null); return; }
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

  const handleDirectionChange = (dir: RotationDirection) => {
    setDirection(dir);
    setPreviewRotation(dir === "right" ? 90 : -90);
  };

  const handleRotate = async () => {
    if (!file) return;
    setIsProcessing(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const doc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      const rotationAngle = direction === "right" ? 90 : -90;
      const pages = doc.getPages();
      pages.forEach(page => {
        page.setRotation(degrees(page.getRotation().angle + rotationAngle));
      });
      const pdfBytes = await doc.save();
      const blob = new Blob([pdfBytes.slice().buffer as ArrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name.replace(/\.pdf$/i, "") + "_rotated.pdf";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Rotation complete!", description: `PDF rotated ${direction === "right" ? "90° clockwise" : "90° counter-clockwise"}.` });
    } catch (error: any) {
      toast({ title: "Rotation failed", description: error?.message || "Please try again.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" {...getRootProps()}>
      <ConversionLoadingOverlay open={isProcessing} statusText="Rotating PDF..." />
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
              Rotate PDF
            </h1>
            <p className="text-muted-foreground text-base md:text-lg mb-10 max-w-lg mx-auto">
              Rotate PDF pages clockwise or counter-clockwise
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
              {/* Left: PDF preview */}
              <div className="flex-1 flex flex-col items-center">
                <div className="border rounded-xl p-6 bg-card w-full max-w-sm mx-auto">
                  <div className="flex justify-center mb-3">
                    <div
                      className="w-48 h-64 rounded-lg border bg-muted/30 overflow-hidden flex items-center justify-center transition-transform duration-500"
                      style={{ transform: `rotate(${previewRotation}deg)` }}
                    >
                      {thumbnail ? (
                        <img src={thumbnail} alt="PDF preview" className="w-full h-full object-contain" />
                      ) : (
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground text-center truncate">{file.name}</p>
                </div>

                {/* File info bar */}
                <div className="flex items-center gap-3 mt-4 px-1">
                  <FileIcon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setFile(null); setPreviewRotation(0); }}
                    className="ml-auto text-muted-foreground hover:text-red-500 transition-all"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Right: Rotation options */}
              <div className="w-full lg:w-72 shrink-0">
                <h3 className="font-bold text-xl text-foreground mb-2">Rotate PDF</h3>
                <p className="text-sm text-muted-foreground mb-5">
                  Choose a rotation direction. The preview on the left shows how your PDF will look.
                </p>

                <p className="text-sm font-medium text-muted-foreground mb-3">Rotation</p>
                <div className="space-y-3 mb-6">
                  <button
                    type="button"
                    onClick={() => handleDirectionChange("right")}
                    className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-xl border-2 transition-all ${
                      direction === "right"
                        ? "border-primary bg-primary/5"
                        : "border-transparent bg-muted/40 hover:bg-muted/60"
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                      direction === "right" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    }`}>
                      <RotateCw className="h-5 w-5" />
                    </div>
                    <span className={`font-semibold text-sm ${
                      direction === "right" ? "text-primary" : "text-foreground"
                    }`}>
                      RIGHT
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDirectionChange("left")}
                    className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-xl border-2 transition-all ${
                      direction === "left"
                        ? "border-primary bg-primary/5"
                        : "border-transparent bg-muted/40 hover:bg-muted/60"
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                      direction === "left" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    }`}>
                      <RotateCcw className="h-5 w-5" />
                    </div>
                    <span className={`font-semibold text-sm ${
                      direction === "left" ? "text-primary" : "text-foreground"
                    }`}>
                      LEFT
                    </span>
                  </button>
                </div>

                {/* Rotate button */}
                <button
                  onClick={handleRotate}
                  disabled={isProcessing}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {isProcessing ? (
                    "Rotating..."
                  ) : (
                    <>
                      <Download className="h-5 w-5" />
                      Rotate PDF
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

export default RotatePDF;
