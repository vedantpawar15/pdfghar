import { supabase, FileProcessingJob, FileUpload } from './supabase'
import { fileExpirationService } from './fileExpirationService'

export interface ConversionJob {
  id: string;
  job_type: string;
  status: string;
  input_files: any;
  output_files: any;
  parameters: any;
  error_message?: string;
  created_at: string;
  updated_at: string;
  processing_time_ms?: number; // Optional since column doesn't exist in database
  file_size?: number;
}

export interface FileMetadata {
  id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  tool_used?: string;
  conversion_status?: 'pending' | 'completed' | 'failed';
  download_url?: string;
  expires_at?: string;
  created_at: string;
}

export class DatabaseService {
  public supabase = supabase;
  // Create a new file processing job
  async createJob(
    jobType: string,
    inputFiles: Array<{ name: string; path: string; size: number; mimeType: string }>,
    parameters?: Record<string, any>
  ): Promise<string> {
    const { data, error } = await supabase
      .from('file_processing_jobs')
      .insert({
        job_type: jobType,
        input_files: inputFiles,
        parameters: parameters || {},
        status: 'pending'
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create job: ${error.message}`)
    }

    return data.id
  }

  // Update job status
  async updateJobStatus(
    jobId: string,
    status: string,
    outputFiles?: any,
    errorMessage?: string,
    processingTimeMs?: number
  ): Promise<void> {
    const updateData: any = { status, updated_at: new Date().toISOString() }
    
    if (outputFiles) updateData.output_files = outputFiles
    if (errorMessage) updateData.error_message = errorMessage
    // Only include processing_time_ms if the column exists
    if (processingTimeMs !== undefined) {
      updateData.processing_time_ms = processingTimeMs
    }

    const { error } = await supabase
      .from('file_processing_jobs')
      .update(updateData)
      .eq('id', jobId)

    if (error) {
      throw new Error(`Failed to update job: ${error.message}`)
    }
  }

  // Update job with processing time calculation
  async updateJobWithProcessingTime(
    jobId: string,
    status: string,
    outputFiles?: any,
    errorMessage?: string
  ): Promise<void> {
    try {
      // Calculate processing time (but don't store it since column doesn't exist)
      const { data: jobData, error: fetchError } = await supabase
        .from('file_processing_jobs')
        .select('created_at')
        .eq('id', jobId)
        .single()

      if (fetchError) {
        throw new Error(`Failed to fetch job: ${fetchError.message}`)
      }

      // Update job (processing_time_ms column doesn't exist in schema)
      await this.updateJobStatus(jobId, status, outputFiles, errorMessage)

      // If job is completed and has output files, schedule them for automatic deletion
      if (status === 'completed' && outputFiles && Array.isArray(outputFiles)) {
        try {
          // Schedule each output file for deletion after 1 minute
          for (const file of outputFiles) {
            if (file.path && file.name && file.size !== undefined) {
              await fileExpirationService.scheduleFileDeletion(
                jobId,
                file.path,
                file.name,
                file.size,
                file.mimeType || 'application/octet-stream'
              )
            }
          }
        } catch (expirationError) {
          // Don't throw error here as the main job update was successful
        }
      }
    } catch (error) {
      await this.updateJobStatus(jobId, status, outputFiles, errorMessage)
    }
  }

  // Calculate and update processing time for existing jobs
  async updateProcessingTimeForJobs(): Promise<number> {
    try {
      // Since processing_time_ms column doesn't exist, just return 0
      // This method is kept for compatibility but doesn't actually update anything
      return 0;
    } catch {
      return 0;
    }
  }

  // Get job status
  async getJobStatus(jobId: string): Promise<FileProcessingJob | null> {
    const { data, error } = await supabase
      .from('file_processing_jobs')
      .select('*')
      .eq('id', jobId)
      .single()

    if (error) return null

    return data
  }

  // Upload file to Supabase Storage
  async uploadFile(file: File, jobId: string): Promise<string> {
    const fileExt = file.name.split('.').pop()
    const fileName = `${Date.now()}.${fileExt}`
    const filePath = `uploads/${jobId}/${fileName}`

    const { error } = await supabase.storage
      .from('pdf-files')
      .upload(filePath, file)

    if (error) {
      throw new Error(`Upload failed: ${error.message}`)
    }

    return filePath
  }

  // Get download URL for file
  async getDownloadUrl(filePath: string): Promise<string> {
    // Validate filePath
    if (!filePath || typeof filePath !== 'string') {
      throw new Error('Invalid file path provided')
    }

    // Clean the file path - remove any leading slashes or invalid characters
    const cleanPath = filePath.replace(/^\/+/, '').replace(/\\/g, '/')
    
    const { data, error } = await supabase.storage
      .from('pdf-files')
      .createSignedUrl(cleanPath, 3600) // 1 hour expiry

    if (error) {
      throw new Error(`Failed to generate download URL: ${error.message}`)
    }

    if (!data?.signedUrl) {
      throw new Error('Failed to generate download URL - no signed URL returned')
    }

    return data.signedUrl
  }

  // Record file upload in database
  async recordFileUpload(
    fileName: string,
    filePath: string,
    fileSize: number,
    mimeType: string
  ): Promise<string> {
    const { data, error } = await supabase
      .from('file_uploads')
      .insert({
        file_name: fileName,
        file_path: filePath,
        file_size: fileSize,
        mime_type: mimeType
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to record upload: ${error.message}`)
    }

    return data.id
  }

  // Get all jobs with pagination
  async getJobs(limit: number = 50, offset: number = 0): Promise<ConversionJob[]> {
    try {
      const { data, error } = await supabase
        .from('file_processing_jobs')
        .select('*')
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new Error(`Failed to fetch jobs: ${error.message}`);
      }

      return data || [];
    } catch (error) {
      throw error;
    }
  }

  // Get job statistics
  async getJobStats(): Promise<{
    total: number;
    pending: number;
    completed: number;
    failed: number;
  }> {
    try {
      const { data, error } = await supabase
        .from('file_processing_jobs')
        .select('status');

      if (error) {
        throw new Error(`Failed to fetch job stats: ${error.message}`);
      }

      const stats = {
        total: data.length,
        pending: data.filter(job => job.status === 'pending').length,
        completed: data.filter(job => job.status === 'completed').length,
        failed: data.filter(job => job.status === 'failed').length,
      };

      return stats;
    } catch (error) {
      throw error;
    }
  }

  // Get file metadata
  async getFileMetadata(fileId: string): Promise<FileMetadata | null> {
    try {
      const { data, error } = await supabase
        .from('file_uploads')
        .select('*')
        .eq('id', fileId)
        .single();

      if (error) return null;

      return data;
    } catch {
      return null;
    }
  }

  // Get recent files
  async getRecentFiles(limit: number = 20): Promise<FileMetadata[]> {
    try {
      const { data, error } = await supabase
        .from('file_uploads')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        throw new Error(`Failed to fetch recent files: ${error.message}`);
      }

      return data || [];
    } catch (error) {
      throw error;
    }
  }

  // Update file metadata
  async updateFileMetadata(
    fileId: string,
    updates: Partial<FileMetadata>
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('file_uploads')
        .update(updates)
        .eq('id', fileId);

      if (error) {
        throw new Error(`Failed to update file metadata: ${error.message}`);
      }
    } catch (error) {
      throw error;
    }
  }

  // Delete file and its metadata
  async deleteFile(fileId: string): Promise<void> {
    try {
      // Get file metadata first
      const fileData = await this.getFileMetadata(fileId);
      if (!fileData) {
        throw new Error('File not found');
      }

      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from('pdf-files')
        .remove([fileData.file_path]);

      if (storageError) { /* storage deletion failed, continue with DB cleanup */ }

      // Delete from database
      const { error: dbError } = await supabase
        .from('file_uploads')
        .delete()
        .eq('id', fileId);

      if (dbError) {
        throw new Error(`Failed to delete file metadata: ${dbError.message}`);
      }
    } catch (error) {
      throw error;
    }
  }


  // Clean up old files (maintenance) - Enhanced for free plan limits
  async cleanupOldFiles(daysOld: number = 1): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      // Get old files
      const { data: oldFiles, error: fetchError } = await supabase
        .from('file_uploads')
        .select('file_path')
        .lt('created_at', cutoffDate.toISOString());

      if (fetchError) return 0;
      if (!oldFiles || oldFiles.length === 0) return 0;

      const filePaths = oldFiles.map(file => file.file_path);
      const { error: deleteError } = await supabase.storage
        .from('pdf-files')
        .remove(filePaths);

      if (deleteError) return 0;

      const { error: dbError } = await supabase
        .from('file_uploads')
        .delete()
        .lt('created_at', cutoffDate.toISOString());

      if (dbError) return 0;

      return oldFiles.length;
    } catch {
      return 0;
    }
  }

  // Aggressive cleanup for free plan - remove files older than 1 hour
  async aggressiveCleanup(): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setHours(cutoffDate.getHours() - 1);

      const { data: oldFiles, error: fetchError } = await supabase
        .from('file_uploads')
        .select('file_path')
        .lt('created_at', cutoffDate.toISOString());

      if (fetchError) return 0;
      if (!oldFiles || oldFiles.length === 0) return 0;

      const filePaths = oldFiles.map(file => file.file_path);
      const { error: deleteError } = await supabase.storage
        .from('pdf-files')
        .remove(filePaths);

      if (deleteError) return 0;

      const { error: dbError } = await supabase
        .from('file_uploads')
        .delete()
        .lt('created_at', cutoffDate.toISOString());

      if (dbError) return 0;

      return oldFiles.length;
    } catch {
      return 0;
    }
  }

  // Check storage usage and cleanup if needed
  async checkStorageAndCleanup(): Promise<{
    shouldCleanup: boolean;
    currentUsage: number;
    filesDeleted: number;
  }> {
    try {
      const stats = await this.getStorageStats();
      const maxStorage = 1 * 1024 * 1024 * 1024; // 1GB limit for free plan
      const usagePercentage = (stats.totalSize / maxStorage) * 100;
      
      let filesDeleted = 0;
      
      // If usage is over 80%, do aggressive cleanup
      if (usagePercentage > 80) {
        filesDeleted = await this.aggressiveCleanup();
      }
      // If usage is over 60%, do regular cleanup
      else if (usagePercentage > 60) {
        filesDeleted = await this.cleanupOldFiles(1); // 1 day
      }

      return {
        shouldCleanup: usagePercentage > 60,
        currentUsage: usagePercentage,
        filesDeleted
      };
    } catch {
      return {
        shouldCleanup: false,
        currentUsage: 0,
        filesDeleted: 0
      };
    }
  }

  // Get storage usage statistics
  async getStorageStats(): Promise<{
    totalFiles: number;
    totalSize: number;
    averageFileSize: number;
  }> {
    try {
      const { data, error } = await supabase
        .from('file_uploads')
        .select('file_size');

      if (error) {
        throw new Error(`Failed to fetch storage stats: ${error.message}`);
      }

      const totalFiles = data.length;
      const totalSize = data.reduce((sum, file) => sum + (file.file_size || 0), 0);
      const averageFileSize = totalFiles > 0 ? totalSize / totalFiles : 0;

      return {
        totalFiles,
        totalSize,
        averageFileSize: Math.round(averageFileSize)
      };
    } catch (error) {
      throw error;
    }
  }
}

export const databaseService = new DatabaseService()
