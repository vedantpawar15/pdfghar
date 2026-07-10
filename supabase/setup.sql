-- Pdf Ghar Supabase Database Setup
-- Run this SQL in Supabase Dashboard > SQL Editor

-- 1. Create file_processing_jobs table
CREATE TABLE IF NOT EXISTS public.file_processing_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  input_files JSONB,
  output_files JSONB,
  parameters JSONB,
  error_message TEXT,
  processing_time_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Create file_uploads table
CREATE TABLE IF NOT EXISTS public.file_uploads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  tool_used TEXT,
  conversion_status TEXT DEFAULT 'pending',
  download_url TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Enable Row Level Security
ALTER TABLE public.file_processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_uploads ENABLE ROW LEVEL SECURITY;

-- 4. Create policies to allow anonymous access (since app uses anon key)
CREATE POLICY "Allow anonymous insert on file_processing_jobs"
  ON public.file_processing_jobs FOR INSERT
  TO anon WITH CHECK (true);

CREATE POLICY "Allow anonymous select on file_processing_jobs"
  ON public.file_processing_jobs FOR SELECT
  TO anon USING (true);

CREATE POLICY "Allow anonymous update on file_processing_jobs"
  ON public.file_processing_jobs FOR UPDATE
  TO anon USING (true) WITH CHECK (true);

CREATE POLICY "Allow anonymous delete on file_processing_jobs"
  ON public.file_processing_jobs FOR DELETE
  TO anon USING (true);

CREATE POLICY "Allow anonymous insert on file_uploads"
  ON public.file_uploads FOR INSERT
  TO anon WITH CHECK (true);

CREATE POLICY "Allow anonymous select on file_uploads"
  ON public.file_uploads FOR SELECT
  TO anon USING (true);

CREATE POLICY "Allow anonymous update on file_uploads"
  ON public.file_uploads FOR UPDATE
  TO anon USING (true) WITH CHECK (true);

CREATE POLICY "Allow anonymous delete on file_uploads"
  ON public.file_uploads FOR DELETE
  TO anon USING (true);

-- 5. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_file_processing_jobs_status ON public.file_processing_jobs (status);
CREATE INDEX IF NOT EXISTS idx_file_processing_jobs_created_at ON public.file_processing_jobs (created_at);
CREATE INDEX IF NOT EXISTS idx_file_uploads_created_at ON public.file_uploads (created_at);

-- 6. Create storage bucket for PDF files
INSERT INTO storage.buckets (id, name, public)
VALUES ('pdf-files', 'pdf-files', false)
ON CONFLICT (id) DO NOTHING;

-- 7. Storage policies for the pdf-files bucket
CREATE POLICY "Allow anonymous upload to pdf-files"
  ON storage.objects FOR INSERT
  TO anon WITH CHECK (bucket_id = 'pdf-files');

CREATE POLICY "Allow anonymous read from pdf-files"
  ON storage.objects FOR SELECT
  TO anon USING (bucket_id = 'pdf-files');

CREATE POLICY "Allow anonymous delete from pdf-files"
  ON storage.objects FOR DELETE
  TO anon USING (bucket_id = 'pdf-files');

-- 8. Create reported_issues table
CREATE TABLE IF NOT EXISTS public.reported_issues (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  message TEXT NOT NULL,
  email TEXT,
  page_path TEXT,
  image_path TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.reported_issues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anonymous insert on reported_issues"
  ON public.reported_issues FOR INSERT
  TO anon WITH CHECK (true);

CREATE POLICY "Allow anonymous select on reported_issues"
  ON public.reported_issues FOR SELECT
  TO anon USING (true);

CREATE POLICY "Allow anonymous update on reported_issues"
  ON public.reported_issues FOR UPDATE
  TO anon USING (true) WITH CHECK (true);

CREATE POLICY "Allow anonymous delete on reported_issues"
  ON public.reported_issues FOR DELETE
  TO anon USING (true);

CREATE INDEX IF NOT EXISTS idx_reported_issues_created_at ON public.reported_issues (created_at);
CREATE INDEX IF NOT EXISTS idx_reported_issues_status ON public.reported_issues (status);

-- 9. Create storage bucket for issue screenshots
INSERT INTO storage.buckets (id, name, public)
VALUES ('issue-images', 'issue-images', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Allow anonymous upload to issue-images"
  ON storage.objects FOR INSERT
  TO anon WITH CHECK (bucket_id = 'issue-images');

CREATE POLICY "Allow anonymous read from issue-images"
  ON storage.objects FOR SELECT
  TO anon USING (bucket_id = 'issue-images');

CREATE POLICY "Allow anonymous delete from issue-images"
  ON storage.objects FOR DELETE
  TO anon USING (bucket_id = 'issue-images');
