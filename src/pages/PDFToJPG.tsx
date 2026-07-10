import ConversionTool from "./ConversionTool";

const PDFToJPG = () => {
  return (
    <ConversionTool
      title="PDF to JPG"
      description="Convert PDF pages to JPG images"
      inputFormat=".pdf"
      outputFormat="JPG"
    />
  );
};

export default PDFToJPG;
