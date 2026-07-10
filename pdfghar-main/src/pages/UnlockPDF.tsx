import ConversionTool from "./ConversionTool";

const UnlockPDF = () => {
  return (
    <ConversionTool
      title="Unlock PDF"
      description="Remove password protection from PDF files"
      inputFormat="pdf"
      outputFormat="PDF"
      pdfOperation="unlock"
      actionLabel="Unlock PDF"
    />
  );
};

export default UnlockPDF;

