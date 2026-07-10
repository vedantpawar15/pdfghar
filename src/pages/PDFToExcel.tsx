import ConversionTool from "./ConversionTool";

const PDFToExcel = () => {
  return (
    <ConversionTool
      title="PDF to EXCEL"
      description="Convert PDF to Excel spreadsheet"
      inputFormat=".pdf"
      outputFormat="XLSX"
    />
  );
};

export default PDFToExcel;
