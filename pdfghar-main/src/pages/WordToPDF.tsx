import ConversionTool from "./ConversionTool";

const WordToPDF = () => {
  return (
    <ConversionTool
      title="WORD to PDF"
      description="Convert Word documents to PDF"
      inputFormat=".doc,.docx"
      outputFormat="PDF"
    />
  );
};

export default WordToPDF;
