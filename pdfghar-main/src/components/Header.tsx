import {
  Menu, X, ChevronDown, AlertTriangle,
  FileText, FileImage, Image, FileType, Lock, Shrink,
  RotateCw, Droplets, Merge, Scissors, Globe, FileCheck
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface ToolItem {
  title: string;
  to: string;
  icon: LucideIcon;
  color: string;
}

const organizeTools: ToolItem[] = [
  { title: "Merge PDF", to: "/merge-pdf", icon: Merge, color: "#4caf50" },
  { title: "Split PDF", to: "/split-pdf", icon: Scissors, color: "#7c4dff" },
  { title: "Rotate PDF", to: "/rotate-pdf", icon: RotateCw, color: "#26a69a" },
  { title: "Compress PDF", to: "/compress-pdf", icon: Shrink, color: "#29b6f6" },
];

const convertFromTools: ToolItem[] = [
  { title: "PDF to Word", to: "/pdf-to-word", icon: FileText, color: "#2196f3" },
  { title: "PDF to Excel", to: "/pdf-to-excel", icon: FileType, color: "#4caf50" },
  { title: "PDF to PPT", to: "/pdf-to-ppt", icon: FileType, color: "#ff7043" },
  { title: "PDF to JPG", to: "/pdf-to-jpg", icon: FileImage, color: "#ffa726" },
  { title: "PDF to PDF/A", to: "/pdf-to-pdfa", icon: FileCheck, color: "#26c6da" },
];

const convertToTools: ToolItem[] = [
  { title: "Word to PDF", to: "/word-to-pdf", icon: FileText, color: "#2196f3" },
  { title: "Excel to PDF", to: "/excel-to-pdf", icon: FileType, color: "#4caf50" },
  { title: "PPT to PDF", to: "/ppt-to-pdf", icon: FileType, color: "#ff7043" },
  { title: "JPG to PDF", to: "/jpg-to-pdf", icon: Image, color: "#ffa726" },
  { title: "HTML to PDF", to: "/html-to-pdf", icon: Globe, color: "#ec407a" },
];

const moreTools: ToolItem[] = [
  { title: "Unlock PDF", to: "/unlock-pdf", icon: Lock, color: "#ffa726" },
  { title: "Watermark PDF", to: "/watermark-pdf", icon: Droplets, color: "#ab47bc" },
];

const navLinks = [
  { label: "MERGE PDF", to: "/merge-pdf" },
  { label: "SPLIT PDF", to: "/split-pdf" },
  { label: "COMPRESS PDF", to: "/compress-pdf" },
];

const ToolLink = ({ tool, isActive, onNavigate }: { tool: ToolItem; isActive: boolean; onNavigate?: () => void }) => {
  const Icon = tool.icon;
  return (
    <Link
      to={tool.to}
      onClick={onNavigate}
      className={`flex items-center gap-2.5 px-2 py-1.5 rounded-md transition-smooth hover:bg-muted/60 ${isActive ? "bg-primary/5" : ""}`}
    >
      <div
        className="w-6 h-6 rounded flex items-center justify-center shrink-0"
        style={{ backgroundColor: tool.color, color: "white" }}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>
      <span className="text-sm text-foreground">{tool.title}</span>
    </Link>
  );
};

export const Header = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [isAllToolsOpen, setIsAllToolsOpen] = useState(false);
  const [isReportIssueOpen, setIsReportIssueOpen] = useState(false);
  const [issueMessage, setIssueMessage] = useState('');
  const [issueEmail, setIssueEmail] = useState('');
  const [issueImage, setIssueImage] = useState<File | null>(null);
  const [isSubmittingIssue, setIsSubmittingIssue] = useState(false);
  const [showIssueThanks, setShowIssueThanks] = useState(false);
  const convertRef = useRef<HTMLDivElement>(null);
  const convertMenuRef = useRef<HTMLDivElement>(null);
  const allToolsRef = useRef<HTMLDivElement>(null);
  const allToolsMenuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('theme', 'light');
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const insideConvert = convertRef.current?.contains(target) || convertMenuRef.current?.contains(target);
      const insideAllTools = allToolsRef.current?.contains(target) || allToolsMenuRef.current?.contains(target);
      if (!insideConvert) setIsConvertOpen(false);
      if (!insideAllTools) setIsAllToolsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsConvertOpen(false);
    setIsAllToolsOpen(false);
  }, [location.pathname]);

  const closeAllMenus = () => {
    setIsConvertOpen(false);
    setIsAllToolsOpen(false);
    setIsMobileMenuOpen(false);
  };

  const isActivePath = (path: string) => location.pathname === path;

  const openReportIssueModal = () => {
    setIssueMessage('');
    setIssueEmail('');
    setIssueImage(null);
    setIsReportIssueOpen(true);
  };

  const submitIssue = async () => {
    const message = issueMessage.trim();
    if (!message || isSubmittingIssue) return;

    try {
      setIsSubmittingIssue(true);
      let imagePath: string | null = null;

      if (issueImage) {
        const maxImageBytes = 5 * 1024 * 1024;
        if (issueImage.size > maxImageBytes) {
          alert('Image is too large. Maximum size is 5MB.');
          setIsSubmittingIssue(false);
          return;
        }

        const extension = issueImage.name.split('.').pop() || 'png';
        const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
        const uploadPath = `reports/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('issue-images')
          .upload(uploadPath, issueImage);

        if (uploadError) {
          throw new Error(uploadError.message);
        }
        imagePath = uploadPath;
      }

      const { error: insertError } = await supabase
        .from('reported_issues')
        .insert({
          message,
          email: issueEmail.trim() || null,
          page_path: window.location.pathname,
          image_path: imagePath,
          status: 'open',
        });

      if (insertError) {
        throw new Error(insertError.message);
      }

      window.dispatchEvent(new Event('reported-issues-updated'));
      setIsReportIssueOpen(false);
      setShowIssueThanks(true);
      window.setTimeout(() => setShowIssueThanks(false), 2500);
    } catch (error: any) {
      console.error('Failed to submit issue:', error?.message || error);
    } finally {
      setIsSubmittingIssue(false);
    }
  };

  return (
    <header className="border-b bg-background sticky top-0 z-50">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-[60px]">
          {/* Logo */}
          <Link to="/" onClick={() => { closeAllMenus(); window.scrollTo(0, 0); }} className="flex items-center gap-2 shrink-0">
            <img
              src="/brand-logo.png"
              alt="Pdf Ghar Logo"
              className="h-10 w-auto object-contain"
            />
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`px-3 py-2 text-sm font-bold tracking-wide transition-smooth ${
                  isActivePath(link.to) ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {link.label}
              </Link>
            ))}

            {/* CONVERT PDF dropdown */}
            <div ref={convertRef} className="relative">
              <button
                onClick={() => { setIsConvertOpen(!isConvertOpen); setIsAllToolsOpen(false); }}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-bold tracking-wide transition-smooth ${
                  [...convertToTools, ...convertFromTools].some(t => isActivePath(t.to)) ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                CONVERT PDF
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isConvertOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* ALL PDF TOOLS mega menu */}
            <div ref={allToolsRef} className="relative">
              <button
                onClick={() => { setIsAllToolsOpen(!isAllToolsOpen); setIsConvertOpen(false); }}
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-bold tracking-wide text-muted-foreground hover:text-foreground transition-smooth"
              >
                ALL PDF TOOLS
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isAllToolsOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </nav>

          {/* Right side */}
          <div className="flex items-center gap-2">
            <button
              onClick={openReportIssueModal}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-smooth"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Report Issue
            </button>

            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg hover:bg-muted/60 transition-smooth"
              aria-label="Toggle menu"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* CONVERT PDF — small floating box */}
      {isConvertOpen && (
        <div ref={convertMenuRef} className="hidden lg:block absolute z-50 animate-float-in" style={{ top: 60, left: '50%', transform: 'translateX(-50%)' }}>
          <div className="bg-background border rounded-lg shadow-xl p-5 mt-1">
            <div className="flex gap-10">
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">Convert to PDF</p>
                <div className="space-y-0.5">
                  {convertToTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">Convert from PDF</p>
                <div className="space-y-0.5">
                  {convertFromTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ALL PDF TOOLS — Full-width mega menu */}
      {isAllToolsOpen && (
        <div ref={allToolsMenuRef} className="hidden lg:block absolute left-0 right-0 top-[60px] bg-background border-t shadow-2xl z-50 animate-float-in">
          <div className="container mx-auto px-6 py-6">
            <div className="grid grid-cols-4 gap-8">
              {/* Organize */}
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">Organize</p>
                <div className="space-y-0.5">
                  {organizeTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>

              {/* Convert from PDF */}
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">Convert from PDF</p>
                <div className="space-y-0.5">
                  {convertFromTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>

              {/* Convert to PDF */}
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">Convert to PDF</p>
                <div className="space-y-0.5">
                  {convertToTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>

              {/* More */}
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">Security</p>
                <div className="space-y-0.5">
                  {moreTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-background border-t shadow-lg animate-float-in">
          <div className="container mx-auto px-4 py-4 space-y-4">
            {/* Quick nav */}
            <div className="flex flex-wrap gap-2">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`px-3 py-1.5 rounded text-xs font-bold tracking-wide transition-smooth ${
                    isActivePath(link.to) ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="border-t" />

            {/* All tools by category */}
            <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Organize</p>
                <div className="space-y-0.5">
                  {organizeTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Convert from PDF</p>
                <div className="space-y-0.5">
                  {convertFromTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Convert to PDF</p>
                <div className="space-y-0.5">
                  {convertToTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Security</p>
                <div className="space-y-0.5">
                  {moreTools.map((tool) => (
                    <ToolLink key={tool.to} tool={tool} isActive={isActivePath(tool.to)} onNavigate={closeAllMenus} />
                  ))}
                </div>
                <div className="mt-4 pt-3 border-t space-y-2">
                  <button
                    onClick={() => { closeAllMenus(); openReportIssueModal(); }}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-primary text-white text-sm font-medium hover:opacity-90 transition-smooth"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Report Issue
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {isReportIssueOpen && (
        <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-background rounded-xl border shadow-xl p-5">
            <h3 className="text-lg font-semibold mb-1">Report an Issue</h3>
            <p className="text-sm text-muted-foreground mb-4">Tell us what went wrong.</p>

            <textarea
              value={issueMessage}
              onChange={(e) => setIssueMessage(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full min-h-[110px] p-3 border rounded-md bg-background text-foreground"
            />
            <input
              value={issueEmail}
              onChange={(e) => setIssueEmail(e.target.value)}
              placeholder="Your email (optional)"
              className="w-full mt-3 p-2.5 border rounded-md bg-background text-foreground"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setIssueImage(e.target.files?.[0] || null)}
              className="w-full mt-3 text-sm"
            />
            {issueImage && (
              <p className="text-xs text-muted-foreground mt-1">
                Attached: {issueImage.name}
              </p>
            )}

            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setIsReportIssueOpen(false)}
                disabled={isSubmittingIssue}
                className="px-3 py-2 text-sm border rounded-md hover:bg-muted/60"
              >
                Cancel
              </button>
              <button
                onClick={submitIssue}
                disabled={!issueMessage.trim() || isSubmittingIssue}
                className="px-3 py-2 text-sm rounded-md bg-primary text-white disabled:opacity-50"
              >
                {isSubmittingIssue ? 'Submitting...' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showIssueThanks && (
        <div className="fixed bottom-5 right-5 z-[70] bg-green-600 text-white px-4 py-2.5 rounded-lg shadow-lg">
          Thank you! Your issue has been submitted.
        </div>
      )}
    </header>
  );
};
