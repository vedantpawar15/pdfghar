import ConversionTool from "./ConversionTool";

const PDFToPDFA = () => {
  return (
    <ConversionTool
      title="PDF to PDF/A"
      description="Convert PDF to PDF/A archival format"
      inputFormat=".pdf"
      outputFormat="PDF/A"
    />
  );
};

export default PDFToPDFA;
