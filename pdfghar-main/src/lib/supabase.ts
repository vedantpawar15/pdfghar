import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl) {
  throw new Error('VITE_SUPABASE_URL is not defined. Check your .env file.')
}

if (!supabaseAnonKey) {
  throw new Error('VITE_SUPABASE_ANON_KEY is not defined. Check your .env file.')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  }
})

// Database types
export interface FileProcessingJob {
  id: string
  job_type: string
  status: string
  input_files: any
  output_files: any
  parameters: any
  error_message?: string
  created_at: string
  updated_at: string
}

export interface FileUpload {
  id: string
  file_name: string
  file_path: string
  file_size: number
  mime_type: string
  created_at: string
}
