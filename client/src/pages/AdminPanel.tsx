import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocation } from 'wouter';
import { Settings, BookOpen, Users, Shield, Database } from 'lucide-react';
import ChangeLogAdminForm from '@/components/dashboard/ChangeLogAdminForm';
import ChangeLogSection from '@/components/dashboard/ChangeLogSection';

export default function AdminPanel() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('change-logs');
  const [, setLocation] = useLocation();

  // Redirect non-admin users
  if (!user || user.role !== 'admin') {
    setLocation('/dashboard');
    return <div>Redirecting...</div>;
  }

  return (
    <div className="space-y-6 container-responsive">
      <div className="flex items-center gap-3">
        <Settings className="h-6 w-6" />
        <div>
          <h1>Admin Panel</h1>
          <p className="text-sm text-muted-foreground">
            System administration and configuration
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="change-logs" className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            Change Logs
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            Users
          </TabsTrigger>
          <TabsTrigger value="security" className="flex items-center gap-2">
            <Shield className="h-4 w-4" />
            Security
          </TabsTrigger>
          <TabsTrigger value="system" className="flex items-center gap-2">
            <Database className="h-4 w-4" />
            System
          </TabsTrigger>
        </TabsList>

        <TabsContent value="change-logs" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Create New Change Log */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  Create System Update
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ChangeLogAdminForm onSuccess={() => {
                  // Could refresh the list or show success message
                }} />
              </CardContent>
            </Card>

            {/* Recent Change Logs Preview */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Updates Preview</CardTitle>
                <p className="text-sm text-muted-foreground">
                  This is how users see system updates on their dashboard
                </p>
              </CardHeader>
              <CardContent>
                <ChangeLogSection />
              </CardContent>
            </Card>
          </div>

          {/* Change Log Management Tips */}
          <Card>
            <CardHeader>
              <CardTitle>Change Log Management Guide</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <h4 className="font-semibold">Change Types</h4>
                  <ul className="text-sm space-y-1 text-muted-foreground">
                    <li><strong>Feature:</strong> New functionality or capabilities</li>
                    <li><strong>Improvement:</strong> Enhanced existing features</li>
                    <li><strong>Bug Fix:</strong> Resolved issues or problems</li>
                    <li><strong>Security:</strong> Security updates and fixes</li>
                  </ul>
                </div>
                <div className="space-y-2">
                  <h4 className="font-semibold">Impact Levels</h4>
                  <ul className="text-sm space-y-1 text-muted-foreground">
                    <li><strong>High:</strong> Major changes affecting workflows</li>
                    <li><strong>Medium:</strong> Noticeable improvements or changes</li>
                    <li><strong>Low:</strong> Minor updates or behind-the-scenes changes</li>
                  </ul>
                </div>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-semibold text-blue-900 mb-2">Best Practices</h4>
                <ul className="text-sm text-blue-800 space-y-1">
                  <li>• Write clear, non-technical descriptions that all users can understand</li>
                  <li>• Include step-by-step instructions for new features in "How to Use"</li>
                  <li>• Use version numbers consistently (e.g., v2.1.0 or YYYY.MM.DD format)</li>
                  <li>• Set appropriate impact levels and affected user roles</li>
                  <li>• Release date should match when the change actually goes live</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>User Management</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">User management features will be implemented here.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Security Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Security configuration options will be implemented here.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>System Information</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">System monitoring and configuration will be implemented here.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}