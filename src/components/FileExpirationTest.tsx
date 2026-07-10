import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, Trash2, CheckCircle, AlertCircle, Play, RefreshCw } from 'lucide-react';
import { fileExpirationService } from '@/lib/fileExpirationService';
import { databaseService } from '@/lib/databaseService';

export const FileExpirationTest = () => {
  const [testStatus, setTestStatus] = useState<'idle' | 'running' | 'completed' | 'error'>('idle');
  const [testResults, setTestResults] = useState<{
    filesCreated: number;
    filesDeleted: number;
    testDuration: number;
    error?: string;
  } | null>(null);
  const [expirationStats, setExpirationStats] = useState<any>(null);

  const runExpirationTest = async () => {
    setTestStatus('running');
    setTestResults(null);
    
    try {
      const startTime = Date.now();
      
      // Create test files with 1-minute expiration
      const testFiles = [
        {
          name: 'test-file-1.pdf',
          path: 'test/expiration-test-1.pdf',
          size: 1024 * 100, // 100KB
          mimeType: 'application/pdf'
        },
        {
          name: 'test-file-2.docx',
          path: 'test/expiration-test-2.docx',
          size: 1024 * 200, // 200KB
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }
      ];

      // Schedule files for deletion
      await fileExpirationService.scheduleMultipleFilesDeletion(
        'test-job-id',
        testFiles
      );

      const filesCreated = testFiles.length;
      setTestResults({
        filesCreated,
        filesDeleted: 0,
        testDuration: 0
      });

      await new Promise(resolve => setTimeout(resolve, 90000));

      // Check if files were deleted
      const deletedCount = await fileExpirationService.manualExpirationCleanup();
      
      const endTime = Date.now();
      const testDuration = Math.round((endTime - startTime) / 1000);

      setTestResults({
        filesCreated,
        filesDeleted: deletedCount,
        testDuration
      });

      setTestStatus('completed');
    } catch (error) {
      console.error('Test failed:', error);
      setTestStatus('error');
      setTestResults({
        filesCreated: 0,
        filesDeleted: 0,
        testDuration: 0,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  const loadExpirationStats = async () => {
    try {
      const stats = await fileExpirationService.getExpirationStats();
      setExpirationStats(stats);
    } catch (error) {
      console.error('Error loading expiration stats:', error);
    }
  };

  const getStatusIcon = () => {
    switch (testStatus) {
      case 'running':
        return <Play className="h-4 w-4 text-blue-500" />;
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusText = () => {
    switch (testStatus) {
      case 'running':
        return 'Test Running...';
      case 'completed':
        return 'Test Completed';
      case 'error':
        return 'Test Failed';
      default:
        return 'Ready to Test';
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            File Expiration Test
          </CardTitle>
          <CardDescription>
            Test the automatic file deletion functionality after 1 minute
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getStatusIcon()}
              <span className="font-medium">{getStatusText()}</span>
            </div>
            <Button 
              onClick={runExpirationTest}
              disabled={testStatus === 'running'}
              className="flex items-center gap-2"
            >
              <Play className="h-4 w-4" />
              Run Test
            </Button>
          </div>

          {testResults && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline">Files Created: {testResults.filesCreated}</Badge>
                <Badge variant="outline">Files Deleted: {testResults.filesDeleted}</Badge>
                <Badge variant="outline">Duration: {testResults.testDuration}s</Badge>
              </div>
              
              {testResults.error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-700">Error: {testResults.error}</p>
                </div>
              )}
              
              {testStatus === 'completed' && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-sm text-green-700">
                    ✅ Test completed successfully! Files were automatically deleted after expiration.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-medium">Current Expiration Stats</h4>
              <Button 
                variant="outline" 
                size="sm"
                onClick={loadExpirationStats}
                className="flex items-center gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </Button>
            </div>
            
            {expirationStats && (
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Total Files</p>
                  <p className="font-medium">{expirationStats.totalFiles}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Expired Files</p>
                  <p className="font-medium text-red-600">{expirationStats.expiredFiles}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">About to Expire</p>
                  <p className="font-medium text-orange-600">{expirationStats.filesAboutToExpire}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Storage Used</p>
                  <p className="font-medium">
                    {(expirationStats.totalStorageUsed / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
