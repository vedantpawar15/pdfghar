import { databaseService } from './databaseService';
import { fileExpirationService } from './fileExpirationService';

export class CleanupService {
  private static instance: CleanupService;
  private cleanupInterval: NodeJS.Timeout | null = null;
  private isRunning = false;

  private constructor() {}

  static getInstance(): CleanupService {
    if (!CleanupService.instance) {
      CleanupService.instance = new CleanupService();
    }
    return CleanupService.instance;
  }

  startAutoCleanup(intervalMinutes: number = 30): void {
    if (this.isRunning) return;

    this.isRunning = true;

    this.cleanupInterval = setInterval(() => {
      this.performCleanup();
    }, intervalMinutes * 60 * 1000);
  }

  // Stop automatic cleanup service
  stopAutoCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    
    // Don't automatically stop the file expiration service - let it be controlled separately
    // fileExpirationService.stopExpirationCleanup();
    
    this.isRunning = false;
  }

  private async performCleanup(): Promise<void> {
    try {
      const result = await databaseService.checkStorageAndCleanup();

      if (result.shouldCleanup && result.currentUsage > 90) {
        await databaseService.aggressiveCleanup();
      }
    } catch {
      // Silently ignore — will retry on next interval
    }
  }

  // Manual cleanup with different strategies
  async manualCleanup(strategy: 'conservative' | 'moderate' | 'aggressive'): Promise<{
    filesDeleted: number;
    strategy: string;
  }> {
    try {
      let filesDeleted = 0;
      let strategyName = '';

      switch (strategy) {
        case 'conservative':
          // Remove files older than 7 days
          filesDeleted = await databaseService.cleanupOldFiles(7);
          strategyName = 'Conservative (7 days)';
          break;
        
        case 'moderate':
          // Remove files older than 1 day
          filesDeleted = await databaseService.cleanupOldFiles(1);
          strategyName = 'Moderate (1 day)';
          break;
        
        case 'aggressive':
          // Remove files older than 1 hour
          filesDeleted = await databaseService.aggressiveCleanup();
          strategyName = 'Aggressive (1 hour)';
          break;
      }

      return {
        filesDeleted,
        strategy: strategyName
      };
    } catch (error) {
      console.error('Error during manual cleanup:', error);
      throw error;
    }
  }

  // Get cleanup status
  getStatus(): {
    isRunning: boolean;
    intervalMinutes?: number;
    expirationService: {
      isRunning: boolean;
      intervalSeconds?: number;
      expirationTimeMs: number;
    };
  } {
    return {
      isRunning: this.isRunning,
      intervalMinutes: this.cleanupInterval ? 30 : undefined,
      expirationService: fileExpirationService.getStatus()
    };
  }

  // Get comprehensive cleanup statistics
  async getCleanupStats(): Promise<{
    storageStats: {
      totalFiles: number;
      totalSize: number;
      averageFileSize: number;
    };
    expirationStats: {
      totalFiles: number;
      expiredFiles: number;
      filesAboutToExpire: number;
      totalStorageUsed: number;
    };
  }> {
    try {
      const storageStats = await databaseService.getStorageStats();
      const expirationStats = await fileExpirationService.getExpirationStats();
      
      return {
        storageStats,
        expirationStats
      };
    } catch (error) {
      console.error('Error getting cleanup stats:', error);
      throw error;
    }
  }

  // Emergency cleanup - remove all files older than 30 minutes
  async emergencyCleanup(): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setMinutes(cutoffDate.getMinutes() - 30); // 30 minutes ago

      // Get files older than 30 minutes
      const { data: oldFiles, error: fetchError } = await databaseService.supabase
        .from('file_uploads')
        .select('file_path')
        .lt('created_at', cutoffDate.toISOString());

      if (fetchError) {
        console.error('Error fetching old files:', fetchError);
        return 0;
      }

      if (!oldFiles || oldFiles.length === 0) {
        return 0;
      }

      // Delete from storage
      const filePaths = oldFiles.map(file => file.file_path);
      const { error: deleteError } = await databaseService.supabase.storage
        .from('pdf-files')
        .remove(filePaths);

      if (deleteError) {
        console.error('Error deleting old files from storage:', deleteError);
        return 0;
      }

      // Delete from database
      const { error: dbError } = await databaseService.supabase
        .from('file_uploads')
        .delete()
        .lt('created_at', cutoffDate.toISOString());

      if (dbError) {
        console.error('Error deleting old file records:', dbError);
        return 0;
      }

      return oldFiles.length;
    } catch (error) {
      console.error('Error during emergency cleanup:', error);
      return 0;
    }
  }
}

// Export singleton instance
export const cleanupService = CleanupService.getInstance();
