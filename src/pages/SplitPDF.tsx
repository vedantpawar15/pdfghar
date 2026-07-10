import { useState, useCallback, useEffect } from "react";
import { Header } from "@/components/Header";
import { ConversionLoadingOverlay } from "@/components/ConversionLoadingOverlay";
import { Upload, Scissors, Plus, Trash2, X, File as FileIcon, Loader2 } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { useToast } from "@/hooks/use-toast";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

type SplitMode = "range" | "pages";
type RangeMode = "custom" | "fixed";

interface PageRange {
  from: number;
  to: number;
}

const SplitPDF = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState<SplitMode>("range");
  const [rangeMode, setRangeMode] = useState<RangeMode>("custom");
  const [ranges, setRanges] = useState<PageRange[]>([{ from: 1, to: 1 }]);
  const [fixedSize, setFixedSize] = useState(1);
  const [mergeRanges, setMergeRanges] = useState(false);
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
    if (!file) {
      setThumbnails([]);
      setPageCount(0);
      setRanges([{ from: 1, to: 1 }]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const total = pdf.numPages;
        if (cancelled) return;
        setPageCount(total);
        setRanges([{ from: 1, to: total }]);

        const thumbs: string[] = [];
        for (let i = 1; i <= total; i++) {
          if (cancelled) return;
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 0.3 });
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

  const getFinalRanges = (): PageRange[] => {
    if (splitMode === "pages") {
      return Array.from({ length: pageCount }, (_, i) => ({ from: i + 1, to: i + 1 }));
    }
    if (rangeMode === "fixed") {
      const r: PageRange[] = [];
      for (let i = 1; i <= pageCount; i += fixedSize) {
        r.push({ from: i, to: Math.min(i + fixedSize - 1, pageCount) });
      }
      return r;
    }
    return ranges;
  };

  const addRange = () => {
    setRanges(prev => [...prev, { from: 1, to: pageCount || 1 }]);
  };

  const removeRange = (index: number) => {
    setRanges(prev => prev.filter((_, i) => i !== index));
  };

  const updateRange = (index: number, field: "from" | "to", value: number) => {
    setRanges(prev => prev.map((r, i) =>
      i === index ? { ...r, [field]: Math.max(1, Math.min(value, pageCount || 1)) } : r
    ));
  };

  const getHighlightedPages = (): Set<number> => {
    const pages = new Set<number>();
    const finalRanges = getFinalRanges();
    finalRanges.forEach(r => {
      for (let i = r.from; i <= r.to; i++) pages.add(i);
    });
    return pages;
  };

  const handleSplit = async () => {
    if (!file) return;
    const finalRanges = getFinalRanges();
    if (!finalRanges.length) {
      toast({ title: "No ranges", description: "Please add at least one page range.", variant: "destructive" });
      return;
    }

    setIsProcessing(true);
    try {
      const apiUrl = import.meta.env.VITE_LIBREOFFICE_API_URL;
      const apiKey = import.meta.env.VITE_LIBREOFFICE_API_KEY;
      if (!apiUrl || !apiKey) throw new Error("LibreOffice API not configured");

      const formData = new FormData();
      formData.append("file", file);
      formData.append("ranges", JSON.stringify(finalRanges));
      formData.append("mergeRanges", mergeRanges.toString());

      const response = await fetch(`${apiUrl}/split-pdf`, {
        method: "POST",
        headers: { "x-api-key": apiKey },
        body: formData,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: "Split failed" }));
        throw new Error(err.error || "Split failed");
      }

      const blob = await response.blob();
      const downloadName = response.headers.get("X-Original-Name") || "split.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({ title: "Split complete!", description: `PDF split into ${finalRanges.length} part(s).` });
    } catch (error: any) {
      toast({ title: "Split failed", description: error?.message || "Please try again.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const highlightedPages = getHighlightedPages();

  return (
    <div className="min-h-screen flex flex-col bg-background" {...getRootProps()}>
      <ConversionLoadingOverlay open={isProcessing} statusText="Splitting PDF..." />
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
              Split PDF
            </h1>
            <p className="text-muted-foreground text-base md:text-lg mb-10 max-w-lg mx-auto">
              Split a PDF document into multiple files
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
          <div className="w-full max-w-5xl py-8 md:py-12">
            {/* Range label */}
            {splitMode === "range" && rangeMode === "custom" && (
              <div className="text-center mb-4">
                <p className="text-sm text-muted-foreground font-medium">
                  Range {ranges.length > 1 ? `1-${ranges.length}` : "1"}
                </p>
              </div>
            )}

            <div className="flex flex-col lg:flex-row gap-8">
              {/* Left: Page thumbnails */}
              <div className="flex-1 min-w-0">
                <div className="border border-dashed border-gray-300 dark:border-gray-600 rounded-2xl p-6">
                  {thumbnails.length > 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                      {thumbnails.map((thumb, i) => {
                        const pageNum = i + 1;
                        const isHighlighted = highlightedPages.has(pageNum);
                        return (
                          <div key={i} className="flex flex-col items-center gap-1.5">
                            <div
                              className={`rounded-lg border-2 overflow-hidden shadow-sm transition-all ${
                                isHighlighted
                                  ? "border-primary ring-2 ring-primary/20"
                                  : "border-gray-200 dark:border-gray-700 opacity-50"
                              }`}
                            >
                              <img
                                src={thumb}
                                alt={`Page ${pageNum}`}
                                className="w-full h-auto"
                              />
                            </div>
                            <span className={`text-xs font-medium ${
                              isHighlighted ? "text-foreground" : "text-muted-foreground"
                            }`}>
                              {pageNum}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center py-16">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      <span className="ml-3 text-muted-foreground">Loading pages...</span>
                    </div>
                  )}
                </div>

                {/* File info */}
                <div className="flex items-center gap-3 mt-4 px-1">
                  <FileIcon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground truncate">{file.name}</span>
                  <span className="text-xs text-muted-foreground">({pageCount} pages)</span>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setFile(null); }}
                    className="ml-auto text-muted-foreground hover:text-red-500 transition-all"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Right: Split options */}
              <div className="w-full lg:w-80 shrink-0">
                <h3 className="font-bold text-xl text-foreground mb-5">Split</h3>

                {/* Split mode tabs */}
                <div className="flex rounded-xl border overflow-hidden mb-5">
                  {(["range", "pages"] as SplitMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSplitMode(mode)}
                      className={`flex-1 py-3 text-sm font-semibold capitalize transition-all ${
                        splitMode === mode
                          ? "bg-primary text-white"
                          : "bg-muted/30 text-muted-foreground hover:bg-muted/60"
                      }`}
                    >
                      {mode === "range" ? "Range" : "Pages"}
                    </button>
                  ))}
                </div>

                {splitMode === "range" && (
                  <>
                    {/* Range mode toggle */}
                    <p className="text-sm font-medium text-muted-foreground mb-2">Range mode:</p>
                    <div className="flex rounded-xl border overflow-hidden mb-5">
                      {(["custom", "fixed"] as RangeMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setRangeMode(mode)}
                          className={`flex-1 py-2.5 text-sm font-semibold capitalize transition-all ${
                            rangeMode === mode
                              ? "bg-primary text-white"
                              : "bg-muted/30 text-muted-foreground hover:bg-muted/60"
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>

                    {rangeMode === "custom" ? (
                      <>
                        {/* Custom ranges */}
                        <div className="space-y-3 mb-4">
                          {ranges.map((range, index) => (
                            <div key={index}>
                              <div className="flex items-center gap-2 mb-1.5">
                                <Scissors className="h-3.5 w-3.5 text-primary" />
                                <span className="text-xs font-semibold text-foreground">Range {index + 1}</span>
                                {ranges.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeRange(index)}
                                    className="ml-auto text-muted-foreground hover:text-red-500 transition-all"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground w-16">from page</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={pageCount}
                                  value={range.from}
                                  onChange={(e) => updateRange(index, "from", parseInt(e.target.value) || 1)}
                                  className="w-16 px-2 py-1.5 text-sm text-center border rounded-lg bg-background text-foreground"
                                />
                                <span className="text-xs text-muted-foreground">to</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={pageCount}
                                  value={range.to}
                                  onChange={(e) => updateRange(index, "to", parseInt(e.target.value) || 1)}
                                  className="w-16 px-2 py-1.5 text-sm text-center border rounded-lg bg-background text-foreground"
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Add range */}
                        <button
                          type="button"
                          onClick={addRange}
                          className="flex items-center gap-2 text-primary text-sm font-medium hover:underline mb-4"
                        >
                          <Plus className="h-4 w-4" />
                          Add Range
                        </button>

                        {/* Merge checkbox */}
                        {ranges.length > 1 && (
                          <label className="flex items-center gap-2 mb-5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mergeRanges}
                              onChange={(e) => setMergeRanges(e.target.checked)}
                              className="w-4 h-4 rounded border-gray-300 text-primary accent-primary"
                            />
                            <span className="text-sm text-muted-foreground">Merge all ranges in one PDF file</span>
                          </label>
                        )}
                      </>
                    ) : (
                      /* Fixed range size */
                      <div className="mb-5">
                        <p className="text-sm text-muted-foreground mb-2">Split every</p>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={pageCount}
                            value={fixedSize}
                            onChange={(e) => setFixedSize(Math.max(1, parseInt(e.target.value) || 1))}
                            className="w-20 px-3 py-2 text-sm text-center border rounded-lg bg-background text-foreground"
                          />
                          <span className="text-sm text-muted-foreground">page(s)</span>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {splitMode === "pages" && (
                  <p className="text-sm text-muted-foreground mb-5">
                    Each page will be extracted as a separate PDF file. Total: <strong>{pageCount} file(s)</strong>
                  </p>
                )}

                {/* Split button */}
                <button
                  onClick={handleSplit}
                  disabled={isProcessing}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-all shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {isProcessing ? (
                    "Splitting..."
                  ) : (
                    <>
                      <Scissors className="h-5 w-5" />
                      Split PDF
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

export default SplitPDF;
