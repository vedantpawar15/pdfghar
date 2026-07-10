import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { ToolCard } from "@/components/ToolCard";
import { Link } from "react-router-dom";
import { useState } from "react";
import {
  FileImage, FileType, Image, FileText, Lock, Shrink,
  Merge, Scissors, RotateCw, Droplets, Globe, FileCheck,
  Shield, Zap, CheckCircle2, Smartphone
} from "lucide-react";

type Category = "all" | "organize" | "convert" | "security";

const categories: { key: Category; label: string }[] = [
  { key: "all", label: "All" },
  { key: "organize", label: "Organize PDF" },
  { key: "convert", label: "Convert PDF" },
  { key: "security", label: "PDF Security" },
];

const tools: { title: string; description: string; icon: typeof FileText; to: string; color: string; category: Category[] }[] = [
  { title: "Merge PDF", description: "Combine PDFs in the order you want with the easiest PDF merger available.", icon: Merge, to: "/merge-pdf", color: "hsl(130 55% 48%)", category: ["organize"] },
  { title: "Split PDF", description: "Separate one page or a whole set for easy conversion into independent PDF files.", icon: Scissors, to: "/split-pdf", color: "hsl(262 70% 58%)", category: ["organize"] },
  { title: "Compress PDF", description: "Reduce file size while keeping maximum PDF quality optimal.", icon: Shrink, to: "/compress-pdf", color: "hsl(200 85% 50%)", category: ["organize"] },
  { title: "PDF to Word", description: "Convert your PDF files into easy to edit DOC and DOCX documents.", icon: FileText, to: "/pdf-to-word", color: "hsl(215 75% 55%)", category: ["convert"] },
  { title: "PDF to PowerPoint", description: "Turn your PDF files into easy to edit PPT and PPTX slideshows.", icon: FileType, to: "/pdf-to-ppt", color: "hsl(25 90% 55%)", category: ["convert"] },
  { title: "PDF to Excel", description: "Pull data straight from PDFs into Excel spreadsheets in a few short seconds.", icon: FileType, to: "/pdf-to-excel", color: "hsl(145 65% 42%)", category: ["convert"] },
  { title: "Word to PDF", description: "Make DOC and DOCX files easy to read by converting them to PDF.", icon: FileText, to: "/word-to-pdf", color: "hsl(215 75% 55%)", category: ["convert"] },
  { title: "PowerPoint to PDF", description: "Make PPT and PPTX slideshows easy to view by converting them to PDF.", icon: FileType, to: "/ppt-to-pdf", color: "hsl(25 90% 55%)", category: ["convert"] },
  { title: "Excel to PDF", description: "Make EXCEL spreadsheets easy to read by converting them to PDF.", icon: FileType, to: "/excel-to-pdf", color: "hsl(145 65% 42%)", category: ["convert"] },
  { title: "PDF to JPG", description: "Convert each PDF page into a JPG or extract all images contained in a PDF.", icon: FileImage, to: "/pdf-to-jpg", color: "hsl(45 95% 55%)", category: ["convert"] },
  { title: "JPG to PDF", description: "Convert JPG images to PDF in seconds. Easily adjust orientation and margins.", icon: Image, to: "/jpg-to-pdf", color: "hsl(45 95% 55%)", category: ["convert"] },
  { title: "HTML to PDF", description: "Convert webpages in HTML to PDF. Copy and paste the URL of the page you want and convert it to PDF with a click.", icon: Globe, to: "/html-to-pdf", color: "hsl(340 75% 55%)", category: ["convert"] },
  { title: "Rotate PDF", description: "Rotate your PDFs the way you need them. You can even rotate multiple PDFs at once.", icon: RotateCw, to: "/rotate-pdf", color: "hsl(170 60% 45%)", category: ["organize"] },
  { title: "Watermark", description: "Stamp an image or text over your PDF in seconds. Choose the typography, transparency and position.", icon: Droplets, to: "/watermark-pdf", color: "hsl(280 60% 55%)", category: ["security"] },
  { title: "Unlock PDF", description: "Remove PDF password security, giving you the freedom to use your PDFs as you want.", icon: Lock, to: "/unlock-pdf", color: "hsl(35 85% 50%)", category: ["security"] },
  { title: "PDF to PDF/A", description: "Transform your PDF to PDF/A, the ISO-standardized version of PDF for long-term archiving.", icon: FileCheck, to: "/pdf-to-pdfa", color: "hsl(190 70% 45%)", category: ["convert"] },
];

const Index = () => {
  const [activeCategory, setActiveCategory] = useState<Category>("all");

  const filteredTools = activeCategory === "all"
    ? tools
    : tools.filter((t) => t.category.includes(activeCategory));

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <Hero />

      {/* Category Tabs + Tools Grid */}
      <section id="tools" className="pb-16 md:pb-20">
        <div className="container mx-auto px-4">
          {/* Category pills */}
          <div className="flex flex-wrap justify-center gap-2.5 mb-8">
            {categories.map((cat) => (
              <button
                key={cat.key}
                onClick={() => setActiveCategory(cat.key)}
                className={`px-5 py-2 rounded-full text-sm font-medium border transition-smooth ${
                  activeCategory === cat.key
                    ? "bg-foreground text-background border-foreground"
                    : "bg-transparent text-muted-foreground border-border hover:border-foreground/30 hover:text-foreground"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Tools Grid - 5 columns like iLovePDF */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 max-w-[1200px] mx-auto">
            {filteredTools.map((tool) => (
              <ToolCard key={tool.to} {...tool} />
            ))}
          </div>
        </div>
      </section>

      {/* Trust Section */}
      <section className="py-16 md:py-20 bg-muted/40">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-2">
              The PDF software trusted by thousands of users
            </h2>
            <p className="text-muted-foreground max-w-lg mx-auto">
              PDF Ghar is your number one web app for editing PDF with ease.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              { icon: Zap, color: "text-primary", bg: "bg-primary/10", title: "Fast & Efficient", desc: "Lightning fast processing powered by modern web technologies." },
              { icon: Shield, color: "text-green-600", bg: "bg-green-500/10", title: "Secure & Private", desc: "Files are processed securely and never permanently stored on our servers." },
              { icon: CheckCircle2, color: "text-blue-600", bg: "bg-blue-500/10", title: "Easy to Use", desc: "Simple, intuitive interface. No technical knowledge required." },
              { icon: FileText, color: "text-purple-600", bg: "bg-purple-500/10", title: "16+ PDF Tools", desc: "From conversion to security, every PDF tool you need in one place." },
              { icon: Smartphone, color: "text-orange-600", bg: "bg-orange-500/10", title: "Works Everywhere", desc: "Use on any device; desktop, tablet, or mobile. No installation required." },
              { icon: Lock, color: "text-rose-600", bg: "bg-rose-500/10", title: "Privacy First", desc: "Files are automatically deleted after processing. Your privacy matters." },
            ].map((item) => (
              <div key={item.title} className="text-center space-y-3">
                <div className={`w-12 h-12 rounded-xl ${item.bg} flex items-center justify-center mx-auto`}>
                  <item.icon className={`h-6 w-6 ${item.color}`} />
                </div>
                <h3 className="font-bold text-sm">{item.title}</h3>
                <p className="text-muted-foreground text-xs leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#1a1a2e] text-gray-300 pt-14 pb-4">
        <div className="container mx-auto px-4">
          {/* Top section - Logo & description */}
          <div className="grid grid-cols-1 md:grid-cols-6 gap-10 mb-12">
            <div className="md:col-span-2 flex flex-col items-center">
              <Link to="/" className="flex justify-center mb-4 w-full">
                <img src="/Logo.png" alt="Pdf Ghar Logo" className="h-32 w-auto object-contain" />
              </Link>
              <p className="text-sm text-gray-400 leading-relaxed max-w-xs text-center">
                Your number one web app for editing PDFs with ease. Enjoy all the tools you need to work efficiently with your digital documents.
              </p>
            </div>

            <div className="md:col-span-4 grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-8">
              <div>
                <h4 className="font-semibold text-white text-sm mb-4">Convert to PDF</h4>
                <ul className="space-y-2.5">
                  <li><Link to="/word-to-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">Word to PDF</Link></li>
                  <li><Link to="/ppt-to-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">PowerPoint to PDF</Link></li>
                  <li><Link to="/excel-to-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">Excel to PDF</Link></li>
                  <li><Link to="/jpg-to-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">JPG to PDF</Link></li>
                  <li><Link to="/html-to-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">HTML to PDF</Link></li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-white text-sm mb-4">Convert from PDF</h4>
                <ul className="space-y-2.5">
                  <li><Link to="/pdf-to-word" className="text-sm text-gray-400 hover:text-white transition-smooth">PDF to Word</Link></li>
                  <li><Link to="/pdf-to-ppt" className="text-sm text-gray-400 hover:text-white transition-smooth">PDF to PowerPoint</Link></li>
                  <li><Link to="/pdf-to-excel" className="text-sm text-gray-400 hover:text-white transition-smooth">PDF to Excel</Link></li>
                  <li><Link to="/pdf-to-jpg" className="text-sm text-gray-400 hover:text-white transition-smooth">PDF to JPG</Link></li>
                  <li><Link to="/pdf-to-pdfa" className="text-sm text-gray-400 hover:text-white transition-smooth">PDF to PDF/A</Link></li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-white text-sm mb-4">Organize</h4>
                <ul className="space-y-2.5">
                  <li><Link to="/merge-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">Merge PDF</Link></li>
                  <li><Link to="/split-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">Split PDF</Link></li>
                  <li><Link to="/compress-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">Compress PDF</Link></li>
                  <li><Link to="/rotate-pdf" className="text-sm text-gray-400 hover:text-white transition-smooth">Rotate PDF</Link></li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-white text-sm mb-4">Company</h4>
                <ul className="space-y-2.5">
                  <li><Link to="/about" className="text-sm text-gray-400 hover:text-white transition-smooth">About Us</Link></li>
                </ul>
              </div>
            </div>
          </div>


        </div>
      </footer>
    </div>
  );
};

export default Index;
