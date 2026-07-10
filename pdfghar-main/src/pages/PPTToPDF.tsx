import ConversionTool from "./ConversionTool";

const PPTToPDF = () => {
  return (
    <ConversionTool
      title="POWERPOINT to PDF"
      description="Convert PowerPoint presentations to PDF"
      inputFormat=".ppt,.pptx"
      outputFormat="PDF"
    />
  );
};

export default PPTToPDF;
