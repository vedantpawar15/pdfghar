const express = require('express');
const multer = require('multer');
const cors = require('cors');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');
const archiver = require('archiver');
const http = require('http');
const FormData = require('form-data');
const { createClient } = require('@supabase/supabase-js');
const { Queue, Worker, QueueEvents } = require('bullmq');
const IORedis = require('ioredis');

const app = express();
// Behind nginx reverse proxy in Docker/Lightsail
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY;
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || 'https://pdfghar.in,https://www.pdfghar.in,http://localhost:8080';
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB
const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://python-api:3001';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const REDIS_URL = process.env.REDIS_URL;
const QUEUE_CONCURRENCY = Number(process.env.QUEUE_CONCURRENCY || 2);
const GLOBAL_RATE_LIMIT_MAX = Number(process.env.GLOBAL_RATE_LIMIT_MAX || 500);
const HEAVY_RATE_LIMIT_MAX = Number(process.env.HEAVY_RATE_LIMIT_MAX || 80);

if (!API_KEY) {
  console.error('API_KEY environment variable is required');
  process.exit(1);
}

// Optional Redis-backed queue (BullMQ) for 1-by-1 conversions.
// If REDIS_URL is not set, the API will run conversions inline (current behavior).
let conversionQueue = null;
let conversionQueueEvents = null;
let conversionWorker = null;

function getRedisConnection() {
  if (!REDIS_URL) return null;
  try {
    const redis = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
    return redis;
  } catch (e) {
    console.error('Failed to init Redis client:', e.message);
    return null;
  }
}

function initQueueIfConfigured() {
  if (!REDIS_URL) return;
  const redis = getRedisConnection();
  if (!redis) return;

  const connection = redis;
  conversionQueue = new Queue('pdf-ghar-conversions', { connection });
  conversionQueueEvents = new QueueEvents('pdf-ghar-conversions', { connection });

  // Queue worker concurrency is configurable for faster throughput.
  conversionWorker = new Worker(
    'pdf-ghar-conversions',
    async (job) => {
      const { kind } = job.data || {};
      if (kind === 'convert') return await runConvertJob(job.data);
      if (kind === 'compress') return await runCompressJob(job.data);
      if (kind === 'split') return await runSplitJob(job.data);
      throw new Error(`Unknown job kind: ${kind}`);
    },
    { connection, concurrency: Number.isFinite(QUEUE_CONCURRENCY) ? QUEUE_CONCURRENCY : 2 }
  );

  conversionWorker.on('failed', (job, err) => {
    console.error(`[queue] job failed ${job?.id}:`, err?.message || err);
  });

  console.log(`Redis queue enabled: conversions will run with concurrency=${Number.isFinite(QUEUE_CONCURRENCY) ? QUEUE_CONCURRENCY : 2}`);
}

async function waitForQueuedResult(job, timeoutMs = 10 * 60 * 1000) {
  if (!conversionQueueEvents) throw new Error('QueueEvents not initialized');
  return await job.waitUntilFinished(conversionQueueEvents, timeoutMs);
}

let supabase = null;
if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false }
    });
    console.log('Supabase client initialized for job logging');
  } catch (e) {
    console.error('Failed to initialize Supabase client:', e.message);
    supabase = null;
  }
} else {
  console.warn('Supabase URL or service role key not set; conversion jobs will not be logged to Supabase');
}

// CORS setup
const parsedAllowedOrigins = ALLOWED_ORIGINS === '*'
  ? '*'
  : ALLOWED_ORIGINS
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);

app.use(cors({
  origin: parsedAllowedOrigins,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'x-api-key'],
  exposedHeaders: ['X-Original-Name', 'X-Original-Size', 'X-Compressed-Size', 'X-Savings-Percent', 'Content-Disposition'],
}));

// Global rate limiting (lighter): applies to all API traffic
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number.isFinite(GLOBAL_RATE_LIMIT_MAX) ? GLOBAL_RATE_LIMIT_MAX : 500,
  // Do not rate-limit CORS preflight or health checks (admin polls these frequently)
  skip: (req) => req.method === 'OPTIONS' || req.path === '/health' || req.path === '/admin/health',
  message: { error: 'Too many requests, please try again later.' }
});
app.use(globalLimiter);

// Heavy-operation limiter (stricter): conversion/compression/split routes only
const heavyOpsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number.isFinite(HEAVY_RATE_LIMIT_MAX) ? HEAVY_RATE_LIMIT_MAX : 80,
  skip: (req) => req.method === 'OPTIONS',
  message: { error: 'Too many conversion requests, please try again later.' }
});
app.use(['/convert', '/compress-pdf', '/split-pdf'], heavyOpsLimiter);

// API key middleware
const authenticateApiKey = (req, res, next) => {
  if (req.path === '/health') return next();
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== API_KEY) {
    return res.status(401).json({ error: 'Invalid or missing API key' });
  }
  next();
};
app.use(authenticateApiKey);

// Temp upload directory
const uploadDir = '/tmp/uploads';
const outputDir = '/tmp/outputs';
[uploadDir, outputDir].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

initQueueIfConfigured();

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const jobDir = path.join(uploadDir, uuidv4());
    fs.mkdirSync(jobDir, { recursive: true });
    cb(null, jobDir);
  },
  filename: (req, file, cb) => {
    // Sanitize filename
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/html',
      'application/octet-stream',
    ];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`));
    }
  }
});

// Utility: calculate directory size (bytes and file count)
function getDirectoryStats(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) {
      return { bytes: 0, files: 0 };
    }
    let bytes = 0;
    let files = 0;

    const walk = (p) => {
      const entries = fs.readdirSync(p);
      for (const entry of entries) {
        const fullPath = path.join(p, entry);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          walk(fullPath);
        } else {
          bytes += stat.size;
          files += 1;
        }
      }
    };

    walk(dirPath);
    return { bytes, files };
  } catch (e) {
    console.error('Error calculating directory stats for', dirPath, e.message);
    return { bytes: 0, files: 0 };
  }
}

// Supabase logging helpers (use existing public.file_processing_jobs table)
async function logJobStart(conversionType, req, jobId, inputPathAbs) {
  if (!supabase) return null;
  try {
    let size = null;
    try {
      const stat = fs.statSync(inputPathAbs);
      size = stat.size;
    } catch {
      // ignore
    }

    const inputFiles = [{
      name: req.file?.originalname || null,
      path: inputPathAbs,
      size,
      mimeType: req.file?.mimetype || null,
    }];

    const parameters = {
      conversionType,
      jobId,
    };

    const { data, error } = await supabase
      .from('file_processing_jobs')
      .insert({
        job_type: conversionType,
        status: 'processing',
        input_files: inputFiles,
        parameters,
      })
      .select('id')
      .single();

    if (error) throw error;
    return data.id;
  } catch (e) {
    console.error(`[${jobId}] Failed to log job start to Supabase:`, e.message);
    return null;
  }
}

async function logJobComplete(dbJobId, status, jobId, outputFiles, errorMessage) {
  if (!supabase || !dbJobId) return;
  try {
    const now = new Date().toISOString();
    const patch = {
      status,
      updated_at: now,
    };

    if (Array.isArray(outputFiles)) {
      patch.output_files = outputFiles;
    }
    if (errorMessage) {
      patch.error_message = errorMessage;
    }

    const { error } = await supabase
      .from('file_processing_jobs')
      .update(patch)
      .eq('id', dbJobId);

    if (error) throw error;
  } catch (e) {
    console.error(`[${jobId}] Failed to log job completion to Supabase:`, e.message);
  }
}

// Health check - simple probe used by Docker and troubleshoot script
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'libreoffice-api',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Admin health - aggregate health for Lightsail services
// This is used by the frontend admin dashboard
app.get('/admin/health', async (req, res) => {
  const startedAt = Date.now();

  const nodeApi = {
    status: 'ok',
    service: 'libreoffice-api',
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
  };

  let pythonApi = {
    status: 'unknown',
    service: 'python-api',
  };

  try {
    const healthUrl = new URL('/health', PYTHON_API_URL);
    const pythonStart = Date.now();

    await new Promise((resolve) => {
      const req = http.request(
        {
          hostname: healthUrl.hostname,
          port: healthUrl.port || 80,
          path: healthUrl.pathname + healthUrl.search,
          method: 'GET',
          timeout: 5000,
        },
        (resp) => {
          let data = '';
          resp.on('data', (chunk) => {
            data += chunk;
          });
          resp.on('end', () => {
            const duration = Date.now() - pythonStart;
            let parsed;
            try {
              parsed = JSON.parse(data);
            } catch {
              parsed = null;
            }

            pythonApi = {
              status: resp.statusCode === 200 ? 'ok' : 'error',
              service: 'python-api',
              httpStatus: resp.statusCode,
              responseTimeMs: duration,
              details: parsed || undefined,
            };
            resolve();
          });
        }
      );

      req.on('error', (err) => {
        pythonApi = {
          status: 'error',
          service: 'python-api',
          error: err.message,
        };
        resolve();
      });

      req.on('timeout', () => {
        req.destroy();
        pythonApi = {
          status: 'timeout',
          service: 'python-api',
        };
        resolve();
      });

      req.end();
    });
  } catch (err) {
    console.error('Error checking python-api health:', err);
    pythonApi = {
      status: 'error',
      service: 'python-api',
      error: err.message,
    };
  }

  // Resource / disk usage (uploads + outputs)
  const uploadStats = getDirectoryStats(uploadDir);
  const outputStats = getDirectoryStats(outputDir);
  const totalBytes = uploadStats.bytes + outputStats.bytes;

  res.json({
    status: 'ok',
    checkedAt: new Date().toISOString(),
    overallResponseTimeMs: Date.now() - startedAt,
    nodeApi,
    pythonApi,
    storage: {
      uploadDir: {
        path: uploadDir,
        bytes: uploadStats.bytes,
        files: uploadStats.files,
      },
      outputDir: {
        path: outputDir,
        bytes: outputStats.bytes,
        files: outputStats.files,
      },
      totalBytes,
    },
  });
});

// Conversion map
const conversionMap = {
  'docx-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'doc-to-pdf':  { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'xlsx-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'xls-to-pdf':  { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'pptx-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'ppt-to-pdf':  { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'html-to-pdf': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf' },
  'pdf-to-docx': { outputFormat: 'docx', outputExt: '.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fromPdf: true },
  'pdf-to-xlsx': { outputFormat: 'xlsx', outputExt: '.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', fromPdf: true },
  'pdf-to-pptx': { outputFormat: 'pptx', outputExt: '.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', fromPdf: true },
  'pdf-to-pdfa': { outputFormat: 'pdf',  outputExt: '.pdf',  mimeType: 'application/pdf', pdfa: true },
};

// Run LibreOffice conversion using execFile (no shell escaping issues)
function runLibreOffice(args, jobId) {
  return new Promise((resolve, reject) => {
    console.log(`[${jobId}] Running: libreoffice ${args.join(' ')}`);
    execFile('libreoffice', args, { timeout: 120000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      console.log(`[${jobId}] stdout: ${stdout || '(empty)'}`);
      
      // Filter out non-fatal warnings
      let filteredStderr = '';
      if (stderr) {
        const lines = stderr.split('\n');
        const importantLines = lines.filter(line => {
          const lower = line.toLowerCase();
          // Ignore Java warnings - they're not fatal
          if (lower.includes('javaldx') || lower.includes('java may not function')) {
            console.log(`[${jobId}] Ignoring Java warning: ${line}`);
            return false;
          }
          // Ignore other common non-fatal warnings
          if (lower.includes('warning:') && (lower.includes('font') || lower.includes('theme'))) {
            return false;
          }
          return true;
        });
        filteredStderr = importantLines.join('\n');
        if (filteredStderr) {
          console.error(`[${jobId}] stderr (filtered): ${filteredStderr}`);
        }
      }
      
      // Only reject if there's an actual error AND it's not just warnings
      if (error) {
        // Check if the error is just from warnings
        const errorMsg = filteredStderr || stdout || error.message;
        const isOnlyWarnings = !filteredStderr && (stderr || '').toLowerCase().includes('javaldx');
        
        if (isOnlyWarnings && error.code === 1) {
          // Exit code 1 with only Java warnings - treat as success
          console.log(`[${jobId}] LibreOffice completed (ignoring Java warnings)`);
          resolve(stdout);
        } else {
          console.error(`[${jobId}] LibreOffice error:`, errorMsg);
          reject(new Error(`LibreOffice failed: ${errorMsg}`));
        }
      } else {
        resolve(stdout);
      }
    });
  });
}

// Run Ghostscript for PDF/A
function runGhostscript(inputPath, outputPath, jobId) {
  const args = [
    '-dPDFA=2', '-dBATCH', '-dNOPAUSE',
    '-sColorConversionStrategy=UseDeviceIndependentColor',
    '-sDEVICE=pdfwrite', '-dPDFACompatibilityPolicy=2',
    `-sOutputFile=${outputPath}`, inputPath
  ];
  return new Promise((resolve, reject) => {
    console.log(`[${jobId}] Running: gs ${args.join(' ')}`);
    execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
      console.log(`[${jobId}] stdout: ${stdout}`);
      if (stderr) console.log(`[${jobId}] stderr: ${stderr}`);
      if (error) {
        reject(new Error(`Ghostscript failed: ${stderr || error.message}`));
      } else {
        resolve(stdout);
      }
    });
  });
}

function streamToFile(readable, outPath) {
  return new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(outPath);
    readable.pipe(ws);
    readable.on('error', reject);
    ws.on('error', reject);
    ws.on('finish', resolve);
  });
}

// Proxy PDF→Office conversions to Python service
async function proxyToPythonService(filePath, conversionType, jobId) {
  return new Promise((resolve, reject) => {
    console.log(`[${jobId}] Proxying ${conversionType} to Python service: ${PYTHON_API_URL}`);
    
    const form = new FormData();
    const fileStream = fs.createReadStream(filePath);
    form.append('file', fileStream, {
      filename: path.basename(filePath),
      contentType: 'application/pdf'
    });
    
    const pythonUrl = new URL(`${PYTHON_API_URL}/convert/${conversionType}`);
    const options = {
      method: 'POST',
      headers: form.getHeaders(),
      timeout: 120000
    };
    
    const req = http.request(pythonUrl, options, (res) => {
      console.log(`[${jobId}] Python service response status: ${res.statusCode}`);
      
      if (res.statusCode >= 400) {
        let errorBody = '';
        res.on('data', chunk => errorBody += chunk);
        res.on('end', () => {
          try {
            const error = JSON.parse(errorBody);
            reject(new Error(error.error || `Python service error: ${res.statusCode}`));
          } catch {
            reject(new Error(`Python service error: ${res.statusCode} - ${errorBody}`));
          }
        });
        return;
      }
      
      // Stream the response
      resolve(res);
    });
    
    req.on('error', (error) => {
      console.error(`[${jobId}] Python service request error:`, error);
      reject(new Error(`Failed to connect to Python service: ${error.message}`));
    });
    
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Python service request timeout'));
    });
    
    form.pipe(req);
  });
}

async function runConvertJob(data) {
  const {
    conversionType,
    conversion,
    inputPathAbs,
    inputPath,
    jobId,
    jobOutputDir,
    originalName,
    originalFileName,
    userProfile,
    dbJobId,
  } = data;

  // Ensure output dir exists
  fs.mkdirSync(jobOutputDir, { recursive: true });

  try {
    if (conversion.pdfa) {
      const outputFileName = originalName + '_pdfa.pdf';
      const outputPath = path.join(jobOutputDir, outputFileName);
      await runGhostscript(inputPath, outputPath, jobId);
      return {
        type: 'single',
        outputPath,
        downloadName: outputFileName,
        contentType: 'application/pdf',
        outputMeta: [{ name: outputFileName, path: outputPath, mimeType: 'application/pdf' }],
        cleanupDirs: [path.dirname(inputPath), jobOutputDir, userProfile],
        dbJobId,
      };
    }

    if (conversion.fromPdf && !conversion.multiFile) {
      // PDF → Office via python-api
      const pythonResponse = await proxyToPythonService(inputPathAbs, conversionType, jobId);
      const downloadName = originalName + conversion.outputExt;
      const outputPath = path.join(jobOutputDir, downloadName);
      await streamToFile(pythonResponse, outputPath);
      return {
        type: 'single',
        outputPath,
        downloadName,
        contentType: conversion.mimeType,
        outputMeta: [{ name: downloadName, path: outputPath, mimeType: conversion.mimeType }],
        cleanupDirs: [path.dirname(inputPath), jobOutputDir, userProfile],
        dbJobId,
      };
    }

    // Office → PDF (and other LibreOffice conversions)
    const args = [
      '--headless',
      '--norestore',
      '--nolockcheck',
      `-env:UserInstallation=file://${userProfile}`,
      '--convert-to', conversion.outputFormat,
      '--outdir', jobOutputDir,
      inputPathAbs
    ];

    await runLibreOffice(args, jobId);
    await new Promise(resolve => setTimeout(resolve, 500));

    let outputFiles = [];
    try {
      outputFiles = fs.readdirSync(jobOutputDir);
    } catch {}
    const expectedExt = (conversion.outputExt || '').toLowerCase();
    const match = outputFiles.find(f => f.toLowerCase().endsWith(expectedExt));
    if (!match) {
      throw new Error(`Conversion produced no output file (expected ${expectedExt || 'output'})`);
    }

    const outputPath = path.join(jobOutputDir, match);
    const downloadName = originalName + conversion.outputExt;
    return {
      type: 'single',
      outputPath,
      downloadName,
      contentType: conversion.mimeType,
      outputMeta: [{ name: match, path: outputPath, mimeType: conversion.mimeType }],
      cleanupDirs: [path.dirname(inputPath), jobOutputDir, userProfile],
      dbJobId,
    };
  } catch (e) {
    throw e;
  }
}

async function runCompressJob(data) {
  const { inputPathAbs, inputPath, jobId, jobOutputDir, originalName, level, dbJobId } = data;
  fs.mkdirSync(jobOutputDir, { recursive: true });

  const outputFileName = originalName + '_compressed.pdf';
  const outputPath = path.join(jobOutputDir, outputFileName);

  const settingsMap = { extreme: '/screen', recommended: '/ebook', less: '/printer' };
  const pdfSettings = settingsMap[level] || '/ebook';

  const args = [
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.4',
    `-dPDFSETTINGS=${pdfSettings}`,
    '-dNOPAUSE', '-dBATCH',
    '-dCompressFonts=true',
    '-dSubsetFonts=true',
    '-dColorImageDownsampleType=/Bicubic',
    '-dGrayImageDownsampleType=/Bicubic',
    '-dMonoImageDownsampleType=/Bicubic',
    `-sOutputFile=${outputPath}`,
    inputPathAbs,
  ];

  await new Promise((resolve, reject) => {
    execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
      if (error) reject(new Error(`Compression failed: ${stderr || error.message}`));
      else resolve(stdout);
    });
  });

  if (!fs.existsSync(outputPath)) throw new Error('Compression produced no output file');
  const originalSize = fs.statSync(inputPathAbs).size;
  const compressedSize = fs.statSync(outputPath).size;
  const savings = Math.max(0, Math.round((1 - compressedSize / originalSize) * 100));

  return {
    outputPath,
    outputFileName,
    originalSize,
    compressedSize,
    savings,
    cleanupDirs: [path.dirname(inputPath), jobOutputDir],
    dbJobId,
  };
}

async function runSplitJob(data) {
  const { inputPathAbs, inputPath, jobId, jobOutputDir, originalName, ranges, mergeRanges, dbJobId } = data;
  fs.mkdirSync(jobOutputDir, { recursive: true });

  const outputFiles = [];

  if (mergeRanges) {
    const pageList = ranges.map(r => `${r.from}-${r.to}`).join(',');
    const outputFileName = `${originalName}_split.pdf`;
    const outputPath = path.join(jobOutputDir, outputFileName);
    const args = [
      '-sDEVICE=pdfwrite', '-dNOPAUSE', '-dBATCH',
      `-dFirstPage=${ranges[0].from}`, `-dLastPage=${ranges[ranges.length - 1].to}`,
      `-sPageList=${pageList}`,
      `-sOutputFile=${outputPath}`,
      inputPathAbs,
    ];
    await new Promise((resolve, reject) => {
      execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
        if (error) reject(new Error(`Split failed: ${stderr || error.message}`));
        else resolve(stdout);
      });
    });
    outputFiles.push(outputFileName);
    return {
      kind: 'single',
      outputFiles,
      jobOutputDir,
      zipName: null,
      cleanupDirs: [path.dirname(inputPath), jobOutputDir],
      dbJobId,
    };
  }

  for (let i = 0; i < ranges.length; i++) {
    const range = ranges[i];
    const outputFileName = `${originalName}_pages_${range.from}-${range.to}.pdf`;
    const outputFilePath = path.join(jobOutputDir, outputFileName);
    const args = [
      '-sDEVICE=pdfwrite', '-dNOPAUSE', '-dBATCH',
      `-dFirstPage=${range.from}`, `-dLastPage=${range.to}`,
      `-sOutputFile=${outputFilePath}`,
      inputPathAbs,
    ];
    await new Promise((resolve, reject) => {
      execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
        if (error) reject(new Error(`Split failed for range ${range.from}-${range.to}: ${stderr || error.message}`));
        else resolve(stdout);
      });
    });
    outputFiles.push(outputFileName);
  }

  return {
    kind: outputFiles.length === 1 ? 'single' : 'multi',
    outputFiles,
    jobOutputDir,
    zipName: `${originalName}_split.zip`,
    cleanupDirs: [path.dirname(inputPath), jobOutputDir],
    dbJobId,
  };
}

// PDF Compression endpoint using Ghostscript
app.post('/compress-pdf', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const level = req.body.level || req.query.level || 'recommended';
  const inputPath = req.file.path;
  const inputPathAbs = path.resolve(inputPath);
  const jobId = path.basename(path.dirname(inputPath));
  const jobOutputDir = path.resolve(path.join(outputDir, jobId));
  fs.mkdirSync(jobOutputDir, { recursive: true });

  const originalName = path.parse(req.file.originalname).name;
  const outputFileName = originalName + '_compressed.pdf';
  const outputPath = path.join(jobOutputDir, outputFileName);

  let dbJobId = null;
  try {
    dbJobId = await logJobStart('compress-pdf', req, jobId, inputPathAbs);
  } catch {}

  const settingsMap = {
    extreme: '/screen',
    recommended: '/ebook',
    less: '/printer',
  };
  const pdfSettings = settingsMap[level] || '/ebook';

  console.log(`[${jobId}] Compressing PDF with level: ${level} (${pdfSettings})`);

  const args = [
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.4',
    `-dPDFSETTINGS=${pdfSettings}`,
    '-dNOPAUSE', '-dBATCH',
    '-dCompressFonts=true',
    '-dSubsetFonts=true',
    '-dColorImageDownsampleType=/Bicubic',
    '-dGrayImageDownsampleType=/Bicubic',
    '-dMonoImageDownsampleType=/Bicubic',
    `-sOutputFile=${outputPath}`,
    inputPathAbs,
  ];

  try {
    if (conversionQueue) {
      const qJob = await conversionQueue.add('compress', {
        kind: 'compress',
        inputPathAbs,
        inputPath,
        jobId,
        jobOutputDir,
        originalName,
        level,
        dbJobId,
      }, { removeOnComplete: true, removeOnFail: true });

      const result = await waitForQueuedResult(qJob);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${result.outputFileName}"`);
      res.setHeader('X-Original-Name', result.outputFileName);
      res.setHeader('X-Original-Size', String(result.originalSize || 0));
      res.setHeader('X-Compressed-Size', String(result.compressedSize || 0));
      res.setHeader('X-Savings-Percent', String(result.savings || 0));

      const fileStream = fs.createReadStream(result.outputPath);
      fileStream.pipe(res);
      fileStream.on('end', () => {
        logJobComplete(dbJobId, 'completed', jobId, [{ name: result.outputFileName, path: result.outputPath, size: result.compressedSize }], null);
        cleanup(...(result.cleanupDirs || [path.dirname(inputPath), jobOutputDir]));
      });
      return;
    }

    await new Promise((resolve, reject) => {
      console.log(`[${jobId}] Running: gs ${args.join(' ')}`);
      execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
        if (error) {
          console.error(`[${jobId}] Ghostscript error:`, stderr || error.message);
          reject(new Error(`Compression failed: ${stderr || error.message}`));
        } else {
          resolve(stdout);
        }
      });
    });

    if (!fs.existsSync(outputPath)) throw new Error('Compression produced no output file');
    const originalSize = fs.statSync(inputPathAbs).size;
    const compressedSize = fs.statSync(outputPath).size;
    const savings = Math.max(0, Math.round((1 - compressedSize / originalSize) * 100));

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${outputFileName}"`);
    res.setHeader('X-Original-Name', outputFileName);
    res.setHeader('X-Original-Size', originalSize.toString());
    res.setHeader('X-Compressed-Size', compressedSize.toString());
    res.setHeader('X-Savings-Percent', savings.toString());

    const fileStream = fs.createReadStream(outputPath);
    fileStream.pipe(res);
    fileStream.on('end', () => {
      logJobComplete(dbJobId, 'completed', jobId, [{ name: outputFileName, path: outputPath, size: compressedSize }], null);
      cleanup(path.dirname(inputPath), jobOutputDir);
    });
  } catch (error) {
    console.error(`[${jobId}] Compression error:`, error.message);
    logJobComplete(dbJobId, 'failed', jobId, null, error.message);
    cleanup(path.dirname(inputPath), jobOutputDir);
    res.status(500).json({ error: error.message || 'Compression failed' });
  }
});

// PDF Split endpoint using Ghostscript
app.post('/split-pdf', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const inputPath = req.file.path;
  const inputPathAbs = path.resolve(inputPath);
  const jobId = path.basename(path.dirname(inputPath));
  const jobOutputDir = path.resolve(path.join(outputDir, jobId));
  fs.mkdirSync(jobOutputDir, { recursive: true });

  let ranges = [];
  let mergeRanges = false;
  try {
    ranges = JSON.parse(req.body.ranges || '[]');
    mergeRanges = req.body.mergeRanges === 'true';
  } catch {
    return res.status(400).json({ error: 'Invalid ranges format' });
  }

  if (!ranges.length) {
    return res.status(400).json({ error: 'No page ranges specified' });
  }

  let dbJobId = null;
  try {
    dbJobId = await logJobStart('split-pdf', req, jobId, inputPathAbs);
  } catch {}

  console.log(`[${jobId}] Splitting PDF with ${ranges.length} range(s), merge=${mergeRanges}`);

  try {
    const originalName = path.parse(req.file.originalname).name;
    const outputFiles = [];

    if (conversionQueue) {
      const qJob = await conversionQueue.add('split', {
        kind: 'split',
        inputPathAbs,
        inputPath,
        jobId,
        jobOutputDir,
        originalName,
        ranges,
        mergeRanges,
        dbJobId,
      }, { removeOnComplete: true, removeOnFail: true });

      const result = await waitForQueuedResult(qJob);

      if (result.kind === 'single') {
        const filePath = path.join(result.jobOutputDir, result.outputFiles[0]);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${result.outputFiles[0]}"`);
        res.setHeader('X-Original-Name', result.outputFiles[0]);
        const fileStream = fs.createReadStream(filePath);
        fileStream.pipe(res);
        fileStream.on('end', () => {
          logJobComplete(dbJobId, 'completed', jobId, result.outputFiles.map(f => ({ name: f })), null);
          cleanup(...(result.cleanupDirs || [path.dirname(inputPath), jobOutputDir]));
        });
        return;
      }

      const zipName = result.zipName || `${originalName}_split.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);
      res.setHeader('X-Original-Name', zipName);

      const archive = archiver('zip', { zlib: { level: 9 } });
      archive.on('error', () => res.status(500).end());
      archive.pipe(res);
      result.outputFiles.forEach(file => {
        archive.file(path.join(result.jobOutputDir, file), { name: file });
      });
      archive.finalize();
      archive.on('end', () => {
        logJobComplete(dbJobId, 'completed', jobId, result.outputFiles.map(f => ({ name: f })), null);
        cleanup(...(result.cleanupDirs || [path.dirname(inputPath), jobOutputDir]));
      });
      return;
    }

    if (mergeRanges) {
      // Merge all ranges into a single PDF
      const pageList = ranges.map(r => `${r.from}-${r.to}`).join(',');
      const outputFileName = `${originalName}_split.pdf`;
      const outputPath = path.join(jobOutputDir, outputFileName);

      const args = [
        '-sDEVICE=pdfwrite', '-dNOPAUSE', '-dBATCH',
        `-dFirstPage=${ranges[0].from}`, `-dLastPage=${ranges[ranges.length - 1].to}`,
        `-sPageList=${pageList}`,
        `-sOutputFile=${outputPath}`,
        inputPathAbs,
      ];

      await new Promise((resolve, reject) => {
        console.log(`[${jobId}] Running: gs ${args.join(' ')}`);
        execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
          if (error) reject(new Error(`Split failed: ${stderr || error.message}`));
          else resolve(stdout);
        });
      });

      outputFiles.push(outputFileName);
    } else {
      // Create separate PDFs for each range
      for (let i = 0; i < ranges.length; i++) {
        const range = ranges[i];
        const outputFileName = `${originalName}_pages_${range.from}-${range.to}.pdf`;
        const outputFilePath = path.join(jobOutputDir, outputFileName);

        const args = [
          '-sDEVICE=pdfwrite', '-dNOPAUSE', '-dBATCH',
          `-dFirstPage=${range.from}`, `-dLastPage=${range.to}`,
          `-sOutputFile=${outputFilePath}`,
          inputPathAbs,
        ];

        await new Promise((resolve, reject) => {
          console.log(`[${jobId}] Running: gs ${args.join(' ')}`);
          execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
            if (error) reject(new Error(`Split failed for range ${range.from}-${range.to}: ${stderr || error.message}`));
            else resolve(stdout);
          });
        });

        outputFiles.push(outputFileName);
      }
    }

    if (outputFiles.length === 1) {
      // Single file — send directly
      const filePath = path.join(jobOutputDir, outputFiles[0]);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${outputFiles[0]}"`);
      res.setHeader('X-Original-Name', outputFiles[0]);

      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);
      fileStream.on('end', () => {
        logJobComplete(dbJobId, 'completed', jobId, outputFiles.map(f => ({ name: f })), null);
        cleanup(path.dirname(inputPath), jobOutputDir);
      });
    } else {
      // Multiple files — send as ZIP
      const zipName = `${originalName}_split.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);
      res.setHeader('X-Original-Name', zipName);

      const archive = archiver('zip', { zlib: { level: 9 } });
      archive.on('error', (err) => {
        console.error(`[${jobId}] Archive error:`, err);
        res.status(500).json({ error: 'Failed to create archive' });
      });
      archive.pipe(res);

      outputFiles.forEach(file => {
        archive.file(path.join(jobOutputDir, file), { name: file });
      });

      archive.finalize();
      archive.on('end', () => {
        logJobComplete(dbJobId, 'completed', jobId, outputFiles.map(f => ({ name: f })), null);
        cleanup(path.dirname(inputPath), jobOutputDir);
      });
    }
  } catch (error) {
    console.error(`[${jobId}] Split error:`, error.message);
    logJobComplete(dbJobId, 'failed', jobId, null, error.message);
    cleanup(path.dirname(inputPath), jobOutputDir);
    res.status(500).json({ error: error.message || 'Split failed' });
  }
});

// Generic conversion endpoint
app.post('/convert/:type', upload.single('file'), async (req, res) => {
  const conversionType = req.params.type;
  const conversion = conversionMap[conversionType];

  if (!conversion) {
    return res.status(400).json({ error: `Unknown conversion type: ${conversionType}` });
  }

  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const inputPath = req.file.path;
  const inputPathAbs = path.resolve(inputPath); // Use absolute path
  const jobId = path.basename(path.dirname(inputPath));
  const jobOutputDir = path.resolve(path.join(outputDir, jobId)); // Use absolute path
  // Unique user profile per job to prevent lock conflicts
  const userProfile = `/tmp/lo-profile-${jobId}`;
  fs.mkdirSync(jobOutputDir, { recursive: true });
  let dbJobId = null;

  try {
    dbJobId = await logJobStart(conversionType, req, jobId, inputPathAbs);
  } catch {
    // already logged inside helper
  }
  
  console.log(`[${jobId}] Input: ${inputPathAbs}`);
  console.log(`[${jobId}] Output dir: ${jobOutputDir}`);

  try {
    if (conversionQueue) {
      const originalName = path.parse(req.file.originalname).name;
      const qJob = await conversionQueue.add('convert', {
        kind: 'convert',
        conversionType,
        conversion,
        inputPathAbs,
        inputPath,
        jobId,
        jobOutputDir,
        originalName,
        originalFileName: req.file.originalname,
        userProfile,
        dbJobId,
      }, { removeOnComplete: true, removeOnFail: true });

      const result = await waitForQueuedResult(qJob);

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${result.downloadName}"`);
      res.setHeader('X-Original-Name', result.downloadName);

      const fileStream = fs.createReadStream(result.outputPath);
      fileStream.pipe(res);
      fileStream.on('end', () => {
        logJobComplete(dbJobId, 'completed', jobId, result.outputMeta || null, null);
        cleanup(...(result.cleanupDirs || [path.dirname(inputPath), jobOutputDir, userProfile]));
      });
      return;
    }

    if (conversion.pdfa) {
      // PDF/A via Ghostscript
      const outputFileName = path.parse(req.file.originalname).name + '_pdfa.pdf';
      const outputPath = path.join(jobOutputDir, outputFileName);
      await runGhostscript(inputPath, outputPath, jobId);

    } else if (conversion.fromPdf && !conversion.multiFile) {
      // PDF → Office: Route to Python service (better quality than LibreOffice)
      console.log(`[${jobId}] Routing PDF→Office conversion to Python service`);
      
      try {
        const pythonResponse = await proxyToPythonService(inputPathAbs, conversionType, jobId);
        
        // Copy response headers
        const originalName = path.parse(req.file.originalname).name;
        const downloadName = originalName + conversion.outputExt;
        
        res.setHeader('Content-Type', conversion.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
        res.setHeader('X-Original-Name', downloadName);
        
        // Stream the response from Python service directly to client
        pythonResponse.pipe(res);

        // We don't know final output file path from Python, but mark job as completed
        logJobComplete(dbJobId, 'completed', jobId, null, null);
        
        // Cleanup after streaming
        pythonResponse.on('end', () => {
          cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
        });
        
        pythonResponse.on('error', (err) => {
          console.error(`[${jobId}] Python service stream error:`, err);
          cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
        });
        
        return; // Exit early, response is being streamed
        
      } catch (error) {
        console.error(`[${jobId}] Python service error:`, error.message);
        throw new Error(`PDF conversion failed: ${error.message}`);
      }
    
    } else if (conversion.fromPdf && conversion.multiFile) {
      // PDF → PNG (multi-file): Use LibreOffice Draw
      const args = [
        '--headless',
        '--norestore',
        '--nolockcheck',
        `-env:UserInstallation=file://${userProfile}`,
        '--infilter=draw_pdf_import',
        '--convert-to', conversion.outputFormat,
        '--outdir', jobOutputDir,
        inputPathAbs
      ];
      await runLibreOffice(args, jobId);
      await new Promise(resolve => setTimeout(resolve, 2000));

    } else {
      // Office → PDF: standard conversion
      const args = [
        '--headless',
        '--norestore',
        '--nolockcheck',
        `-env:UserInstallation=file://${userProfile}`,
        '--convert-to', conversion.outputFormat,
        '--outdir', jobOutputDir,
        inputPathAbs
      ];
      await runLibreOffice(args, jobId);
      
      // Wait a moment for file system to sync
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Find the output file(s) - check after conversion
    let outputFiles = [];
    try {
      outputFiles = fs.readdirSync(jobOutputDir);
      console.log(`[${jobId}] Output directory contents:`, outputFiles);
    } catch (e) {
      console.error(`[${jobId}] Error reading output directory:`, e.message);
    }

    // Also check input directory - LibreOffice sometimes writes there
    const inputDir = path.dirname(inputPathAbs);
    const inputFileName = path.basename(inputPathAbs);
    let inputDirFiles = [];
    try {
      inputDirFiles = fs.readdirSync(inputDir);
      console.log(`[${jobId}] Input directory contents:`, inputDirFiles);
    } catch (e) {
      console.error(`[${jobId}] Error reading input directory:`, e.message);
    }

    // Filter to find files with expected extension
    const expectedExt = conversion.outputExt;
    let outputDirMatches = outputFiles.filter(f => {
      const lower = f.toLowerCase();
      return lower.endsWith(expectedExt.toLowerCase()) && f !== inputFileName;
    });
    let inputDirMatches = inputDirFiles.filter(f => {
      const lower = f.toLowerCase();
      return lower.endsWith(expectedExt.toLowerCase()) && f !== inputFileName;
    });

    // If no exact match, look for any Office document files (LibreOffice might use different extensions)
    if (outputDirMatches.length === 0 && inputDirMatches.length === 0) {
      const officeExts = ['.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt', '.odt', '.ods', '.odp'];
      outputDirMatches = outputFiles.filter(f => {
        const lower = f.toLowerCase();
        return officeExts.some(ext => lower.endsWith(ext)) && f !== inputFileName;
      });
      inputDirMatches = inputDirFiles.filter(f => {
        const lower = f.toLowerCase();
        return officeExts.some(ext => lower.endsWith(ext)) && f !== inputFileName;
      });
      console.log(`[${jobId}] No exact ${expectedExt} match, found office files:`, { outputDirMatches, inputDirMatches });
    }

    console.log(`[${jobId}] Files with extension ${expectedExt} in output dir:`, outputDirMatches);
    console.log(`[${jobId}] Files with extension ${expectedExt} in input dir:`, inputDirMatches);

    if (outputDirMatches.length === 0 && inputDirMatches.length === 0) {
      // Last resort: check if ANY new files were created (except the input file)
      const allNewFiles = [...outputFiles, ...inputDirFiles].filter(f => f !== inputFileName);
      if (allNewFiles.length > 0) {
        console.log(`[${jobId}] Found new files but not with expected extension:`, allNewFiles);
        // Use the first new file found
        if (outputFiles.includes(allNewFiles[0])) {
          outputDirMatches = [allNewFiles[0]];
        } else {
          inputDirMatches = [allNewFiles[0]];
        }
      } else {
        throw new Error(`Conversion produced no output file. Expected ${expectedExt} file. Checked output dir: ${outputFiles.join(', ') || '(empty)'}, input dir: ${inputDirFiles.join(', ') || '(empty)'}`);
      }
    }

    // Move files from input dir to output dir if needed
    if (inputDirMatches.length > 0 && outputDirMatches.length === 0) {
      console.log(`[${jobId}] Moving ${inputDirMatches.length} file(s) from input to output directory`);
      inputDirMatches.forEach(file => {
        const src = path.join(inputDir, file);
        const dest = path.join(jobOutputDir, file);
        try {
          fs.renameSync(src, dest);
          outputDirMatches.push(file);
        } catch (e) {
          console.error(`[${jobId}] Error moving file ${file}:`, e.message);
        }
      });
    }

    // Use files from output directory
    outputFiles = outputDirMatches.length > 0 ? outputDirMatches : outputFiles;

    const originalName = path.parse(req.file.originalname).name;
    const downloadName = originalName + conversion.outputExt;

    // Handle multi-file outputs (e.g., PDF to PNG creates multiple PNG files)
    if (conversion.multiFile) {
      // Filter to only the expected file type (e.g., .png files)
      const expectedExt = conversion.outputFormat === 'png' ? '.png' : conversion.outputExt;
      const matchingFiles = outputFiles.filter(f => f.toLowerCase().endsWith(expectedExt));
      
      if (matchingFiles.length === 0) {
        throw new Error(`No ${expectedExt} files found in output`);
      }

      console.log(`[${jobId}] Creating ZIP with ${matchingFiles.length} files`);

      // Prepare output file metadata for logging
      const outputMeta = matchingFiles.map(file => {
        const filePath = path.join(jobOutputDir, file);
        let size = null;
        try {
          const stat = fs.statSync(filePath);
          size = stat.size;
        } catch {
          // ignore
        }
        return {
          name: file,
          path: filePath,
          size,
          mimeType: 'image/png',
        };
      });

      // Create ZIP archive
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('X-Original-Name', downloadName);

      const archive = archiver('zip', { zlib: { level: 9 } });
      archive.on('error', (err) => {
        console.error(`[${jobId}] Archive error:`, err);
        res.status(500).json({ error: 'Failed to create archive' });
      });

      archive.pipe(res);

      // Add each file to the ZIP
      matchingFiles.forEach((file, index) => {
        const filePath = path.join(jobOutputDir, file);
        const entryName = `${originalName}_page_${index + 1}${expectedExt}`;
        archive.file(filePath, { name: entryName });
      });

      archive.finalize();

      // Cleanup after sending
      archive.on('end', () => {
        logJobComplete(dbJobId, 'completed', jobId, outputMeta, null);
        cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
      });

    } else {
      // Single file output
      const outputFile = outputFiles[0];
      const outputPath = path.join(jobOutputDir, outputFile);

      // Prepare output metadata for logging
      let outputMeta = null;
      try {
        const stat = fs.statSync(outputPath);
        outputMeta = [{
          name: outputFile,
          path: outputPath,
          size: stat.size,
          mimeType: conversion.mimeType,
        }];
      } catch {
        // ignore
      }

      // Send file
      res.setHeader('Content-Type', conversion.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('X-Original-Name', downloadName);

      const fileStream = fs.createReadStream(outputPath);
      fileStream.pipe(res);

      // Cleanup after sending
      fileStream.on('end', () => {
        logJobComplete(dbJobId, 'completed', jobId, outputMeta, null);
        cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
      });
    }

  } catch (error) {
    console.error(`[${jobId}] Conversion error:`, error.message);
    logJobComplete(dbJobId, 'failed', jobId, null, error.message || 'Conversion failed');
    cleanup(path.dirname(inputPath), jobOutputDir, userProfile);
    res.status(500).json({ error: error.message || 'Conversion failed' });
  }
});

// Cleanup temp files
function cleanup(...dirs) {
  setTimeout(() => {
    dirs.forEach(dir => {
      try {
        if (fs.existsSync(dir)) {
          fs.rmSync(dir, { recursive: true, force: true });
          console.log(`Cleaned up: ${dir}`);
        }
      } catch (e) {
        console.error(`Cleanup error for ${dir}:`, e.message);
      }
    });
  }, 5000);
}

// Periodic cleanup of old temp files (every 30 minutes)
setInterval(() => {
  [uploadDir, outputDir].forEach(baseDir => {
    try {
      if (!fs.existsSync(baseDir)) return;
      const entries = fs.readdirSync(baseDir);
      const now = Date.now();
      entries.forEach(entry => {
        const entryPath = path.join(baseDir, entry);
        const stat = fs.statSync(entryPath);
        if (now - stat.mtimeMs > 3600000) {
          fs.rmSync(entryPath, { recursive: true, force: true });
          console.log(`Periodic cleanup: ${entryPath}`);
        }
      });
    } catch (e) {
      console.error('Periodic cleanup error:', e.message);
    }
  });
  // Also clean stale LibreOffice profiles
  try {
    const tmpEntries = fs.readdirSync('/tmp');
    const now = Date.now();
    tmpEntries.filter(e => e.startsWith('lo-profile-')).forEach(entry => {
      const entryPath = path.join('/tmp', entry);
      const stat = fs.statSync(entryPath);
      if (now - stat.mtimeMs > 3600000) {
        fs.rmSync(entryPath, { recursive: true, force: true });
      }
    });
  } catch (e) { /* ignore */ }
}, 30 * 60 * 1000);

// Error handling
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File too large. Maximum size is 25MB.' });
    }
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`LibreOffice API running on port ${PORT}`);
  console.log(`Allowed origins: ${ALLOWED_ORIGINS}`);
});
