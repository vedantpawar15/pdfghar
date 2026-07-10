import ConversionTool from "./ConversionTool";

const JPGToPDF = () => {
  return (
    <ConversionTool
      title="JPG to PDF"
      description="Convert JPG images to PDF document"
      inputFormat=".jpg,.jpeg"
      outputFormat="PDF"
    />
  );
};

export default JPGToPDF;
