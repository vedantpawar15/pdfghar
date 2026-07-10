from flask import Flask, request, send_file, jsonify
from flask_cors import CORS
import os
import tempfile
import uuid
from pathlib import Path
import logging

# PDF conversion libraries
try:
    from pdf2docx import Converter
    PDF2DOCX_AVAILABLE = True
except ImportError:
    PDF2DOCX_AVAILABLE = False

try:
    import pdfplumber
    import openpyxl
    from openpyxl import Workbook
    PDFPLUMBER_AVAILABLE = True
except ImportError:
    PDFPLUMBER_AVAILABLE = False

try:
    from pdf2image import convert_from_path
    from pptx import Presentation
    from pptx.util import Inches
    PDF2PPTX_AVAILABLE = True
except ImportError:
    PDF2PPTX_AVAILABLE = False

app = Flask(__name__)
CORS(app)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

UPLOAD_DIR = '/tmp/python-uploads'
OUTPUT_DIR = '/tmp/python-outputs'
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB

# Create directories
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)

@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'ok',
        'services': {
            'pdf2docx': PDF2DOCX_AVAILABLE,
            'pdfplumber': PDFPLUMBER_AVAILABLE,
            'pdf2pptx': PDF2PPTX_AVAILABLE
        }
    })

@app.route('/convert/pdf-to-docx', methods=['POST'])
def pdf_to_docx():
    """Convert PDF to DOCX using pdf2docx"""
    if not PDF2DOCX_AVAILABLE:
        return jsonify({'error': 'pdf2docx library not available'}), 500
    
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    job_id = str(uuid.uuid4())
    input_path = os.path.join(UPLOAD_DIR, f'{job_id}_input.pdf')
    output_path = os.path.join(OUTPUT_DIR, f'{job_id}_output.docx')
    
    try:
        # Save uploaded file
        file.save(input_path)
        logger.info(f'[{job_id}] Saved PDF: {input_path}, size: {os.path.getsize(input_path)} bytes')
        
        # Convert PDF to DOCX
        logger.info(f'[{job_id}] Starting PDF to DOCX conversion...')
        cv = Converter(input_path)
        cv.convert(output_path)
        cv.close()
        
        if not os.path.exists(output_path):
            return jsonify({'error': 'Conversion produced no output file'}), 500
        
        logger.info(f'[{job_id}] Conversion successful: {output_path}, size: {os.path.getsize(output_path)} bytes')
        
        # Get original filename
        original_name = Path(file.filename).stem
        download_name = f'{original_name}.docx'
        
        return send_file(
            output_path,
            mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            as_attachment=True,
            download_name=download_name
        )
        
    except Exception as e:
        logger.error(f'[{job_id}] Conversion error: {str(e)}', exc_info=True)
        return jsonify({'error': f'Conversion failed: {str(e)}'}), 500
    finally:
        # Cleanup
        for path in [input_path, output_path]:
            try:
                if os.path.exists(path):
                    os.remove(path)
            except:
                pass

@app.route('/convert/pdf-to-xlsx', methods=['POST'])
def pdf_to_xlsx():
    """Convert PDF to XLSX by extracting tables using pdfplumber"""
    if not PDFPLUMBER_AVAILABLE:
        return jsonify({'error': 'pdfplumber library not available'}), 500
    
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    job_id = str(uuid.uuid4())
    input_path = os.path.join(UPLOAD_DIR, f'{job_id}_input.pdf')
    output_path = os.path.join(OUTPUT_DIR, f'{job_id}_output.xlsx')
    
    try:
        # Save uploaded file
        file.save(input_path)
        logger.info(f'[{job_id}] Saved PDF: {input_path}, size: {os.path.getsize(input_path)} bytes')
        
        # Extract tables from PDF
        logger.info(f'[{job_id}] Starting PDF to XLSX conversion (extracting tables)...')
        wb = Workbook()
        wb.remove(wb.active)  # Remove default sheet
        
        with pdfplumber.open(input_path) as pdf:
            for page_num, page in enumerate(pdf.pages, 1):
                tables = page.extract_tables()
                if tables:
                    for table_num, table in enumerate(tables, 1):
                        ws = wb.create_sheet(title=f'Page{page_num}_Table{table_num}')
                        for row in table:
                            if row:  # Skip empty rows
                                ws.append(row)
                else:
                    # If no tables, extract text as a single column
                    text = page.extract_text()
                    if text:
                        ws = wb.create_sheet(title=f'Page{page_num}_Text')
                        for line in text.split('\n'):
                            if line.strip():
                                ws.append([line.strip()])
        
        if len(wb.worksheets) == 0:
            return jsonify({'error': 'No tables or text found in PDF'}), 400
        
        wb.save(output_path)
        
        if not os.path.exists(output_path):
            return jsonify({'error': 'Conversion produced no output file'}), 500
        
        logger.info(f'[{job_id}] Conversion successful: {output_path}, size: {os.path.getsize(output_path)} bytes')
        
        # Get original filename
        original_name = Path(file.filename).stem
        download_name = f'{original_name}.xlsx'
        
        return send_file(
            output_path,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name=download_name
        )
        
    except Exception as e:
        logger.error(f'[{job_id}] Conversion error: {str(e)}', exc_info=True)
        return jsonify({'error': f'Conversion failed: {str(e)}'}), 500
    finally:
        # Cleanup
        for path in [input_path, output_path]:
            try:
                if os.path.exists(path):
                    os.remove(path)
            except:
                pass

@app.route('/convert/pdf-to-pptx', methods=['POST'])
def pdf_to_pptx():
    """Convert PDF to PPTX - one slide per page using pdf2image + python-pptx"""
    if not PDF2PPTX_AVAILABLE:
        return jsonify({'error': 'Required libraries (pdf2image, python-pptx) not available'}), 500
    
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    job_id = str(uuid.uuid4())
    input_path = os.path.join(UPLOAD_DIR, f'{job_id}_input.pdf')
    output_path = os.path.join(OUTPUT_DIR, f'{job_id}_output.pptx')
    
    try:
        # Save uploaded file
        file.save(input_path)
        logger.info(f'[{job_id}] Saved PDF: {input_path}, size: {os.path.getsize(input_path)} bytes')
        
        # Convert PDF pages to images, then to PPTX
        logger.info(f'[{job_id}] Starting PDF to PPTX conversion...')
        prs = Presentation()
        prs.slide_width = Inches(10)
        prs.slide_height = Inches(7.5)
        
        # Convert PDF pages to images
        images = convert_from_path(input_path, dpi=150)
        logger.info(f'[{job_id}] Converted {len(images)} pages to images')
        
        for page_num, img in enumerate(images, 1):
            # Create blank slide
            blank_slide_layout = prs.slide_layouts[6]  # Blank layout
            slide = prs.slides.add_slide(blank_slide_layout)
            
            # Add image to slide
            img_path = os.path.join(OUTPUT_DIR, f'{job_id}_temp_{page_num}.png')
            img.save(img_path)
            slide.shapes.add_picture(img_path, 0, 0, width=prs.slide_width, height=prs.slide_height)
            os.remove(img_path)
        
        prs.save(output_path)
        
        if not os.path.exists(output_path):
            return jsonify({'error': 'Conversion produced no output file'}), 500
        
        logger.info(f'[{job_id}] Conversion successful: {output_path}, size: {os.path.getsize(output_path)} bytes')
        
        # Get original filename
        original_name = Path(file.filename).stem
        download_name = f'{original_name}.pptx'
        
        return send_file(
            output_path,
            mimetype='application/vnd.openxmlformats-officedocument.presentationml.presentation',
            as_attachment=True,
            download_name=download_name
        )
        
    except Exception as e:
        logger.error(f'[{job_id}] Conversion error: {str(e)}', exc_info=True)
        return jsonify({'error': f'Conversion failed: {str(e)}'}), 500
    finally:
        # Cleanup
        for path in [input_path, output_path]:
            try:
                if os.path.exists(path):
                    os.remove(path)
            except:
                pass

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=3001, debug=False)

