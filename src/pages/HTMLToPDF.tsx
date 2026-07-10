import ConversionTool from "./ConversionTool";

const HTMLToPDF = () => {
  return (
    <ConversionTool
      title="HTML to PDF"
      description="Convert HTML files to PDF"
      inputFormat=".html,.htm"
      outputFormat="PDF"
    />
  );
};

export default HTMLToPDF;
