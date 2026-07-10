import ConversionTool from "./ConversionTool";

const PDFToWord = () => {
  return (
    <ConversionTool
      title="PDF to WORD"
      description="Convert PDF to Word document"
      inputFormat="pdf"
      outputFormat="DOCX"
    />
  );
};

export default PDFToWord;
