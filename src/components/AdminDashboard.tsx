import { useState, useEffect } from 'react';
import { 
  Database, 
  HardDrive, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  Trash2,
  RefreshCw,
  FileText,
  BarChart3,
  Settings,
  Download,
  Activity,
  TrendingUp,
  Search,
  Calendar,
  Eye,
  Play,
  Pause,
  Archive,
  AlertTriangle,
  Monitor,
  Bell,
  ChevronDown,
  X,
  Plus,
  Timer
} from 'lucide-react';
import { databaseService, ConversionJob, FileMetadata } from '@/lib/databaseService';
import { cleanupService } from '@/lib/cleanupService';
import { fileExpirationService } from '@/lib/fileExpirationService';
import { FileExpirationTest } from './FileExpirationTest';
import { supabase } from '@/lib/supabase';

type AdminTab = 'overview' | 'issues' | 'lightsail' | 'jobs' | 'files' | 'settings';

interface ReportedIssue {
  id: string;
  message: string;
  email?: string | null;
  page_path?: string | null;
  image_path?: string | null;
  image_url?: string | null;
  created_at: string;
  status: 'open' | 'resolved';
}

export const AdminDashboard = () => {
  const [jobs, setJobs] = useState<ConversionJob[]>([]);
  const [recentFiles, setRecentFiles] = useState<FileMetadata[]>([]);
  const [jobStats, setJobStats] = useState({
    total: 0,
    pending: 0,
    completed: 0,
    failed: 0
  });
  const [storageStats, setStorageStats] = useState({
    totalFiles: 0,
    totalSize: 0,
    averageFileSize: 0
  });
  const [loading, setLoading] = useState(true);
  const [cleanupResult, setCleanupResult] = useState<string>('');
  
  // Advanced state management
  const [selectedTab, setSelectedTab] = useState<AdminTab>('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'failed'>('all');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [systemHealth, setSystemHealth] = useState({
    status: 'healthy',
    uptime: '99.9%',
    responseTime: '120ms',
    lastError: null as string | null
  });
  const [storageUsage, setStorageUsage] = useState({
    percentage: 0,
    shouldCleanup: false,
    lastCleanup: null as string | null
  });
  const [cleanupStatus, setCleanupStatus] = useState({
    isRunning: false,
    lastRun: null as string | null,
    filesDeleted: 0
  });
  const [fileExpirationStatus, setFileExpirationStatus] = useState({
    isRunning: false,
    lastRun: null as string | null
  });
  
  // Modern admin features
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [realTimeData, setRealTimeData] = useState({
    conversionsPerMinute: 0,
    averageProcessingTime: 0,
    errorRate: 0
  });
  const [selectedTimeRange, setSelectedTimeRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');
  const [selectedJob, setSelectedJob] = useState<ConversionJob | null>(null);
  const [showJobModal, setShowJobModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<FileMetadata | null>(null);
  const [showFileModal, setShowFileModal] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);
  const [reportedIssues, setReportedIssues] = useState<ReportedIssue[]>([]);
  const [databaseHealth, setDatabaseHealth] = useState({
    connected: true,
    lastCheck: new Date().toISOString(),
    responseTime: 0
  });

  // API base URL & key (for Lightsail health checks)
  const apiBaseUrl = (import.meta.env.VITE_LIBREOFFICE_API_URL || '').replace(/\/+$/, '');
  const apiKey = import.meta.env.VITE_LIBREOFFICE_API_KEY || '';

  const [apiHealth, setApiHealth] = useState<{
    loading: boolean;
    lastChecked: string | null;
    error: string | null;
    nodeApi: {
      status: string;
      uptimeSeconds?: number;
      memoryMb?: number;
    } | null;
    pythonApi: {
      status: string;
      responseTimeMs?: number;
      httpStatus?: number;
      error?: string;
    } | null;
    storage?: {
      totalBytes: number;
      uploadBytes: number;
      outputBytes: number;
      uploadFiles: number;
      outputFiles: number;
    };
  }>({
    loading: false,
    lastChecked: null,
    error: null,
    nodeApi: null,
    pythonApi: null,
    storage: undefined,
  });

  // Load persistent settings from localStorage on component mount
  useEffect(() => {
    // Load all persistent settings
    const savedSelectedTab = (localStorage.getItem('adminSelectedTab') as AdminTab) || 'overview';
    const savedSearchTerm = localStorage.getItem('adminSearchTerm') || '';
    const savedStatusFilter = localStorage.getItem('adminStatusFilter') as 'all' | 'pending' | 'completed' | 'failed' || 'all';
    const savedAutoRefresh = localStorage.getItem('adminAutoRefresh') === 'true';
    const savedShowAdvanced = localStorage.getItem('adminShowAdvanced') === 'true';
    const savedSelectedTimeRange = localStorage.getItem('adminSelectedTimeRange') as '1h' | '24h' | '7d' | '30d' || '24h';
    const savedShowNotifications = localStorage.getItem('adminShowNotifications') === 'true';

    // Set all saved states
    setSelectedTab(savedSelectedTab);
    setSearchTerm(savedSearchTerm);
    setStatusFilter(savedStatusFilter);
    setAutoRefresh(savedAutoRefresh);
    setShowAdvanced(savedShowAdvanced);
    setSelectedTimeRange(savedSelectedTimeRange);
    setShowNotifications(savedShowNotifications);
  }, []);

  const loadReportedIssues = async () => {
    const { data, error } = await supabase
      .from('reported_issues')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to load reported issues:', error);
      return;
    }

    const issuesWithUrls: ReportedIssue[] = await Promise.all(
      (data || []).map(async (issue: any) => {
        if (!issue.image_path) return issue;
        const { data: signedData } = await supabase.storage
          .from('issue-images')
          .createSignedUrl(issue.image_path, 3600);
        return { ...issue, image_url: signedData?.signedUrl || null };
      })
    );

    setReportedIssues(issuesWithUrls);
  };

  useEffect(() => {
    loadReportedIssues();
    const refreshIssues = () => {
      loadReportedIssues();
    };
    window.addEventListener('reported-issues-updated', refreshIssues);
    
    const issuesChannel = supabase
      .channel('reported-issues-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reported_issues' },
        () => {
          loadReportedIssues();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('reported-issues-updated', refreshIssues);
      supabase.removeChannel(issuesChannel);
    };
  }, []);

  // Load API health on mount
  useEffect(() => {
    const fetchApiHealth = async () => {
      if (!apiBaseUrl) {
        setApiHealth((prev) => ({
          ...prev,
          error: 'API URL is not configured (VITE_LIBREOFFICE_API_URL)',
          lastChecked: new Date().toISOString(),
        }));
        return;
      }

      setApiHealth((prev) => ({ ...prev, loading: true, error: null }));

      try {
        const response = await fetch(`${apiBaseUrl}/admin/health`, {
          headers: apiKey ? { 'x-api-key': apiKey } : undefined,
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data?.message || `Request failed with status ${response.status}`);
        }

        setApiHealth({
          loading: false,
          lastChecked: new Date().toISOString(),
          error: null,
          nodeApi: data.nodeApi || null,
          pythonApi: data.pythonApi || null,
          storage: data.storage
            ? {
                totalBytes: data.storage.totalBytes || 0,
                uploadBytes: data.storage.uploadDir?.bytes || 0,
                outputBytes: data.storage.outputDir?.bytes || 0,
                uploadFiles: data.storage.uploadDir?.files || 0,
                outputFiles: data.storage.outputDir?.files || 0,
              }
            : undefined,
        });

        // Also reflect in generic systemHealth block
        setSystemHealth((prev) => ({
          ...prev,
          // Normalize status so "ok" from API counts as "healthy" for the banner
          status: data.status === 'ok' || !data.status ? 'healthy' : data.status,
          uptime: formatUptime(data.nodeApi?.uptimeSeconds ?? 0),
          responseTime: `${data.overallResponseTimeMs ?? 0}ms`,
          lastError: null,
        }));
      } catch (error: any) {
        console.error('Failed to load API health:', error);
        setApiHealth((prev) => ({
          ...prev,
          loading: false,
          error: error?.message || 'Failed to load API health',
          lastChecked: new Date().toISOString(),
        }));

        setSystemHealth((prev) => ({
          ...prev,
          status: 'degraded',
          lastError: error?.message || 'Failed to load API health',
        }));
      }
    };

    fetchApiHealth();
  }, [apiBaseUrl, apiKey]);

  // Save settings to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('adminSelectedTab', selectedTab);
  }, [selectedTab]);

  useEffect(() => {
    localStorage.setItem('adminSearchTerm', searchTerm);
  }, [searchTerm]);

  useEffect(() => {
    localStorage.setItem('adminStatusFilter', statusFilter);
  }, [statusFilter]);

  useEffect(() => {
    localStorage.setItem('adminAutoRefresh', autoRefresh.toString());
  }, [autoRefresh]);

  useEffect(() => {
    localStorage.setItem('adminShowAdvanced', showAdvanced.toString());
  }, [showAdvanced]);

  useEffect(() => {
    localStorage.setItem('adminSelectedTimeRange', selectedTimeRange);
  }, [selectedTimeRange]);

  useEffect(() => {
    localStorage.setItem('adminShowNotifications', showNotifications.toString());
  }, [showNotifications]);

  useEffect(() => {
    loadDashboardData();
  }, []);

  // Supabase real-time subscriptions
  useEffect(() => {
    // Subscribe to job changes
    const jobSubscription = supabase
      .channel('jobs-changes')
      .on('postgres_changes', 
        { 
          event: '*', 
          schema: 'public', 
          table: 'file_processing_jobs' 
        }, 
        (payload) => {
          
          // Add notification based on job status
          if (payload.eventType === 'UPDATE') {
            const newRecord = payload.new as any;
            const oldRecord = payload.old as any;
            
            if (newRecord.status !== oldRecord.status) {
              if (newRecord.status === 'completed') {
                addNotification('success', 'Job Completed', `Job "${newRecord.job_type}" has been completed successfully.`);
              } else if (newRecord.status === 'failed') {
                addNotification('error', 'Job Failed', `Job "${newRecord.job_type}" has failed. Check the details for more information.`);
              }
            }
          } else if (payload.eventType === 'INSERT') {
            const newRecord = payload.new as any;
            addNotification('info', 'New Job Created', `New job "${newRecord.job_type}" has been created and is pending.`);
          }
          
          // Refresh data when jobs change
          loadDashboardData();
        }
      )
      .subscribe();

    // Subscribe to file changes
    const fileSubscription = supabase
      .channel('files-changes')
      .on('postgres_changes', 
        { 
          event: '*', 
          schema: 'public', 
          table: 'file_uploads' 
        }, 
        (payload) => {
          
          // Add notification for new files
          if (payload.eventType === 'INSERT') {
            const newRecord = payload.new as any;
            addNotification('info', 'New File Uploaded', `New file "${newRecord.file_name}" has been uploaded.`);
          }
          
          // Refresh data when files change
          loadDashboardData();
        }
      )
      .subscribe();

    return () => {
      jobSubscription.unsubscribe();
      fileSubscription.unsubscribe();
    };
  }, []);

  // Auto-refresh functionality
  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(loadDashboardData, 30000); // Refresh every 30 seconds
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  // Click outside to close notifications
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showNotifications) {
        const target = event.target as Element;
        if (!target.closest('.notification-dropdown')) {
          setShowNotifications(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showNotifications]);

  // Real-time data calculation from database
  useEffect(() => {
    const calculateRealTimeMetrics = () => {
      if (jobs.length === 0) return;

      const now = Date.now();
      const rangeMinutesMap = { '1h': 60, '24h': 1440, '7d': 10080, '30d': 43200 } as const;
      const rangeMinutes = rangeMinutesMap[selectedTimeRange];
      const rangeStart = new Date(now - rangeMinutes * 60 * 1000);
      const rangeJobs = jobs.filter(job => new Date(job.created_at) >= rangeStart);

      // Calculate conversions per minute in selected range
      const conversionsPerMinute = rangeJobs.length / rangeMinutes;

      // Calculate average processing time for completed jobs
      const completedJobs = rangeJobs.filter(job => job.status === 'completed' && job.processing_time_ms);
      const averageProcessingTime = completedJobs.length > 0 
        ? completedJobs.reduce((sum, job) => sum + (job.processing_time_ms || 0), 0) / completedJobs.length
        : 0;

      // Calculate error rate
      const totalJobs = rangeJobs.length;
      const failedJobs = rangeJobs.filter(job => job.status === 'failed').length;
      const errorRate = totalJobs > 0 ? (failedJobs / totalJobs) * 100 : 0;

      setRealTimeData({
        conversionsPerMinute: Math.round(conversionsPerMinute * 10) / 10,
        averageProcessingTime: Math.round(averageProcessingTime),
        errorRate: Math.round(errorRate * 10) / 10
      });
    };

    calculateRealTimeMetrics();
    
    const interval = setInterval(calculateRealTimeMetrics, 10000); // Update every 10 seconds
    return () => clearInterval(interval);
  }, [jobs, selectedTimeRange]);

  // Real-time notifications based on database changes
  useEffect(() => {
    const checkForNewNotifications = () => {
      // Check for new completed jobs
      const recentCompletedJobs = jobs.filter(job => {
        const jobTime = new Date(job.updated_at);
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
        return job.status === 'completed' && jobTime > fiveMinutesAgo;
      });

      // Check for high storage usage
      const isStorageHigh = storageUsage.percentage > 80;

      // Add notifications for new completions
      recentCompletedJobs.forEach(job => {
        const existingNotification = notifications.find(n => 
          n.jobId === job.id && n.type === 'success'
        );
        
        if (!existingNotification) {
          const newNotification = {
            id: Date.now() + Math.random(),
            type: 'success',
            message: `${job.job_type} conversion completed`,
            timestamp: new Date().toISOString(),
            jobId: job.id
          };
          setNotifications(prev => [newNotification, ...prev.slice(0, 4)]);
        }
      });

      // Add storage warning if needed
      if (isStorageHigh) {
        const existingStorageWarning = notifications.find(n => 
          n.type === 'warning' && n.message.includes('Storage usage high')
        );
        
        if (!existingStorageWarning) {
          const newNotification = {
            id: Date.now() + Math.random(),
            type: 'warning',
            message: `Storage usage high: ${storageUsage.percentage.toFixed(1)}%`,
            timestamp: new Date().toISOString()
          };
          setNotifications(prev => [newNotification, ...prev.slice(0, 4)]);
        }
      }
    };

    checkForNewNotifications();
    
    const interval = setInterval(checkForNewNotifications, 15000); // Check every 15 seconds
    return () => clearInterval(interval);
  }, [jobs, storageUsage, notifications]);

  const checkDatabaseHealth = async () => {
    const startTime = Date.now();
    try {
      // Simple health check query
      const { error } = await supabase
        .from('file_processing_jobs')
        .select('id')
        .limit(1);
      
      const responseTime = Date.now() - startTime;
      
      setDatabaseHealth({
        connected: !error,
        lastCheck: new Date().toISOString(),
        responseTime
      });
      
      return !error;
    } catch (error) {
      setDatabaseHealth({
        connected: false,
        lastCheck: new Date().toISOString(),
        responseTime: Date.now() - startTime
      });
      return false;
    }
  };

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      // Check database health first
      const isHealthy = await checkDatabaseHealth();
      if (!isHealthy) {
      }
      
      
      const [jobsData, filesData, statsData, storageData, storageCheck] = await Promise.all([
        databaseService.getJobs(20),
        databaseService.getRecentFiles(10),
        databaseService.getJobStats(),
        databaseService.getStorageStats(),
        databaseService.checkStorageAndCleanup()
      ]);

      // Calculate processing time for jobs that don't have it
      const jobsWithProcessingTime = jobsData.map(job => {
        if (!job.processing_time_ms && (job.status === 'completed' || job.status === 'failed')) {
          const createdAt = new Date(job.created_at);
          const updatedAt = new Date(job.updated_at);
          const processingTimeMs = updatedAt.getTime() - createdAt.getTime();
          return { ...job, processing_time_ms: processingTimeMs };
        } else if (!job.processing_time_ms && job.status === 'pending') {
          const createdAt = new Date(job.created_at);
          const now = new Date();
          const processingTimeMs = now.getTime() - createdAt.getTime();
          return { ...job, processing_time_ms: processingTimeMs };
        }
        return job;
      });

      setJobs(jobsWithProcessingTime);
      setRecentFiles(filesData);
      setJobStats(statsData);
      setStorageStats(storageData);
      
      // Update storage usage
      setStorageUsage({
        percentage: storageCheck.currentUsage,
        shouldCleanup: storageCheck.shouldCleanup,
        lastCleanup: storageCheck.filesDeleted > 0 ? new Date().toISOString() : null
      });

      // Restore service states from localStorage instead of always starting them
      const savedFileExpirationState = localStorage.getItem('fileExpirationServiceRunning');
      const savedAutoCleanupState = localStorage.getItem('autoCleanupServiceRunning');
      
      // Update cleanup status based on saved state
      setCleanupStatus({
        isRunning: savedAutoCleanupState === 'true',
        lastRun: savedAutoCleanupState === 'true' ? new Date().toISOString() : null,
        filesDeleted: storageCheck.filesDeleted
      });
      
      // Update file expiration status based on saved state
      setFileExpirationStatus({
        isRunning: savedFileExpirationState === 'true',
        lastRun: savedFileExpirationState === 'true' ? new Date().toISOString() : null
      });
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      setDatabaseHealth(prev => ({ ...prev, connected: false }));
    } finally {
      setLoading(false);
    }
  };

  const handleCleanup = async () => {
    try {
      const deletedCount = await databaseService.cleanupOldFiles(1);
      setCleanupResult(`Cleaned up ${deletedCount} old files`);
      await loadDashboardData(); // Refresh data
    } catch (error) {
      console.error('Error during cleanup:', error);
      setCleanupResult('Cleanup failed');
    }
  };

  const handleAggressiveCleanup = async () => {
    try {
      const result = await cleanupService.manualCleanup('aggressive');
      setCleanupResult(`${result.strategy}: Cleaned up ${result.filesDeleted} files`);
      await loadDashboardData();
    } catch (error) {
      console.error('Error during aggressive cleanup:', error);
      setCleanupResult('Aggressive cleanup failed');
    }
  };

  const handleEmergencyCleanup = async () => {
    try {
      const deletedCount = await cleanupService.emergencyCleanup();
      setCleanupResult(`Emergency cleanup: Removed ${deletedCount} files`);
      await loadDashboardData();
    } catch (error) {
      console.error('Error during emergency cleanup:', error);
      setCleanupResult('Emergency cleanup failed');
    }
  };


  const toggleAutoCleanup = () => {
    if (cleanupStatus.isRunning) {
      cleanupService.stopAutoCleanup();
      setCleanupStatus(prev => ({ ...prev, isRunning: false }));
      localStorage.setItem('autoCleanupServiceRunning', 'false');
    } else {
      cleanupService.startAutoCleanup(30); // Every 30 minutes
      setCleanupStatus(prev => ({ ...prev, isRunning: true }));
      localStorage.setItem('autoCleanupServiceRunning', 'true');
    }
  };

  const toggleFileExpirationService = () => {
    if (fileExpirationStatus.isRunning) {
      fileExpirationService.stopExpirationCleanup();
      setFileExpirationStatus(prev => ({ ...prev, isRunning: false }));
      localStorage.setItem('fileExpirationServiceRunning', 'false');
    } else {
      fileExpirationService.startExpirationCleanup(30); // Every 30 seconds
      setFileExpirationStatus(prev => ({ ...prev, isRunning: true }));
      localStorage.setItem('fileExpirationServiceRunning', 'true');
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatUptime = (uptimeSeconds: number | null | undefined) => {
    if (uptimeSeconds === null || uptimeSeconds === undefined || uptimeSeconds < 0) return '-';
    const totalSeconds = Math.floor(uptimeSeconds);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  };

  const updateReportedIssueStatus = async (issueId: string, status: 'open' | 'resolved') => {
    const { error } = await supabase
      .from('reported_issues')
      .update({ status })
      .eq('id', issueId);
    if (error) {
      alert(`Failed to update issue: ${error.message}`);
      return;
    }
    await loadReportedIssues();
  };

  const deleteReportedIssue = async (issueId: string) => {
    const issueToDelete = reportedIssues.find((issue) => issue.id === issueId);

    const { error } = await supabase
      .from('reported_issues')
      .delete()
      .eq('id', issueId);
    if (error) {
      alert(`Failed to delete issue: ${error.message}`);
      return;
    }

    if (issueToDelete?.image_path) {
      await supabase.storage.from('issue-images').remove([issueToDelete.image_path]);
    }

    await loadReportedIssues();
  };

  const formatProcessingTime = (ms: number | null | undefined, status: string) => {
    if (!ms) return '-';
    if (status === 'pending') {
      return `${(ms / 1000).toFixed(1)}s (processing...)`;
    }
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  const handleViewJob = (job: ConversionJob) => {
    setSelectedJob(job);
    setShowJobModal(true);
  };

  const handleDownloadJob = async (job: ConversionJob) => {
    try {
      
      if (!job.output_files || !Array.isArray(job.output_files) || job.output_files.length === 0) {
        setCleanupResult('No output files available for download');
        alert('No output files available for download');
        return;
      }

      const outputFile = job.output_files[0];
      
      // Check if the output file has a direct URL (from ConvertAPI)
      if (outputFile.Url) {
        
        // Create download link and trigger download
        const link = document.createElement('a');
        link.href = outputFile.Url;
        link.download = outputFile.FileName || 'converted-file';
        link.target = '_blank'; // Open in new tab as fallback
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        setCleanupResult(`Download started: ${outputFile.FileName || 'converted-file'}`);
        return;
      }
      
      // Check if the output file has a path (stored in Supabase)
      if (!outputFile.path) {
        setCleanupResult('Output file missing download information');
        alert('Output file missing download information');
        return;
      }

      
      // Get download URL for the first output file
      const downloadUrl = await databaseService.getDownloadUrl(outputFile.path);
      
      // Create download link and trigger download
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = outputFile.name || outputFile.fileName || 'converted-file';
      link.target = '_blank'; // Open in new tab as fallback
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      setCleanupResult(`Download started: ${outputFile.name || outputFile.fileName || 'converted-file'}`);
    } catch (error) {
      console.error('Error downloading file:', error);
      setCleanupResult(`Download failed: ${error.message}`);
      alert('Failed to download file');
    }
  };

  const handleDeleteJob = async (job: ConversionJob) => {
    if (confirm(`Are you sure you want to delete job "${job.job_type}"?`)) {
      try {
        setLoading(true);
        
        // Delete associated files first
        if (job.output_files && job.output_files.length > 0) {
          const filePaths = job.output_files.map(file => file.path);
          
          const { error: storageError } = await supabase.storage
            .from('pdf-files')
            .remove(filePaths);
          
          if (storageError) {
            console.error('Error deleting files from storage:', storageError);
          } else {
          }
        }
        
        // Delete job from database
        const { error } = await supabase
          .from('file_processing_jobs')
          .delete()
          .eq('id', job.id);

        if (error) {
          throw new Error(`Failed to delete job: ${error.message}`);
        }

        setCleanupResult(`Job "${job.job_type}" deleted successfully`);
        
        // Refresh data
        await loadDashboardData();
      } catch (error) {
        console.error('Error deleting job:', error);
        setCleanupResult(`Failed to delete job: ${error.message}`);
        alert('Failed to delete job');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleBulkDeleteJobs = async () => {
    if (selectedJobs.length === 0) {
      alert('Please select jobs to delete');
      return;
    }

    if (confirm(`Are you sure you want to delete ${selectedJobs.length} jobs?`)) {
      try {
        let deletedCount = 0;
        let errorCount = 0;

        for (const jobId of selectedJobs) {
          try {
            // Get job details first
            const job = jobs.find(j => j.id === jobId);
            if (job) {
              // Delete associated files
              if (job.output_files && job.output_files.length > 0) {
                const filePaths = job.output_files.map(file => file.path);
                await supabase.storage
                  .from('pdf-files')
                  .remove(filePaths);
              }
              
              // Delete job from database
              const { error } = await supabase
                .from('file_processing_jobs')
                .delete()
                .eq('id', jobId);

              if (!error) {
                deletedCount++;
              } else {
                errorCount++;
              }
            }
          } catch (error) {
            console.error(`Error deleting job ${jobId}:`, error);
            errorCount++;
          }
        }

        // Clear selection and refresh data
        setSelectedJobs([]);
        await loadDashboardData();
        
        alert(`Bulk delete completed: ${deletedCount} jobs deleted, ${errorCount} errors`);
      } catch (error) {
        console.error('Error during bulk delete:', error);
        alert('Bulk delete failed');
      }
    }
  };

  const handleBulkDeleteFiles = async () => {
    if (selectedFiles.length === 0) {
      alert('Please select files to delete');
      return;
    }

    if (confirm(`Are you sure you want to delete ${selectedFiles.length} files?`)) {
      try {
        let deletedCount = 0;
        let errorCount = 0;

        for (const fileId of selectedFiles) {
          try {
            await databaseService.deleteFile(fileId);
            deletedCount++;
          } catch (error) {
            console.error(`Error deleting file ${fileId}:`, error);
            errorCount++;
          }
        }

        // Clear selection and refresh data
        setSelectedFiles([]);
        await loadDashboardData();
        
        alert(`Bulk delete completed: ${deletedCount} files deleted, ${errorCount} errors`);
      } catch (error) {
        console.error('Error during bulk delete:', error);
        alert('Bulk delete failed');
      }
    }
  };

  const handleSelectAllJobs = () => {
    if (selectedJobs.length === filteredJobs.length) {
      setSelectedJobs([]);
    } else {
      setSelectedJobs(filteredJobs.map(job => job.id));
    }
  };

  const handleSelectAllFiles = () => {
    if (selectedFiles.length === filteredFiles.length) {
      setSelectedFiles([]);
    } else {
      setSelectedFiles(filteredFiles.map(file => file.id));
    }
  };

  const handleDownloadFile = async (file: FileMetadata) => {
    try {
      
      // Create download URL from file path
      const downloadUrl = await databaseService.getDownloadUrl(file.file_path);
      
      if (downloadUrl) {
        // Create temporary link and trigger download
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = file.file_name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        setCleanupResult(`Download started: ${file.file_name}`);
      } else {
        console.error('No download URL available for file:', file.file_name);
        setCleanupResult(`Download failed: No URL available for ${file.file_name}`);
      }
    } catch (error) {
      console.error('Error downloading file:', error);
      setCleanupResult(`Download failed: ${error.message}`);
    }
  };

  const handleViewFile = (file: FileMetadata) => {
    setSelectedFile(file);
    setShowFileModal(true);
    setCleanupResult(`Viewing file: ${file.file_name}`);
  };

  const handleDeleteFile = async (file: FileMetadata) => {
    if (!confirm(`Are you sure you want to delete "${file.file_name}"?`)) {
      return;
    }
    
    try {
      setLoading(true);
      await databaseService.deleteFile(file.id);
      setCleanupResult(`File "${file.file_name}" deleted successfully`);
      await loadDashboardData();
    } catch (error) {
      console.error('Error deleting file:', error);
      setCleanupResult(`Failed to delete file: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateProcessingTimes = async () => {
    try {
      setLoading(true);
      const updatedCount = await databaseService.updateProcessingTimeForJobs();
      setCleanupResult(`Updated processing time for ${updatedCount} jobs`);
      await loadDashboardData(); // Refresh data
    } catch (error) {
      console.error('Error updating processing times:', error);
      setCleanupResult('Failed to update processing times');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTestJob = async () => {
    try {
      setLoading(true);
      
      const jobId = await databaseService.createJob(
        'test_job',
        [{
          name: 'test-file.pdf',
          path: 'test/path',
          size: 1024,
          mimeType: 'application/pdf'
        }]
      );
      
      
      // Update job status to completed
      await databaseService.updateJobWithProcessingTime(jobId, 'completed', [{
        name: 'test-output.pdf',
        path: 'test/output',
        size: 2048
      }]);
      
      setCleanupResult(`Test job created and completed: ${jobId}`);
      await loadDashboardData(); // Refresh data
    } catch (error) {
      console.error('Error creating test job:', error);
      setCleanupResult(`Test job failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckDatabase = async () => {
    try {
      setLoading(true);
      
      // Test basic connection
      const { data, error } = await supabase
        .from('file_processing_jobs')
        .select('count')
        .limit(1);
      
      if (error) {
        throw new Error(`Database connection failed: ${error.message}`);
      }
      
      setCleanupResult('Database connection successful! Tables are accessible.');
      
      // Try to get current data
      await loadDashboardData();
    } catch (error) {
      console.error('Database check failed:', error);
      setCleanupResult(`Database check failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleExportData = async () => {
    try {
      setLoading(true);
      
      // Get all jobs and files data
      const [jobsData, filesData] = await Promise.all([
        databaseService.getJobs(1000), // Get more jobs for export
        databaseService.getRecentFiles(1000) // Get more files for export
      ]);
      
      // Create export data
      const exportData = {
        exportDate: new Date().toISOString(),
        jobs: jobsData,
        files: filesData,
        stats: {
          totalJobs: jobsData.length,
          totalFiles: filesData.length,
          completedJobs: jobsData.filter(job => job.status === 'completed').length,
          failedJobs: jobsData.filter(job => job.status === 'failed').length,
          pendingJobs: jobsData.filter(job => job.status === 'pending').length
        }
      };
      
      // Create and download JSON file
      const dataStr = JSON.stringify(exportData, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = `pdf-tools-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      setCleanupResult(`Data exported successfully! ${jobsData.length} jobs and ${filesData.length} files exported.`);
    } catch (error) {
      console.error('Export failed:', error);
      setCleanupResult(`Export failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Notification functions
  const addNotification = (type: 'success' | 'error' | 'info' | 'warning', title: string, message: string) => {
    const notification = {
      id: Date.now().toString(),
      type,
      title,
      message,
      timestamp: new Date(),
      read: false
    };
    
    setNotifications(prev => [notification, ...prev]);
    setUnreadCount(prev => prev + 1);
    
    // Auto-remove after 10 seconds
    setTimeout(() => {
      removeNotification(notification.id);
    }, 10000);
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const markAsRead = (id: string) => {
    setNotifications(prev => 
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    );
    setUnreadCount(prev => Math.max(0, prev - 1));
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const clearAllNotifications = () => {
    setNotifications([]);
    setUnreadCount(0);
  };

  const toggleNotifications = () => {
    setShowNotifications(!showNotifications);
  };

  // Add test notifications
  const addTestNotifications = () => {
    addNotification('success', 'System Online', 'All systems are operational and running smoothly.');
    addNotification('info', 'New Job Created', 'PDF to DOCX conversion job has been created.');
    addNotification('warning', 'Storage Usage High', 'Storage usage is at 85%. Consider running cleanup.');
    addNotification('error', 'Job Failed', 'Image to PDF conversion failed due to invalid file format.');
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      default:
        return <AlertCircle className="h-4 w-4 text-gray-500" />;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Filter data based on selected time range, search and status filters
  const rangeStartBySelection = (() => {
    const now = Date.now();
    if (selectedTimeRange === '1h') return new Date(now - 60 * 60 * 1000);
    if (selectedTimeRange === '24h') return new Date(now - 24 * 60 * 60 * 1000);
    if (selectedTimeRange === '7d') return new Date(now - 7 * 24 * 60 * 60 * 1000);
    return new Date(now - 30 * 24 * 60 * 60 * 1000);
  })();

  const jobsInSelectedRange = jobs.filter(job => new Date(job.created_at) >= rangeStartBySelection);
  const filesInSelectedRange = recentFiles.filter(file => new Date(file.created_at) >= rangeStartBySelection);

  const filteredJobs = jobsInSelectedRange.filter(job => {
    const matchesSearch = job.job_type.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || job.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredFiles = filesInSelectedRange.filter(file => {
    const matchesSearch = file.file_name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || file.conversion_status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Modern Header */}
      <div className="bg-blue-700 text-white">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-lg">
                  <Monitor className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg sm:text-2xl font-bold">Admin Dashboard</h1>
                  <p className="text-blue-100 text-xs sm:text-sm">Real-time system monitoring</p>
                </div>
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
              {/* System Status */}
              <div className="flex items-center gap-2 bg-white/10 px-2 sm:px-3 py-2 rounded-lg">
                <div className={`w-2 h-2 rounded-full ${
                  systemHealth.status === 'healthy' && databaseHealth.connected ? 'bg-green-400' : 'bg-red-400'
                } animate-pulse`}></div>
                <span className="text-xs sm:text-sm font-medium">
                  {systemHealth.status === 'healthy' && databaseHealth.connected ? 'All Systems Operational' : 'System Issues Detected'}
                </span>
              </div>

              {/* Database Health */}
              <div className="flex items-center gap-2 bg-white/10 px-2 sm:px-3 py-2 rounded-lg">
                <div className={`w-2 h-2 rounded-full ${
                  databaseHealth.connected ? 'bg-green-400' : 'bg-red-400'
                }`}></div>
                <span className="text-xs sm:text-sm font-medium">
                  DB: {databaseHealth.connected ? 'Connected' : 'Disconnected'} ({databaseHealth.responseTime}ms)
                </span>
              </div>

              {/* Notifications */}
              <div className="relative">
                <button 
                  onClick={toggleNotifications}
                  className="p-2 hover:bg-white/10 rounded-lg transition-colors relative"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center animate-pulse">
                      {unreadCount}
                    </span>
                  )}
                </button>
                
                {/* Notification Dropdown */}
                {showNotifications && (
                  <div className="notification-dropdown absolute right-0 top-12 w-72 sm:w-80 bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 z-50">
                    <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-gray-900 dark:text-gray-100">Notifications</h3>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button
                              onClick={markAllAsRead}
                              className="text-xs text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                            >
                              Mark all read
                            </button>
                          )}
                          <button
                            onClick={clearAllNotifications}
                            className="text-xs text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
                          >
                            Clear all
                          </button>
                        </div>
                      </div>
                    </div>
                    
                    <div className="max-h-96 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-gray-500 dark:text-gray-400">
                          <Bell className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p>No notifications</p>
                        </div>
                      ) : (
                        notifications.map((notification) => (
                          <div
                            key={notification.id}
                            className={`p-4 border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors ${
                              !notification.read ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className={`w-2 h-2 rounded-full mt-2 ${
                                notification.type === 'success' ? 'bg-green-500' :
                                notification.type === 'error' ? 'bg-red-500' :
                                notification.type === 'warning' ? 'bg-yellow-500' :
                                'bg-blue-500'
                              }`}></div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between">
                                  <h4 className={`text-sm font-medium ${
                                    !notification.read ? 'text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'
                                  }`}>
                                    {notification.title}
                                  </h4>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                      {notification.timestamp.toLocaleTimeString()}
                                    </span>
                                    <button
                                      onClick={() => removeNotification(notification.id)}
                                      className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                  {notification.message}
                                </p>
                                {!notification.read && (
                                  <button
                                    onClick={() => markAsRead(notification.id)}
                                    className="text-xs text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 mt-1"
                                  >
                                    Mark as read
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

               {/* Quick Actions */}
               <div className="flex items-center gap-2">
                 <button
                   onClick={() => setAutoRefresh(!autoRefresh)}
                   className={`p-2 rounded-lg transition-colors ${
                     autoRefresh ? 'bg-green-500 hover:bg-green-600' : 'bg-white/10 hover:bg-white/20'
                   }`}
                   title={autoRefresh ? 'Stop Auto Refresh' : 'Start Auto Refresh'}
                 >
                   {autoRefresh ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                 </button>
                 
                 <button
                   onClick={loadDashboardData}
                   className="p-2 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
                   title="Refresh Data"
                 >
                   <RefreshCw className="h-4 w-4" />
                 </button>

               </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modern Navigation */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 sm:space-x-1 overflow-x-auto whitespace-nowrap pb-1">
              {[
                { id: 'overview', label: 'Overview', icon: BarChart3, count: jobStats.total },
                { id: 'issues', label: 'Issues', icon: AlertTriangle, count: reportedIssues.filter((i) => i.status === 'open').length },
                { id: 'lightsail', label: 'Lightsail', icon: Monitor },
                { id: 'jobs', label: 'Jobs', icon: Database, count: jobs.length },
                { id: 'files', label: 'Files', icon: FileText, count: recentFiles.length },
                { id: 'settings', label: 'Settings', icon: Settings }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedTab(tab.id as any)}
                   className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-4 py-2 sm:py-3 border-b-2 transition-all duration-200 text-sm sm:text-base whitespace-nowrap ${
                     selectedTab === tab.id
                       ? 'border-blue-500 text-blue-600 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400'
                       : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'
                   }`}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                  {tab.count !== undefined && (
                    <span className={`px-2 py-1 text-xs rounded-full ${
                      selectedTab === tab.id 
                        ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400' 
                        : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                    }`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Time Range Selector */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-500" />
                 <select
                   value={selectedTimeRange}
                   onChange={(e) => setSelectedTimeRange(e.target.value as any)}
                   className="px-2 sm:px-3 py-1 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm sm:text-base"
                 >
                  <option value="1h">Last Hour</option>
                  <option value="24h">Last 24 Hours</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                </select>
              </div>

               {/* Real-time Indicators */}
               <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                 <div className="flex items-center gap-1">
                   <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                   <span>Live</span>
                 </div>
                 <div className="flex items-center gap-1">
                   <Activity className="h-4 w-4" />
                   <span>{realTimeData.conversionsPerMinute}/min</span>
                 </div>
                 <div className="flex items-center gap-1">
                   <Timer className="h-4 w-4" />
                   <span>{formatProcessingTime(realTimeData.averageProcessingTime, 'completed')}</span>
                 </div>
               </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-6 bg-gray-50 dark:bg-gray-900">
        {selectedTab === 'overview' && (
          <div className="space-y-6">
            {/* Existing overview content (stats, activity, etc.) stays below */}
          </div>
        )}

        {selectedTab === 'issues' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-orange-500" />
                  Reported Issues
                </h3>
                <span className="text-sm text-muted-foreground">
                  {reportedIssues.length} total
                </span>
              </div>

              {reportedIssues.length === 0 ? (
                <p className="text-sm text-muted-foreground">No issues reported yet.</p>
              ) : (
                <div className="space-y-3">
                  {reportedIssues.map((issue) => (
                    <div key={issue.id} className="border rounded-lg p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-sm text-foreground">{issue.message}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(issue.created_at).toLocaleString()}
                            {issue.page_path ? ` • ${issue.page_path}` : ''}
                            {issue.email ? ` • ${issue.email}` : ''}
                          </p>
                          {issue.image_url && (
                            <a
                              href={issue.image_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-blue-600 hover:underline"
                            >
                              View attached image
                            </a>
                          )}
                        </div>
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          issue.status === 'resolved'
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                            : 'bg-orange-100 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400'
                        }`}>
                          {issue.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 mt-3">
                        {issue.status === 'open' ? (
                          <button
                            onClick={() => updateReportedIssueStatus(issue.id, 'resolved')}
                            className="px-3 py-1.5 text-xs rounded-md bg-green-600 text-white hover:bg-green-700"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <button
                            onClick={() => updateReportedIssueStatus(issue.id, 'open')}
                            className="px-3 py-1.5 text-xs rounded-md border hover:bg-muted/60"
                          >
                            Reopen
                          </button>
                        )}
                        <button
                          onClick={() => deleteReportedIssue(issue.id)}
                          className="px-3 py-1.5 text-xs rounded-md border text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {selectedTab === 'lightsail' && (
          <div className="space-y-6">
            {/* Lightsail Health tab */}
            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <Monitor className="h-5 w-5 text-green-500" />
                    Lightsail Health
                  </h3>
                  <button
                    onClick={async () => {
                      // Lightweight re-check using existing effect logic
                      try {
                        setApiHealth((prev) => ({ ...prev, loading: true, error: null }));
                        const response = await fetch(`${apiBaseUrl}/admin/health`, {
                          headers: apiKey ? { 'x-api-key': apiKey } : undefined,
                        });
                        const data = await response.json().catch(() => ({}));
                        if (!response.ok) {
                          throw new Error(data?.message || `Status ${response.status}`);
                        }
        setApiHealth({
          loading: false,
          lastChecked: new Date().toISOString(),
          error: null,
          nodeApi: data.nodeApi || null,
          pythonApi: data.pythonApi || null,
          storage: data.storage
            ? {
                totalBytes: data.storage.totalBytes || 0,
                uploadBytes: data.storage.uploadDir?.bytes || 0,
                outputBytes: data.storage.outputDir?.bytes || 0,
                uploadFiles: data.storage.uploadDir?.files || 0,
                outputFiles: data.storage.outputDir?.files || 0,
              }
            : undefined,
        });
                      } catch (error: any) {
                        setApiHealth((prev) => ({
                          ...prev,
                          loading: false,
                          error: error?.message || 'Failed to refresh health',
                          lastChecked: new Date().toISOString(),
                        }));
                      }
                    }}
                    disabled={apiHealth.loading || !apiBaseUrl}
                    className="inline-flex items-center gap-1 px-3 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${apiHealth.loading ? 'animate-spin' : ''}`} />
                    Check
                  </button>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Node API</span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      apiHealth.nodeApi?.status === 'ok'
                        ? 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                        : 'bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                    }`}>
                      {apiHealth.nodeApi?.status || 'unknown'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Python API</span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      apiHealth.pythonApi?.status === 'ok'
                        ? 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                        : apiHealth.pythonApi?.status
                        ? 'bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                        : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                    }`}>
                      {apiHealth.pythonApi?.status || 'unknown'}
                    </span>
                  </div>
                  {apiHealth.pythonApi?.responseTimeMs !== undefined && (
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Python latency</span>
                      <span className="font-mono text-gray-900 dark:text-gray-100">
                        {apiHealth.pythonApi.responseTimeMs}ms
                      </span>
                    </div>
                  )}
                  <div className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                    Last checked:{' '}
                    {apiHealth.lastChecked
                      ? new Date(apiHealth.lastChecked).toLocaleTimeString()
                      : 'not yet'}
                  </div>
                  {apiHealth.error && (
                    <div className="mt-2 text-xs text-red-600 dark:text-red-400 flex items-start gap-1">
                      <AlertTriangle className="h-3 w-3 mt-0.5" />
                      <span>{apiHealth.error}</span>
                    </div>
                  )}
              </div>
            </div>

            {/* Resource & Disk Usage */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Resource usage */}
              <div className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <Activity className="h-5 w-5 text-blue-500" />
                  Resource usage
                </h3>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Node memory</span>
                    <span className="font-mono text-gray-900 dark:text-gray-100">
                      {apiHealth.nodeApi?.memoryMb !== undefined
                        ? `${apiHealth.nodeApi.memoryMb} MB`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Node uptime</span>
                    <span className="font-mono text-gray-900 dark:text-gray-100">
                      {apiHealth.nodeApi?.uptimeSeconds !== undefined
                        ? formatUptime(apiHealth.nodeApi.uptimeSeconds)
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Python latency</span>
                    <span className="font-mono text-gray-900 dark:text-gray-100">
                      {apiHealth.pythonApi?.responseTimeMs !== undefined
                        ? `${apiHealth.pythonApi.responseTimeMs} ms`
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Disk usage */}
              <div className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <HardDrive className="h-5 w-5 text-purple-500" />
                  Disk usage (/tmp)
                </h3>
                {apiHealth.storage ? (
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Uploads</span>
                      <span className="font-mono text-gray-900 dark:text-gray-100">
                        {formatFileSize(apiHealth.storage.uploadBytes)} ({apiHealth.storage.uploadFiles} files)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Outputs</span>
                      <span className="font-mono text-gray-900 dark:text-gray-100">
                        {formatFileSize(apiHealth.storage.outputBytes)} ({apiHealth.storage.outputFiles} files)
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-gray-200 dark:border-gray-700 pt-3 mt-2">
                      <span className="text-gray-500 dark:text-gray-400">Total</span>
                      <span className="font-mono text-gray-900 dark:text-gray-100">
                        {formatFileSize(apiHealth.storage.totalBytes)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Run a health check to load disk usage.
                  </p>
                )}
              </div>
            </div>

          </div>
        )}

        {selectedTab === 'overview' && (
          <div className="space-y-6">
            {/* Advanced Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 p-6 rounded-xl border border-blue-200 dark:border-blue-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-blue-600 dark:text-blue-400">Total Jobs</p>
                    <p className="text-3xl font-bold text-blue-900 dark:text-blue-100">{jobStats.total}</p>
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">All time</p>
                  </div>
                  <Database className="h-12 w-12 text-blue-500 opacity-20" />
                </div>
              </div>

              <div className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20 p-6 rounded-xl border border-green-200 dark:border-green-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-green-600 dark:text-green-400">Success Rate</p>
                    <p className="text-3xl font-bold text-green-900 dark:text-green-100">
                      {jobStats.total > 0 ? Math.round((jobStats.completed / jobStats.total) * 100) : 0}%
                    </p>
                    <p className="text-xs text-green-600 dark:text-green-400 mt-1">{jobStats.completed} completed</p>
                  </div>
                  <TrendingUp className="h-12 w-12 text-green-500 opacity-20" />
                </div>
              </div>

              <div className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-800/20 p-6 rounded-xl border border-purple-200 dark:border-purple-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-purple-600 dark:text-purple-400">Storage Used</p>
                    <p className="text-3xl font-bold text-purple-900 dark:text-purple-100">
                      {formatFileSize(storageStats.totalSize)}
                    </p>
                    <p className="text-xs text-purple-600 dark:text-purple-400 mt-1">{storageStats.totalFiles} files</p>
                  </div>
                  <HardDrive className="h-12 w-12 text-purple-500 opacity-20" />
                </div>
              </div>

              <div className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-900/20 dark:to-orange-800/20 p-6 rounded-xl border border-orange-200 dark:border-orange-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-orange-600 dark:text-orange-400">System Health</p>
                    <p className="text-3xl font-bold text-orange-900 dark:text-orange-100">{systemHealth.uptime}</p>
                    <p className="text-xs text-orange-600 dark:text-orange-400 mt-1">Uptime</p>
                  </div>
                  <Activity className="h-12 w-12 text-orange-500 opacity-20" />
                </div>
              </div>
            </div>


            {/* Real-time Activity Feed */}
            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Real-time Activity
                </h3>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-sm text-muted-foreground">Live</span>
                </div>
              </div>
              
              {/* Real-time Metrics */}
              <div className="grid grid-cols-3 gap-4 mb-4 p-4 bg-muted/20 rounded-lg">
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-600">{realTimeData.conversionsPerMinute}</div>
                  <div className="text-xs text-muted-foreground">Conversions/min</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600">{formatProcessingTime(realTimeData.averageProcessingTime, 'completed')}</div>
                  <div className="text-xs text-muted-foreground">Avg Processing</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-600">{realTimeData.errorRate}%</div>
                  <div className="text-xs text-muted-foreground">Error Rate</div>
                </div>
              </div>

              <div className="space-y-3">
                {jobs.slice(0, 5).map((job) => (
                  <div key={job.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
                    <div className="flex items-center gap-2">
                      {getStatusIcon(job.status)}
                      <span className="text-sm font-medium">{job.job_type}</span>
                    </div>
                    <div className="flex-1">
                      <div className="text-xs text-muted-foreground">
                        {new Date(job.created_at).toLocaleString()}
                      </div>
                      {job.processing_time_ms && (
                        <div className="text-xs text-blue-600">
                          {formatProcessingTime(job.processing_time_ms, job.status)}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        job.status === 'completed' 
                          ? 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400' 
                          : job.status === 'failed'
                          ? 'bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                          : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-400'
                      }`}>
                        {job.status}
                      </span>
                      {job.status === 'pending' && (
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {selectedTab === 'jobs' && (
          <div className="space-y-6">
            {/* Jobs Management */}
             <div className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                 <div>
                   <h3 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-gray-100">Job Management</h3>
                   <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">Monitor and manage conversion jobs</p>
                 </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-gray-500" />
                    <input
                      type="text"
                      placeholder="Search jobs..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="w-full sm:w-auto px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  >
                    <option value="all">All Status</option>
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                    <option value="failed">Failed</option>
                  </select>
                  <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                    <Plus className="h-4 w-4" />
                    New Job
                  </button>
                </div>
              </div>

              {/* Bulk Actions */}
              {selectedJobs.length > 0 && (
                <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                        {selectedJobs.length} job{selectedJobs.length > 1 ? 's' : ''} selected
                      </span>
                      <button
                        onClick={() => setSelectedJobs([])}
                        className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
                      >
                        Clear Selection
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleBulkDeleteJobs}
                        className="flex items-center gap-2 px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete Selected
                      </button>
                    </div>
                  </div>
                </div>
              )}
              
              {/* Jobs Table */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700">
                      <th className="text-left py-3 px-4 font-medium text-gray-600 dark:text-gray-400">
                        <input
                          type="checkbox"
                          checked={selectedJobs.length === filteredJobs.length && filteredJobs.length > 0}
                          onChange={handleSelectAllJobs}
                          className="rounded border-gray-300 dark:border-gray-600"
                        />
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600 dark:text-gray-400">Job Type</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600 dark:text-gray-400">Status</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600 dark:text-gray-400">Created</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600 dark:text-gray-400">Processing Time</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-600 dark:text-gray-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredJobs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-gray-500 dark:text-gray-400">
                          No jobs found
                        </td>
                      </tr>
                    ) : (
                      filteredJobs.map((job) => (
                        <tr key={job.id} className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                          <td className="py-4 px-4">
                            <input
                              type="checkbox"
                              checked={selectedJobs.includes(job.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedJobs([...selectedJobs, job.id]);
                                } else {
                                  setSelectedJobs(selectedJobs.filter(id => id !== job.id));
                                }
                              }}
                              className="rounded border-gray-300 dark:border-gray-600"
                            />
                          </td>
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-3">
                              {getStatusIcon(job.status)}
                              <div>
                                <p className="font-medium text-gray-900 dark:text-gray-100">{job.job_type}</p>
                                <p className="text-sm text-gray-500 dark:text-gray-400">ID: {job.id.slice(0, 8)}...</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                              job.status === 'completed' 
                                ? 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400' 
                                : job.status === 'failed'
                                ? 'bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                                : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-400'
                            }`}>
                              {job.status}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-sm text-gray-600 dark:text-gray-400">
                            {new Date(job.created_at).toLocaleString()}
                          </td>
                          <td className="py-4 px-4 text-sm text-gray-600 dark:text-gray-400">
                            <div className="flex items-center gap-2">
                              {formatProcessingTime(job.processing_time_ms, job.status)}
                              {job.status === 'pending' && (
                                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => handleViewJob(job)}
                                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors" 
                                title="View Details"
                              >
                                <Eye className="h-4 w-4 text-gray-600 dark:text-gray-400" />
                              </button>
                              <button 
                                onClick={() => handleDownloadJob(job)}
                                disabled={job.status !== 'completed' || !job.output_files || job.output_files.length === 0}
                                className={`p-2 rounded-lg transition-colors ${
                                  job.status === 'completed' && job.output_files && job.output_files.length > 0
                                    ? 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400'
                                    : 'text-gray-300 dark:text-gray-600 cursor-not-allowed'
                                }`}
                                title={job.status === 'completed' && job.output_files && job.output_files.length > 0 ? "Download" : "No files available"}
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button 
                                onClick={() => handleDeleteJob(job)}
                                className="p-2 hover:bg-red-100 dark:hover:bg-red-900/20 rounded-lg transition-colors text-red-600 dark:text-red-400" 
                                title="Delete Job"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {selectedTab === 'files' && (
          <div className="space-y-6">
            {/* Files Management */}
            <div className="bg-card p-6 rounded-lg border">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                <h3 className="text-lg sm:text-xl font-semibold">File Management</h3>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Search files..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="w-full sm:w-auto px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="all">All Status</option>
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              </div>

              {/* Bulk Actions for Files */}
              {selectedFiles.length > 0 && (
                <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                        {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected
                      </span>
                      <button
                        onClick={() => setSelectedFiles([])}
                        className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
                      >
                        Clear Selection
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleBulkDeleteFiles}
                        className="flex items-center gap-2 px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete Selected
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <div className="space-y-3">
                {filteredFiles.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No files found</p>
                ) : (
                  filteredFiles.map((file) => (
                    <div key={file.id} className="flex items-center justify-between p-4 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
                      <div className="flex items-center gap-4">
                        <input
                          type="checkbox"
                          checked={selectedFiles.includes(file.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedFiles([...selectedFiles, file.id]);
                            } else {
                              setSelectedFiles(selectedFiles.filter(id => id !== file.id));
                            }
                          }}
                          className="rounded border-gray-300"
                        />
                        <FileText className="h-5 w-5 text-primary" />
                        <div>
                          <p className="font-medium">{file.file_name}</p>
                          <p className="text-sm text-muted-foreground">
                            {file.tool_used} • {formatFileSize(file.file_size)} • {new Date(file.created_at).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                          file.conversion_status === 'completed' 
                            ? 'bg-green-100 text-green-700' 
                            : file.conversion_status === 'failed'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-yellow-100 text-yellow-700'
                        }`}>
                          {file.conversion_status}
                        </span>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => handleDownloadFile(file)}
                            className="p-2 hover:bg-muted rounded-lg transition-colors"
                            title="Download File"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button 
                            onClick={() => handleViewFile(file)}
                            className="p-2 hover:bg-muted rounded-lg transition-colors"
                            title="View File Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button 
                            onClick={() => handleDeleteFile(file)}
                            className="p-2 hover:bg-red-100 rounded-lg transition-colors text-red-500"
                            title="Delete File"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {selectedTab === 'settings' && (
          <div className="space-y-6">
            {/* System Settings */}
            <div className="bg-card p-6 rounded-lg border">
              <h3 className="text-xl font-semibold mb-6">System Settings</h3>
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Auto Refresh</p>
                    <p className="text-sm text-muted-foreground">Automatically refresh data every 30 seconds</p>
                  </div>
                  <button
                    onClick={() => setAutoRefresh(!autoRefresh)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      autoRefresh ? 'bg-primary' : 'bg-muted'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        autoRefresh ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Advanced Mode</p>
                    <p className="text-sm text-muted-foreground">Show advanced system information</p>
                  </div>
                  <button
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      showAdvanced ? 'bg-primary' : 'bg-muted'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        showAdvanced ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Advanced Mode Content */}
                {showAdvanced && (
                  <div className="border-t pt-6">
                    <h4 className="font-medium mb-4">Advanced System Information</h4>
                    
                    {/* System Health */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                      <div className="space-y-4">
                        <h5 className="font-medium text-sm">System Health</h5>
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Status</span>
                            <span className={`text-sm font-medium ${
                              systemHealth.status === 'healthy' ? 'text-green-600' : 'text-red-600'
                            }`}>
                              {systemHealth.status}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Uptime</span>
                            <span className="text-sm font-medium">{systemHealth.uptime}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Response Time</span>
                            <span className="text-sm font-medium">{systemHealth.responseTime}</span>
                          </div>
                          {systemHealth.lastError && (
                            <div className="flex justify-between">
                              <span className="text-sm text-muted-foreground">Last Error</span>
                              <span className="text-sm font-medium text-red-600">{systemHealth.lastError}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h5 className="font-medium text-sm">Database Health</h5>
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Connection</span>
                            <span className={`text-sm font-medium ${
                              databaseHealth.connected ? 'text-green-600' : 'text-red-600'
                            }`}>
                              {databaseHealth.connected ? 'Connected' : 'Disconnected'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Last Check</span>
                            <span className="text-sm font-medium">
                              {databaseHealth.lastCheck ? new Date(databaseHealth.lastCheck).toLocaleTimeString() : 'Never'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Response Time</span>
                            <span className="text-sm font-medium">{databaseHealth.responseTime || 'N/A'}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Service Status */}
                    <div className="space-y-4 mb-6">
                      <h5 className="font-medium text-sm">Service Status</h5>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                          <div>
                            <p className="font-medium text-sm">File Expiration Service</p>
                            <p className="text-xs text-muted-foreground">1-minute auto deletion</p>
                          </div>
                          <div className="flex items-center space-x-2">
                            <div className={`w-2 h-2 rounded-full ${
                              fileExpirationStatus.isRunning ? 'bg-green-500' : 'bg-red-500'
                            }`}></div>
                            <span className="text-sm">
                              {fileExpirationStatus.isRunning ? 'Running' : 'Stopped'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                          <div>
                            <p className="font-medium text-sm">Auto Cleanup Service</p>
                            <p className="text-xs text-muted-foreground">30-minute intervals</p>
                          </div>
                          <div className="flex items-center space-x-2">
                            <div className={`w-2 h-2 rounded-full ${
                              cleanupStatus.isRunning ? 'bg-green-500' : 'bg-red-500'
                            }`}></div>
                            <span className="text-sm">
                              {cleanupStatus.isRunning ? 'Running' : 'Stopped'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Advanced Actions */}
                    <div className="space-y-4">
                      <h5 className="font-medium text-sm">Advanced Actions</h5>
                      <div className="flex flex-wrap gap-2">
                        <button 
                          onClick={handleCheckDatabase}
                          className="flex items-center gap-2 px-3 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors text-sm"
                        >
                          <Database className="h-4 w-4" />
                          Test DB Connection
                        </button>
                        <button 
                          onClick={handleUpdateProcessingTimes}
                          className="flex items-center gap-2 px-3 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors text-sm"
                        >
                          <Timer className="h-4 w-4" />
                          Update Processing Times
                        </button>
                        <button 
                          onClick={handleCreateTestJob}
                          className="flex items-center gap-2 px-3 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition-colors text-sm"
                        >
                          <Plus className="h-4 w-4" />
                          Create Test Job
                        </button>
                        <button 
                          onClick={handleExportData}
                          className="flex items-center gap-2 px-3 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors text-sm"
                        >
                          <Archive className="h-4 w-4" />
                          Export Data
                        </button>
                        <button 
                          onClick={addTestNotifications}
                          className="flex items-center gap-2 px-3 py-2 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 transition-colors text-sm"
                        >
                          <Bell className="h-4 w-4" />
                          Test Notifications
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Storage Management */}
                <div className="border-t pt-6">
                  <h4 className="font-medium mb-4">Storage Management</h4>
                  
                  {/* Storage Usage Indicator */}
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium">Storage Usage</span>
                      <span className="text-sm text-muted-foreground">
                        {storageUsage.percentage.toFixed(1)}% of 1GB (Free Plan)
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div 
                        className={`h-2 rounded-full transition-all duration-300 ${
                          storageUsage.percentage > 80 ? 'bg-red-500' :
                          storageUsage.percentage > 60 ? 'bg-yellow-500' : 'bg-green-500'
                        }`}
                        style={{ width: `${Math.min(storageUsage.percentage, 100)}%` }}
                      ></div>
                    </div>
                    {storageUsage.shouldCleanup && (
                      <div className="flex items-center gap-2 mt-2 text-orange-600">
                        <AlertTriangle className="h-4 w-4" />
                        <span className="text-sm font-medium">Storage usage high - cleanup recommended</span>
                      </div>
                    )}
                  </div>

                  {/* File Expiration Service Status */}
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <p className="font-medium">File Expiration Service</p>
                      <p className="text-sm text-muted-foreground">
                        Automatically deletes converted files after 1 minute
                      </p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <div className="flex items-center space-x-2">
                        <div className={`w-2 h-2 rounded-full ${
                          fileExpirationStatus.isRunning ? 'bg-green-500' : 'bg-red-500'
                        }`}></div>
                        <span className="text-sm">
                          {fileExpirationStatus.isRunning ? 'Running' : 'Stopped'}
                        </span>
                      </div>
                      <button
                        onClick={toggleFileExpirationService}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          fileExpirationStatus.isRunning ? 'bg-primary' : 'bg-muted'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            fileExpirationStatus.isRunning ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Auto Cleanup Toggle */}
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <p className="font-medium">Auto Cleanup Service</p>
                      <p className="text-sm text-muted-foreground">
                        Automatically clean up old files every 30 minutes
                      </p>
                    </div>
                    <button
                      onClick={toggleAutoCleanup}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        cleanupStatus.isRunning ? 'bg-primary' : 'bg-muted'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          cleanupStatus.isRunning ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Cleanup Actions */}
                  <div className="space-y-4">
                    <h5 className="font-medium">Manual Cleanup Actions</h5>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <button 
                        onClick={handleCleanup}
                        className="flex items-center gap-2 px-4 py-3 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                        <div className="text-left">
                          <div className="font-medium">Regular Cleanup</div>
                          <div className="text-xs opacity-90">Files older than 1 day</div>
                        </div>
                      </button>
                      
                      <button 
                        onClick={handleAggressiveCleanup}
                        className="flex items-center gap-2 px-4 py-3 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
                      >
                        <AlertTriangle className="h-4 w-4" />
                        <div className="text-left">
                          <div className="font-medium">Aggressive Cleanup</div>
                          <div className="text-xs opacity-90">Files older than 1 hour</div>
                        </div>
                      </button>
                      
                      <button 
                        onClick={handleEmergencyCleanup}
                        className="flex items-center gap-2 px-4 py-3 bg-red-700 text-white rounded-lg hover:bg-red-800 transition-colors"
                      >
                        <AlertTriangle className="h-4 w-4" />
                        <div className="text-left">
                          <div className="font-medium">Emergency Cleanup</div>
                          <div className="text-xs opacity-90">Files older than 30 minutes</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {cleanupResult && (
                    <div className="mt-4 p-3 bg-muted rounded-lg">
                      <p className="text-sm text-muted-foreground">{cleanupResult}</p>
                    </div>
                  )}

                  {/* File Expiration Test */}
                  <div className="mt-6">
                    <FileExpirationTest />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Job Details Modal */}
      {showJobModal && selectedJob && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">Job Details</h3>
              <button
                onClick={() => setShowJobModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Job ID</label>
                  <p className="text-sm text-gray-900 dark:text-gray-100 font-mono">{selectedJob.id}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Job Type</label>
                  <p className="text-sm text-gray-900 dark:text-gray-100">{selectedJob.job_type}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Status</label>
                  <div className="flex items-center gap-2">
                    {getStatusIcon(selectedJob.status)}
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      selectedJob.status === 'completed' 
                        ? 'bg-green-100 text-green-700' 
                        : selectedJob.status === 'failed'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-yellow-100 text-yellow-700'
                    }`}>
                      {selectedJob.status}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Processing Time</label>
                  <p className="text-sm text-gray-900 dark:text-gray-100">{formatProcessingTime(selectedJob.processing_time_ms, selectedJob.status)}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Created</label>
                  <p className="text-sm text-gray-900 dark:text-gray-100">{new Date(selectedJob.created_at).toLocaleString()}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Updated</label>
                  <p className="text-sm text-gray-900 dark:text-gray-100">{new Date(selectedJob.updated_at).toLocaleString()}</p>
                </div>
              </div>

              {selectedJob.input_files && (
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Input Files</label>
                  <div className="mt-1 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                    <pre className="text-xs text-gray-900 dark:text-gray-100 whitespace-pre-wrap">
                      {JSON.stringify(selectedJob.input_files, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {selectedJob.output_files && (
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Output Files</label>
                  <div className="mt-1 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                    <pre className="text-xs text-gray-900 dark:text-gray-100 whitespace-pre-wrap">
                      {JSON.stringify(selectedJob.output_files, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {selectedJob.parameters && (
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Parameters</label>
                  <div className="mt-1 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                    <pre className="text-xs text-gray-900 dark:text-gray-100 whitespace-pre-wrap">
                      {JSON.stringify(selectedJob.parameters, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {selectedJob.error_message && (
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Error Message</label>
                  <div className="mt-1 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
                    <p className="text-sm text-red-700 dark:text-red-400">{selectedJob.error_message}</p>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  onClick={() => setShowJobModal(false)}
                  className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
                >
                  Close
                </button>
                <button
                  onClick={() => handleDeleteJob(selectedJob)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  Delete Job
                </button>
                {selectedJob.status === 'completed' && selectedJob.output_files && selectedJob.output_files.length > 0 && (
                  <button
                    onClick={() => handleDownloadJob(selectedJob)}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Download
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* File Details Modal */}
      {showFileModal && selectedFile && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">File Details</h3>
              <button
                onClick={() => setShowFileModal(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">File Name</label>
                  <p className="text-sm font-medium">{selectedFile.file_name}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">File Size</label>
                  <p className="text-sm">{formatFileSize(selectedFile.file_size)}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">MIME Type</label>
                  <p className="text-sm">{selectedFile.mime_type}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Tool Used</label>
                  <p className="text-sm">{selectedFile.tool_used}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Status</label>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    selectedFile.conversion_status === 'completed' 
                      ? 'bg-green-100 text-green-700' 
                      : selectedFile.conversion_status === 'failed'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-yellow-100 text-yellow-700'
                  }`}>
                    {selectedFile.conversion_status}
                  </span>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Created</label>
                  <p className="text-sm">{new Date(selectedFile.created_at).toLocaleString()}</p>
                </div>
              </div>
              
              <div>
                <label className="text-sm font-medium text-gray-600 dark:text-gray-400">File Path</label>
                <p className="text-sm bg-gray-50 dark:bg-gray-700 p-2 rounded font-mono text-xs break-all">
                  {selectedFile.file_path}
                </p>
              </div>
              
              {selectedFile.download_url && (
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Download URL</label>
                  <p className="text-sm bg-gray-50 dark:bg-gray-700 p-2 rounded font-mono text-xs break-all">
                    {selectedFile.download_url}
                  </p>
                </div>
              )}
              
              {selectedFile.expires_at && (
                <div>
                  <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Expires</label>
                  <p className="text-sm">{new Date(selectedFile.expires_at).toLocaleString()}</p>
                </div>
              )}
            </div>
            
            <div className="flex items-center gap-2 mt-6 pt-4 border-t">
              <button
                onClick={() => handleDownloadFile(selectedFile)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Download className="h-4 w-4" />
                Download File
              </button>
              <button
                onClick={() => handleDeleteFile(selectedFile)}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                Delete File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
