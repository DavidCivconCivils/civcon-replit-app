import { format } from 'date-fns';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Plus, BookOpen } from 'lucide-react';

const changeLogSchema = z.object({
  version: z.string().min(1, 'Version is required'),
  type: z.enum(['feature', 'improvement', 'bugfix', 'security']),
  title: z.string().min(1, 'Title is required').max(255),
  description: z.string().min(1, 'Description is required'),
  howToUse: z.string().optional(),
  impact: z.enum(['low', 'medium', 'high']),
  affectedRoles: z.array(z.string()).min(1, 'At least one role must be selected'),
  releaseDate: z.string().min(1, 'Release date is required'),
  isVisible: z.boolean().default(true),
});

type ChangeLogForm = z.infer<typeof changeLogSchema>;

interface ChangeLogAdminFormProps {
  onSuccess?: () => void;
}

export default function ChangeLogAdminForm({ onSuccess }: ChangeLogAdminFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<ChangeLogForm>({
    resolver: zodResolver(changeLogSchema),
    defaultValues: {
      version: '',
      type: 'feature',
      title: '',
      description: '',
      howToUse: '',
      impact: 'low',
      affectedRoles: ['admin', 'finance', 'contracts_manager', 'requester'],
      releaseDate: format(new Date(), 'yyyy-MM-dd'),
      isVisible: true,
    },
  });

  const createChangeLogMutation = useMutation({
    mutationFn: async (data: ChangeLogForm & { emailToUsers?: boolean }) => {
      const response = await fetch('/api/change-logs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...data,
          affectedRoles: data.affectedRoles,
        }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to create change log');
      }
      return response.json();
    },
    onSuccess: (result, variables) => {
      toast({
        title: 'Success',
        description: 'Change log entry created successfully',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs'] });
      
      // If user wants to email users, send the email after creating
      if (variables.emailToUsers && result.changeLog?.id) {
        emailChangeLogMutation.mutate(result.changeLog.id);
      }
      
      form.reset();
      setIsOpen(false);
      onSuccess?.();
    },
    onError: (error) => {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to create change log',
        variant: 'destructive',
      });
    },
  });

  const emailChangeLogMutation = useMutation({
    mutationFn: async (changeLogId: number) => {
      const response = await fetch(`/api/change-logs/${changeLogId}/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to email change log');
      }
      return response.json();
    },
    onSuccess: (result) => {
      toast({
        title: 'Email Sent',
        description: result.message || 'Change log emailed to users successfully',
      });
    },
    onError: (error) => {
      toast({
        title: 'Email Error',
        description: error instanceof Error ? error.message : 'Failed to email change log',
        variant: 'destructive',
      });
    },
  });

  const emailAllChangeLogsMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/change-logs/email-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to email change logs summary');
      }
      return response.json();
    },
    onSuccess: (result) => {
      toast({
        title: 'Summary Emailed',
        description: result.message || 'Change logs summary emailed to all users successfully',
      });
    },
    onError: (error) => {
      toast({
        title: 'Email Error',
        description: error instanceof Error ? error.message : 'Failed to email change logs summary',
        variant: 'destructive',
      });
    },
  });

  const onSubmit = (data: ChangeLogForm) => {
    createChangeLogMutation.mutate({ ...data, emailToUsers: false });
  };

  const onSubmitAndEmail = (data: ChangeLogForm) => {
    createChangeLogMutation.mutate({ ...data, emailToUsers: true });
  };

  if (!isOpen) {
    return (
      <div className="flex flex-col sm:flex-row gap-2">
        <Button onClick={() => setIsOpen(true)} className="gap-2" data-testid="button-add-changelog">
          <Plus className="h-4 w-4" />
          <span className="sm:hidden">Add Entry</span>
          <span className="hidden sm:inline">Add Change Log Entry</span>
        </Button>
        <Button 
          onClick={() => emailAllChangeLogsMutation.mutate()} 
          variant="outline" 
          className="gap-2"
          disabled={emailAllChangeLogsMutation.isPending}
          data-testid="button-email-all-changes"
        >
          {emailAllChangeLogsMutation.isPending ? (
            <>Sending...</>
          ) : (
            <>
              📧 <span className="sm:hidden">Email All</span><span className="hidden sm:inline">Email All Changes</span>
            </>
          )}
        </Button>
      </div>
    );
  }

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="h-5 w-5" />
          Create Change Log Entry
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="version"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Version</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., v2.5.0, 2025.01.15" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select change type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="feature">New Feature</SelectItem>
                        <SelectItem value="improvement">Improvement</SelectItem>
                        <SelectItem value="bugfix">Bug Fix</SelectItem>
                        <SelectItem value="security">Security Update</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input placeholder="Brief title of the change" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Detailed explanation of the change"
                      className="min-h-[100px]"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="howToUse"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>How to Use (Optional)</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Instructions on how to use this new feature or change"
                      className="min-h-[80px]"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="impact"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Impact Level</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select impact level" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="low">Low Impact</SelectItem>
                        <SelectItem value="medium">Medium Impact</SelectItem>
                        <SelectItem value="high">High Impact</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="releaseDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Release Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="affectedRoles"
              render={() => (
                <FormItem>
                  <FormLabel>Affected User Roles</FormLabel>
                  <div className="flex flex-wrap gap-4">
                    {['admin', 'finance', 'contracts_manager', 'requester'].map((role) => (
                      <FormField
                        key={role}
                        control={form.control}
                        name="affectedRoles"
                        render={({ field }) => {
                          return (
                            <FormItem
                              key={role}
                              className="flex flex-row items-start space-x-3 space-y-0"
                            >
                              <FormControl>
                                <Checkbox
                                  checked={field.value?.includes(role)}
                                  onCheckedChange={(checked) => {
                                    return checked
                                      ? field.onChange([...field.value, role])
                                      : field.onChange(
                                          field.value?.filter(
                                            (value) => value !== role
                                          )
                                        )
                                  }}
                                />
                              </FormControl>
                              <FormLabel className="font-normal capitalize">
                                {role}
                              </FormLabel>
                            </FormItem>
                          )
                        }}
                      />
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="isVisible"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel>
                      Visible to Users
                    </FormLabel>
                    <p className="text-sm text-muted-foreground">
                      Uncheck to hide this change log entry from users
                    </p>
                  </div>
                </FormItem>
              )}
            />

            <div className="flex gap-2 pt-4">
              <Button 
                type="submit" 
                disabled={createChangeLogMutation.isPending || emailChangeLogMutation.isPending}
              >
                {createChangeLogMutation.isPending ? 'Creating...' : 'Create Change Log'}
              </Button>
              <Button 
                type="button" 
                onClick={() => form.handleSubmit(onSubmitAndEmail)()} 
                disabled={createChangeLogMutation.isPending || emailChangeLogMutation.isPending}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {(createChangeLogMutation.isPending || emailChangeLogMutation.isPending) ? 'Processing...' : '📧 Create & Email Users'}
              </Button>
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsOpen(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}