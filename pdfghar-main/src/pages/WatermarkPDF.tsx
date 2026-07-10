import { useState, useCallback, useEffect, useRef } from "react";
import { Header } from "@/components/Header";
import { ConversionLoadingOverlay } from "@/components/ConversionLoadingOverlay";
import { Upload, X, Bold, Italic, Grid3X3 } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { useToast } from "@/hooks/use-toast";
import { watermarkPDF, WatermarkConfig } from "@/lib/pdfOperations";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

type Position = WatermarkConfig["position"];

const fontFamilies = [
  { value: "helvetica" as const, label: "Arial" },
  { value: "times" as const, label: "Times New Roman" },
  { value: "courier" as const, label: "Courier" },
];

const fontSizes = [12, 14, 18, 24, 30, 36, 48, 60, 72, 96];

const presetColors = [
  { r: 0.8, g: 0.1, b: 0.1, hex: "#cc1a1a" },
  { r: 0.1, g: 0.1, b: 0.8, hex: "#1a1acc" },
  { r: 0.1, g: 0.6, b: 0.1, hex: "#1a991a" },
  { r: 0.0, g: 0.0, b: 0.0, hex: "#000000" },
  { r: 0.5, g: 0.5, b: 0.5, hex: "#808080" },
  { r: 0.9, g: 0.55, b: 0.0, hex: "#e68c00" },
];

const positionGrid: { key: Position; row: number; col: number }[] = [
  { key: "top-left", row: 0, col: 0 },
  { key: "top-center", row: 0, col: 1 },
  { key: "top-right", row: 0, col: 2 },
  { key: "middle-left", row: 1, col: 0 },
  { key: "center", row: 1, col: 1 },
  { key: "middle-right", row: 1, col: 2 },
  { key: "bottom-left", row: 2, col: 0 },
  { key: "bottom-center", row: 2, col: 1 },
  { key: "bottom-right", row: 2, col: 2 },
];

const WatermarkPDF = () => {
  const [file, setFile] = useState<File | null>(null);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const [text, setText] = useState("PDF Ghar");
  const [fontFamily, setFontFamily] = useState<"helvetica" | "times" | "courier">("helvetica");
  const [fontSize, setFontSize] = useState(48);
  const [bold, setBold] = useState(true);
  const [italic, setItalic] = useState(false);
  const [color, setColor] = useState(presetColors[0]);
  const [opacity, setOpacity] = useState(0.3);
  const [position, setPosition] = useState<Position>("center");
  const [mosaic, setMosaic] = useState(false);
  const [rotation, setRotation] = useState(45);

  const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB
  const colorInputRef = useRef<HTMLInputElement>(null);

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
    multiple: false,
    maxSize: MAX_FILE_SIZE,
    noClick: true,
    noKeyboard: true,
  });

  useEffect(() => {
    if (!file) { setThumbnails([]); setPageCount(0); return; }
    let cancelled = false;
    (async () => {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const count = pdf.numPages;
        if (!cancelled) setPageCount(count);
        const thumbs: string[] = [];
        for (let i = 1; i <= Math.min(count, 20); i++) {
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 0.4 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d")!;
          await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
          thumbs.push(canvas.toDataURL("image/png"));
        }
        if (!cancelled) setThumbnails(thumbs);
      } catch {
        if (!cancelled) { setThumbnails([]); setPageCount(0); }
      }
    })();
    return () => { cancelled = true; };
  }, [file]);

  const handleWatermark = async () => {
    if (!file || !text.trim()) {
      toast({ title: "Missing info", description: "Please upload a PDF and enter watermark text.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    try {
      const config: WatermarkConfig = {
        text: text.trim(),
        fontFamily, fontSize, bold, italic,
        color: { r: color.r, g: color.g, b: color.b },
        opacity, position, mosaic, rotation,
      };
      await watermarkPDF(file, config);
      toast({ title: "Watermark added!", description: "Your watermarked PDF has been downloaded." });
    } catch (error: any) {
      toast({ title: "Watermark failed", description: error?.message || "Please try again.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCustomColor = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    setColor({ r, g, b, hex });
  };

  const getWatermarkPreviewStyle = (thumbIdx: number) => {
    if (!text.trim()) return null;
    const posMap: Record<Position, string> = {
      "top-left": "top-2 left-2",
      "top-center": "top-2 left-1/2 -translate-x-1/2",
      "top-right": "top-2 right-2",
      "middle-left": "top-1/2 left-2 -translate-y-1/2",
      "center": "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
      "middle-right": "top-1/2 right-2 -translate-y-1/2",
      "bottom-left": "bottom-2 left-2",
      "bottom-center": "bottom-2 left-1/2 -translate-x-1/2",
      "bottom-right": "bottom-2 right-2",
    };
    return posMap[position] || posMap["center"];
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" {...getRootProps()}>
      <ConversionLoadingOverlay open={isProcessing} statusText="Adding watermark..." />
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

      <main className="flex-1 flex flex-col items-center px-4">
        {!file ? (
          <div className="w-full max-w-2xl text-center py-16 md:py-24">
            <h1 className="text-3xl sm:text-4xl md:text-[42px] font-bold text-foreground leading-tight mb-4">
              Watermark PDF
            </h1>
            <p className="text-muted-foreground text-base md:text-lg mb-10 max-w-lg mx-auto">
              Stamp text over your PDF pages. Choose font, size, color, and placement.
            </p>
            <div className="border border-dashed border-gray-300 dark:border-gray-600 rounded-3xl px-8 py-12 sm:px-16 sm:py-14 hover:border-primary/40 transition-all max-w-xl mx-auto">
              <div className="flex flex-col items-center gap-4">
                <Upload className="h-6 w-6 text-muted-foreground" />
                <button
                  type="button"
                  onClick={open}
                  className="inline-flex items-center justify-center min-w-[280px] sm:min-w-[360px] px-12 py-4 rounded-lg bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 active:scale-[0.98]"
                >
                  Select PDF file
                </button>
                <p className="text-muted-foreground text-sm">or drop PDF here</p>
                <p className="text-muted-foreground/60 text-xs mt-1">Max file size: 25 MB</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-6xl py-8">
            {/* Top bar */}
            <div className="flex items-center justify-between mb-6 gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <p className="font-medium text-foreground truncate">{file.name}</p>
                <span className="text-xs text-muted-foreground shrink-0">
                  {pageCount} page{pageCount !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={open}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Add more files
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setFile(null); }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-all"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-6">
              {/* Left: Page thumbnails */}
              <div className="flex-1 min-w-0">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {thumbnails.map((thumb, idx) => (
                    <div
                      key={idx}
                      className="relative border rounded-lg bg-white dark:bg-gray-900 overflow-hidden shadow-sm aspect-[3/4]"
                    >
                      <img src={thumb} alt={`Page ${idx + 1}`} className="w-full h-full object-contain" />
                      {/* Watermark preview overlay */}
                      {text.trim() && !mosaic && (
                        <div
                          className={`absolute ${getWatermarkPreviewStyle(idx)} pointer-events-none`}
                          style={{
                            color: color.hex,
                            opacity: opacity,
                            fontSize: `${Math.max(6, fontSize * 0.15)}px`,
                            fontFamily: fontFamily === "times" ? "Times New Roman" : fontFamily === "courier" ? "Courier New" : "Arial",
                            fontWeight: bold ? "bold" : "normal",
                            fontStyle: italic ? "italic" : "normal",
                            transform: `${getWatermarkPreviewStyle(idx)?.includes("translate") ? "" : ""}rotate(${rotation}deg)`,
                            whiteSpace: "nowrap",
                            maxWidth: "90%",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {text}
                        </div>
                      )}
                      {text.trim() && mosaic && (
                        <div className="absolute inset-0 pointer-events-none overflow-hidden">
                          <div
                            className="w-[200%] h-[200%] flex flex-wrap gap-x-3 gap-y-2 items-start content-start"
                            style={{
                              color: color.hex, opacity: opacity,
                              fontSize: `${Math.max(5, fontSize * 0.1)}px`,
                              fontFamily: fontFamily === "times" ? "Times New Roman" : fontFamily === "courier" ? "Courier New" : "Arial",
                              fontWeight: bold ? "bold" : "normal",
                              fontStyle: italic ? "italic" : "normal",
                              transform: `rotate(${rotation}deg)`,
                              transformOrigin: "center center",
                              position: "absolute", top: "-25%", left: "-25%",
                            }}
                          >
                            {Array.from({ length: 80 }).map((_, i) => (
                              <span key={i} className="whitespace-nowrap">{text}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Page number badge */}
                      <div className="absolute bottom-1 right-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                        {idx + 1}
                      </div>
                    </div>
                  ))}
                </div>
                {pageCount > 20 && (
                  <p className="text-xs text-muted-foreground mt-3 text-center">
                    Showing first 20 of {pageCount} pages. Watermark will be applied to all pages.
                  </p>
                )}
              </div>

              {/* Right: Watermark options */}
              <div className="w-full lg:w-80 shrink-0">
                <div className="bg-card border rounded-xl p-5 sticky top-4">
                  <h3 className="font-bold text-lg text-foreground mb-5">Watermark options</h3>

                  {/* Text input */}
                  <div className="mb-5">
                    <label className="text-sm font-semibold text-foreground mb-1.5 block">Text:</label>
                    <input
                      type="text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Enter watermark text"
                      className="w-full border rounded-lg px-3 py-2.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>

                  {/* Text format */}
                  <div className="mb-5">
                    <label className="text-sm font-semibold text-foreground mb-1.5 block">Text format:</label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Font family */}
                      <select
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value as any)}
                        className="border rounded-lg px-2 py-2 text-xs bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        {fontFamilies.map((f) => (
                          <option key={f.value} value={f.value}>{f.label}</option>
                        ))}
                      </select>

                      {/* Font size */}
                      <select
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="border rounded-lg px-2 py-2 text-xs bg-background text-foreground w-16 focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        {fontSizes.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>

                      {/* Bold */}
                      <button
                        type="button"
                        onClick={() => setBold(!bold)}
                        className={`w-8 h-8 rounded-md flex items-center justify-center border transition-all ${
                          bold ? "bg-primary text-white border-primary" : "bg-background text-foreground hover:bg-muted"
                        }`}
                      >
                        <Bold className="h-3.5 w-3.5" />
                      </button>

                      {/* Italic */}
                      <button
                        type="button"
                        onClick={() => setItalic(!italic)}
                        className={`w-8 h-8 rounded-md flex items-center justify-center border transition-all ${
                          italic ? "bg-primary text-white border-primary" : "bg-background text-foreground hover:bg-muted"
                        }`}
                      >
                        <Italic className="h-3.5 w-3.5" />
                      </button>

                      {/* Color */}
                      <button
                        type="button"
                        onClick={() => colorInputRef.current?.click()}
                        className="w-8 h-8 rounded-md flex items-center justify-center border bg-background hover:bg-muted transition-all"
                      >
                        <span className="text-sm font-bold" style={{ color: color.hex }}>A</span>
                        <div className="absolute bottom-0.5 left-1 right-1 h-0.5 rounded" style={{ backgroundColor: color.hex }} />
                      </button>
                      <input
                        ref={colorInputRef}
                        type="color"
                        value={color.hex}
                        onChange={(e) => handleCustomColor(e.target.value)}
                        className="sr-only"
                      />
                    </div>

                    {/* Color presets */}
                    <div className="flex items-center gap-1.5 mt-2">
                      {presetColors.map((c, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setColor(c)}
                          className={`w-6 h-6 rounded-full border-2 transition-all ${
                            color.hex === c.hex ? "border-primary scale-110" : "border-transparent hover:scale-105"
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Opacity */}
                  <div className="mb-5">
                    <label className="text-sm font-semibold text-foreground mb-1.5 block">
                      Transparency: {Math.round(opacity * 100)}%
                    </label>
                    <input
                      type="range"
                      min="0.05"
                      max="1"
                      step="0.05"
                      value={opacity}
                      onChange={(e) => setOpacity(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>

                  {/* Rotation */}
                  <div className="mb-5">
                    <label className="text-sm font-semibold text-foreground mb-1.5 block">
                      Rotation: {rotation}°
                    </label>
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      step="15"
                      value={rotation}
                      onChange={(e) => setRotation(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>

                  {/* Position */}
                  <div className="mb-5">
                    <label className="text-sm font-semibold text-foreground mb-2 block">Position:</label>
                    <div className="flex items-center gap-4">
                      <div className="grid grid-cols-3 gap-1.5">
                        {positionGrid.map((p) => (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => setPosition(p.key)}
                            className={`w-7 h-7 rounded-md border-2 transition-all flex items-center justify-center ${
                              position === p.key && !mosaic
                                ? "border-primary bg-primary"
                                : "border-muted-foreground/30 bg-muted/40 hover:bg-muted"
                            }`}
                          >
                            <div className={`w-2 h-2 rounded-full ${
                              position === p.key && !mosaic ? "bg-white" : "bg-muted-foreground/40"
                            }`} />
                          </button>
                        ))}
                      </div>

                      {/* Mosaic toggle */}
                      <button
                        type="button"
                        onClick={() => setMosaic(!mosaic)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border-2 transition-all ${
                          mosaic
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-muted-foreground/30 text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        <Grid3X3 className="h-4 w-4" />
                        <span className="text-xs font-medium">Mosaic</span>
                      </button>
                    </div>
                  </div>

                  {/* Add watermark button */}
                  <button
                    onClick={handleWatermark}
                    disabled={isProcessing || !text.trim()}
                    className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                  >
                    {isProcessing ? (
                      "Adding watermark..."
                    ) : (
                      "Add watermark"
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t py-6 mt-8">
        <div className="container mx-auto px-4 text-center">
          <p className="text-xs text-muted-foreground">
            © PDF Ghar {new Date().getFullYear()} ® - Your PDF Editor
          </p>
        </div>
      </footer>
    </div>
  );
};

export default WatermarkPDF;
