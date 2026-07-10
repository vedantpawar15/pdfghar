import { Header } from "@/components/Header";
import { Link } from "react-router-dom";
import {
  Shield, Users, Globe, Lock, Zap,
  CheckCircle2, ArrowRight, Sparkles, Target, Eye
} from "lucide-react";

const stats = [
  { value: "16+", label: "PDF Tools" },
  { value: "100%", label: "Free to Use" },
  { value: "Fast", label: "Processing" },
  { value: "0", label: "Files Stored" },
];

const values = [
  { icon: Shield, color: "#4caf50", title: "Privacy by Design", desc: "Your files are never stored on our servers. Everything is processed and automatically deleted your documents stay yours." },
  { icon: Zap, color: "#2196f3", title: "Blazing Fast", desc: "Powered by modern web technologies and optimized algorithms to process your files in seconds, not minutes." },
  { icon: Users, color: "#7c4dff", title: "Built for Everyone", desc: "Whether you're a student, professional, or business owner our tools are designed to be intuitive and accessible." },
  { icon: Globe, color: "#00bcd4", title: "Works Anywhere", desc: "No downloads, no installations. Use PDF Ghar on any device with a browser desktop, tablet, or mobile." },
  { icon: Lock, color: "#ff7043", title: "Secure Processing", desc: "Files are processed locally in your browser or securely on our servers and never permanently stored." },
  { icon: Eye, color: "#ec407a", title: "No Hidden Costs", desc: "Every tool is completely free. No premium tiers, no watermarks, no trial periods. Just powerful PDF tools." },
];

const tools = [
  "Convert PDF to Word, Excel, PowerPoint",
  "Convert images and documents to PDF",
  "Merge multiple PDFs into one",
  "Split PDFs into separate files",
  "Compress PDF files to reduce size",
  "Rotate PDF pages to any orientation",
  "Add watermarks to protect your PDFs",
  "Remove password protection from PDFs",
];

const About = () => {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />

      {/* Hero */}
      <section className="relative overflow-hidden bg-[#f5f5f5] dark:bg-[#1a1a2e] py-20 md:py-28">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-purple-500/5" />
        <div className="absolute top-10 left-1/4 w-72 h-72 bg-primary/5 rounded-full blur-3xl" />
        <div className="absolute bottom-10 right-1/4 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl" />
        <div className="container mx-auto px-4 relative z-10 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
            <Sparkles className="h-4 w-4" />
            About PDF Ghar
          </div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-foreground dark:text-white leading-tight mb-5 max-w-3xl mx-auto">
            Making PDF tools
            <span className="text-primary"> simple, free</span> for all
          </h1>
          <p className="text-muted-foreground text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
            We believe working with PDFs shouldn't be complicated or expensive. That's why we built PDF Ghar powerful tools, zero friction.
          </p>
        </div>
      </section>

      {/* Stats */}
      <section className="relative -mt-10 z-10 pb-8">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4">
            {stats.map((stat) => (
              <div key={stat.label} className="bg-card border rounded-xl p-5 text-center shadow-lg">
                <div className="text-2xl md:text-3xl font-bold text-primary mb-1">{stat.value}</div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 text-primary text-sm font-semibold mb-3">
                <Target className="h-4 w-4" />
                Our Mission
              </div>
              <h2 className="text-3xl md:text-4xl font-bold mb-5 leading-tight">
                Empowering everyone to work with PDFs effortlessly
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-4">
                PDF Ghar was born from a simple idea: PDF tools should be free, fast, and easy to use. No complicated software to install, no expensive subscriptions just open your browser and get to work.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                We're committed to building tools that respect your privacy, protect your data, and save you time. Every feature is designed with real people in mind.
              </p>
            </div>
            <div className="bg-gradient-to-br from-primary/5 to-blue-500/5 rounded-2xl p-8 border">
              <h3 className="font-bold text-lg mb-5">What we offer</h3>
              <div className="space-y-3">
                {tools.map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                    <span className="text-sm text-foreground">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-3">Why people love us</h2>
            <p className="text-muted-foreground max-w-lg mx-auto">
              Built with care, designed for simplicity, and trusted by users worldwide.
            </p>
          </div>

          <div className="max-w-5xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {values.map((item) => (
              <div key={item.title} className="bg-card rounded-xl p-6 border hover:-translate-y-1 transition-all duration-200 hover:shadow-md">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
                  style={{ backgroundColor: item.color + '15', color: item.color }}
                >
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-base mb-2">{item.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 md:py-24">
        <div className="container mx-auto px-4 text-center">
          <div className="max-w-2xl mx-auto">
            <img
              src="/Logo.png"
              alt="Pdf Ghar Logo"
              className="h-44 w-auto object-contain mx-auto mb-6"
            />
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Ready to simplify your PDF workflow?</h2>
            <p className="text-muted-foreground text-lg mb-8">
              Join the community of users who trust PDF Ghar for their everyday document needs. No signup required.
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-10 py-4 rounded-xl bg-primary text-white font-semibold text-base hover:bg-[hsl(217,91%,44%)] transition-smooth shadow-lg shadow-primary/25"
            >
              Start Using PDF Ghar
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
};

export default About;
