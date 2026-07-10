import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";
import { cleanupService } from "./lib/cleanupService";
import { fileExpirationService } from "./lib/fileExpirationService";

const Index = lazy(() => import("./pages/Index"));
const PDFToJPG = lazy(() => import("./pages/PDFToJPG"));
const JPGToPDF = lazy(() => import("./pages/JPGToPDF"));
const WordToPDF = lazy(() => import("./pages/WordToPDF"));
const PDFToWord = lazy(() => import("./pages/PDFToWord"));
const PPTToPDF = lazy(() => import("./pages/PPTToPDF"));
const PDFToPPT = lazy(() => import("./pages/PDFToPPT"));
const ExcelToPDF = lazy(() => import("./pages/ExcelToPDF"));
const PDFToExcel = lazy(() => import("./pages/PDFToExcel"));
const HTMLToPDF = lazy(() => import("./pages/HTMLToPDF"));
const PDFToPDFA = lazy(() => import("./pages/PDFToPDFA"));
const WatermarkPDF = lazy(() => import("./pages/WatermarkPDF"));
const UnlockPDF = lazy(() => import("./pages/UnlockPDF"));
const SplitPDF = lazy(() => import("./pages/SplitPDF"));
const RotatePDF = lazy(() => import("./pages/RotatePDF"));
const MergePDF = lazy(() => import("./pages/MergePDF"));
const CompressPDF = lazy(() => import("./pages/CompressPDF"));
const About = lazy(() => import("./pages/About"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    });
  }, [pathname]);
  return null;
}

const App = () => {
  useEffect(() => {
    cleanupService.startAutoCleanup(30);
    fileExpirationService.startExpirationCleanup(60);

    return () => {
      cleanupService.stopAutoCleanup();
      fileExpirationService.stopExpirationCleanup();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/pdf-to-jpg" element={<PDFToJPG />} />
              <Route path="/jpg-to-pdf" element={<JPGToPDF />} />
              <Route path="/word-to-pdf" element={<WordToPDF />} />
              <Route path="/pdf-to-word" element={<PDFToWord />} />
              <Route path="/ppt-to-pdf" element={<PPTToPDF />} />
              <Route path="/pdf-to-ppt" element={<PDFToPPT />} />
              <Route path="/excel-to-pdf" element={<ExcelToPDF />} />
              <Route path="/pdf-to-excel" element={<PDFToExcel />} />
              <Route path="/html-to-pdf" element={<HTMLToPDF />} />
              <Route path="/pdf-to-pdfa" element={<PDFToPDFA />} />
              <Route path="/watermark-pdf" element={<WatermarkPDF />} />
              <Route path="/unlock-pdf" element={<UnlockPDF />} />
              <Route path="/split-pdf" element={<SplitPDF />} />
              <Route path="/rotate-pdf" element={<RotatePDF />} />
              <Route path="/merge-pdf" element={<MergePDF />} />
              <Route path="/compress-pdf" element={<CompressPDF />} />
              <Route path="/about" element={<About />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;