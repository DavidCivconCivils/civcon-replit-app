
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import format from 'date-fns/format';
import parse from 'date-fns/parse';
import startOfWeek from 'date-fns/startOfWeek';
import getDay from 'date-fns/getDay';
import enUS from 'date-fns/locale/en-US';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { 
  Search, 
  Plus, 
  Calendar as CalendarIcon, 
  Table as TableIcon, 
  Filter,
  Settings,
  MapPin,
  Wrench,
  FileText,
  Clock,
  DollarSign,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Move,
  Download
} from 'lucide-react';

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales: {
    'en-US': enUS,
  },
});

interface PlantEquipment {
  id: string;
  plantId: string;
  type: string;
  make: string;
  model: string;
  supplier: string;
  currentProject: string;
  currentSite: string;
  status: 'on-hire' | 'available' | 'maintenance' | 'off-hire-pending' | 'storage';
  hiredOn: string;
  expectedOffHire: string;
  dailyRate: number;
  currentProjectCost: number;
  nextServiceDue: string;
  poCount: number;
  engineHours?: number;
  gpsLocation?: string;
}

interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: PlantEquipment;
}

const mockPlantData: PlantEquipment[] = [
  {
    id: '1',
    plantId: 'CAT320-001',
    type: 'Excavator',
    make: 'Caterpillar',
    model: '320 Next Gen',
    supplier: 'Plant Hire UK',
    currentProject: 'Santander House Waterproofing',
    currentSite: 'Site A',
    status: 'on-hire',
    hiredOn: '2025-06-01',
    expectedOffHire: '2025-07-15',
    dailyRate: 450,
    currentProjectCost: 11250,
    nextServiceDue: '2025-07-01',
    poCount: 3,
    engineHours: 1250,
    gpsLocation: 'Leeds, UK'
  },
  {
    id: '2',
    plantId: 'JCB-003',
    type: 'Telehandler',
    make: 'JCB',
    model: '540-200',
    supplier: 'Owned',
    currentProject: '85 Churchbalk Lane',
    currentSite: 'Main Site',
    status: 'on-hire',
    hiredOn: '2025-06-10',
    expectedOffHire: '2025-06-30',
    dailyRate: 280,
    currentProjectCost: 4200,
    nextServiceDue: '2025-08-15',
    poCount: 1,
    engineHours: 890
  },
  {
    id: '3',
    plantId: 'GEN-015',
    type: 'Generator',
    make: 'Cummins',
    model: 'C150D5',
    supplier: 'Power Solutions Ltd',
    currentProject: '',
    currentSite: '',
    status: 'available',
    hiredOn: '',
    expectedOffHire: '',
    dailyRate: 95,
    currentProjectCost: 0,
    nextServiceDue: '2025-06-28',
    poCount: 0,
    engineHours: 2100
  }
];

export default function PlantEquipmentTracker() {
  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedPlant, setSelectedPlant] = useState<PlantEquipment | null>(null);
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);

  // Mock data - in real app, this would be from your API
  const plantData = mockPlantData;

  // Filter and search logic
  const filteredPlantData = useMemo(() => {
    return plantData.filter(plant => {
      const matchesSearch = 
        plant.plantId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        plant.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
        plant.supplier.toLowerCase().includes(searchTerm.toLowerCase()) ||
        plant.currentProject.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesFilter = statusFilter === 'all' || plant.status === statusFilter;
      
      return matchesSearch && matchesFilter;
    });
  }, [plantData, searchTerm, statusFilter]);

  // Quick stats calculations
  const stats = useMemo(() => {
    const totalActive = plantData.length;
    const onHire = plantData.filter(p => p.status === 'on-hire').length;
    const available = plantData.filter(p => p.status === 'available').length;
    const totalMonthlySpend = plantData.reduce((sum, p) => sum + p.currentProjectCost, 0);
    
    return { totalActive, onHire, available, totalMonthlySpend };
  }, [plantData]);

  // Calendar events
  const calendarEvents: CalendarEvent[] = useMemo(() => {
    return plantData
      .filter(plant => plant.hiredOn && plant.expectedOffHire)
      .map(plant => ({
        id: plant.id,
        title: `${plant.plantId} - ${plant.currentProject}`,
        start: new Date(plant.hiredOn),
        end: new Date(plant.expectedOffHire),
        resource: plant
      }));
  }, [plantData]);

  const getStatusBadge = (status: PlantEquipment['status']) => {
    const variants = {
      'on-hire': 'bg-success-custom text-white',
      'available': 'bg-primary-custom text-white',
      'maintenance': 'bg-warning-custom text-black',
      'off-hire-pending': 'bg-secondary-custom text-white',
      'storage': 'bg-neutral text-white'
    };
    return <Badge className={variants[status]}>{status.replace('-', ' ').toUpperCase()}</Badge>;
  };

  const getServiceDueColor = (dueDate: string) => {
    const today = new Date();
    const due = new Date(dueDate);
    const daysUntilDue = Math.ceil((due.getTime() - today.getTime()) / (1000 * 3600 * 24));
    
    if (daysUntilDue < 0) return 'text-danger-custom';
    if (daysUntilDue <= 7) return 'text-warning-custom';
    return 'text-success-custom';
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: 'GBP'
    }).format(amount);
  };

  const handleMovePlant = (plant: PlantEquipment) => {
    setSelectedPlant(plant);
    setShowMoveDialog(true);
  };

  return (
    <div className="p-6 space-y-6 bg-neutral min-h-screen">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-custom">Plant & Equipment Tracker</h1>
        <Button onClick={() => setShowAddDialog(true)} className="bg-primary-custom hover:bg-primary-custom/90">
          <Plus className="mr-2 h-4 w-4" />
          Add New Plant
        </Button>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-bg-light border-border-custom">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-text-muted">Total Active Plants</p>
                <p className="text-2xl font-bold text-custom">{stats.totalActive}</p>
              </div>
              <Settings className="h-8 w-8 text-primary-custom" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-bg-light border-border-custom">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-text-muted">Plants On-Hire</p>
                <p className="text-2xl font-bold text-success-custom">{stats.onHire}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-success-custom" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-bg-light border-border-custom">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-text-muted">Plants Available</p>
                <p className="text-2xl font-bold text-primary-custom">{stats.available}</p>
              </div>
              <Clock className="h-8 w-8 text-primary-custom" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-bg-light border-border-custom">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-text-muted">Monthly Plant Spend</p>
                <p className="text-2xl font-bold text-custom">{formatCurrency(stats.totalMonthlySpend)}</p>
              </div>
              <DollarSign className="h-8 w-8 text-secondary-custom" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Controls Bar */}
      <Card className="bg-bg-light border-border-custom">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="flex gap-4 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-text-muted" />
                <Input
                  placeholder="Search by Plant ID, Type, Supplier, Project..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-bg border-border-custom text-custom"
                />
              </div>
              
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48 bg-bg border-border-custom text-custom">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent className="bg-bg-light border-border-custom">
                  <SelectItem value="all">All Plants</SelectItem>
                  <SelectItem value="on-hire">On Hire</SelectItem>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="maintenance">In Maintenance</SelectItem>
                  <SelectItem value="off-hire-pending">Off-Hire Soon</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex gap-2">
              <Button
                variant={viewMode === 'table' ? 'default' : 'outline'}
                onClick={() => setViewMode('table')}
                className={viewMode === 'table' ? 'bg-primary-custom hover:bg-primary-custom/90' : 'border-border-custom text-custom hover:bg-bg-light'}
              >
                <TableIcon className="mr-2 h-4 w-4" />
                Table View
              </Button>
              <Button
                variant={viewMode === 'calendar' ? 'default' : 'outline'}
                onClick={() => setViewMode('calendar')}
                className={viewMode === 'calendar' ? 'bg-primary-custom hover:bg-primary-custom/90' : 'border-border-custom text-custom hover:bg-bg-light'}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                Calendar View
              </Button>
              <Button variant="outline" className="border-border-custom text-custom hover:bg-bg-light">
                <Download className="mr-2 h-4 w-4" />
                Export
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content */}
      {viewMode === 'table' ? (
        <Card className="bg-bg-light border-border-custom">
          <CardHeader>
            <CardTitle className="text-custom">Plant Equipment Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border-custom">
                    <TableHead className="text-text-muted">Plant ID</TableHead>
                    <TableHead className="text-text-muted">Type</TableHead>
                    <TableHead className="text-text-muted">Make/Model</TableHead>
                    <TableHead className="text-text-muted">Supplier</TableHead>
                    <TableHead className="text-text-muted">Current Project</TableHead>
                    <TableHead className="text-text-muted">Status</TableHead>
                    <TableHead className="text-text-muted">Daily Rate</TableHead>
                    <TableHead className="text-text-muted">Project Cost</TableHead>
                    <TableHead className="text-text-muted">Next Service</TableHead>
                    <TableHead className="text-text-muted">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPlantData.map((plant) => (
                    <TableRow key={plant.id} className="border-border-custom hover:bg-bg">
                      <TableCell className="font-medium text-custom">{plant.plantId}</TableCell>
                      <TableCell className="text-custom">{plant.type}</TableCell>
                      <TableCell className="text-custom">{plant.make} {plant.model}</TableCell>
                      <TableCell className="text-custom">{plant.supplier}</TableCell>
                      <TableCell className="text-custom">
                        {plant.currentProject ? `${plant.currentProject} - ${plant.currentSite}` : 'Unassigned'}
                      </TableCell>
                      <TableCell>{getStatusBadge(plant.status)}</TableCell>
                      <TableCell className="text-custom">{formatCurrency(plant.dailyRate)}</TableCell>
                      <TableCell className="text-custom">{formatCurrency(plant.currentProjectCost)}</TableCell>
                      <TableCell className={getServiceDueColor(plant.nextServiceDue)}>
                        {plant.nextServiceDue}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelectedPlant(plant)}
                            className="text-primary-custom hover:bg-primary-custom/10"
                          >
                            <FileText className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleMovePlant(plant)}
                            className="text-secondary-custom hover:bg-secondary-custom/10"
                          >
                            <Move className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-warning-custom hover:bg-warning-custom/10"
                          >
                            <Wrench className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-bg-light border-border-custom">
          <CardHeader>
            <CardTitle className="text-custom">Plant Allocation Calendar</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-96">
              <Calendar
                localizer={localizer}
                events={calendarEvents}
                startAccessor="start"
                endAccessor="end"
                style={{ height: '100%' }}
                eventPropGetter={(event) => ({
                  style: {
                    backgroundColor: event.resource.status === 'on-hire' ? 'var(--success)' : 'var(--primary-custom)',
                    borderColor: event.resource.status === 'on-hire' ? 'var(--success)' : 'var(--primary-custom)',
                    color: 'white'
                  }
                })}
                onSelectEvent={(event) => setSelectedPlant(event.resource)}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Plant Details Side Panel */}
      {selectedPlant && (
        <Dialog open={!!selectedPlant} onOpenChange={() => setSelectedPlant(null)}>
          <DialogContent className="max-w-2xl bg-bg-light border-border-custom">
            <DialogHeader>
              <DialogTitle className="text-custom">
                Plant Details - {selectedPlant.plantId}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-6">
              {/* Overview */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-text-muted">Type</Label>
                  <p className="font-medium text-custom">{selectedPlant.type}</p>
                </div>
                <div>
                  <Label className="text-text-muted">Make/Model</Label>
                  <p className="font-medium text-custom">{selectedPlant.make} {selectedPlant.model}</p>
                </div>
                <div>
                  <Label className="text-text-muted">Supplier</Label>
                  <p className="font-medium text-custom">{selectedPlant.supplier}</p>
                </div>
                <div>
                  <Label className="text-text-muted">Current Project</Label>
                  <p className="font-medium text-custom">{selectedPlant.currentProject || 'Unassigned'}</p>
                </div>
                <div>
                  <Label className="text-text-muted">Status</Label>
                  <div className="mt-1">{getStatusBadge(selectedPlant.status)}</div>
                </div>
                <div>
                  <Label className="text-text-muted">Daily Rate</Label>
                  <p className="font-medium text-custom">{formatCurrency(selectedPlant.dailyRate)}</p>
                </div>
              </div>

              {/* Financial Summary */}
              <Card className="bg-bg border-border-muted">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm text-custom">Financial Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-text-muted">Current Project Cost:</span>
                    <span className="font-medium text-custom">{formatCurrency(selectedPlant.currentProjectCost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">Associated POs:</span>
                    <span className="font-medium text-primary-custom">{selectedPlant.poCount}</span>
                  </div>
                  {selectedPlant.engineHours && (
                    <div className="flex justify-between">
                      <span className="text-text-muted">Engine Hours:</span>
                      <span className="font-medium text-custom">{selectedPlant.engineHours.toLocaleString()}</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Quick Actions */}
              <div className="flex gap-2 pt-4">
                <Button 
                  onClick={() => handleMovePlant(selectedPlant)}
                  className="bg-secondary-custom hover:bg-secondary-custom/90"
                >
                  <Move className="mr-2 h-4 w-4" />
                  Move Plant
                </Button>
                <Button variant="outline" className="border-border-custom text-custom hover:bg-bg">
                  <Wrench className="mr-2 h-4 w-4" />
                  Record Service
                </Button>
                <Button variant="outline" className="border-border-custom text-custom hover:bg-bg">
                  <XCircle className="mr-2 h-4 w-4" />
                  Off-Hire
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Move Plant Dialog */}
      <Dialog open={showMoveDialog} onOpenChange={setShowMoveDialog}>
        <DialogContent className="bg-bg-light border-border-custom">
          <DialogHeader>
            <DialogTitle className="text-custom">Move Plant Equipment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-text-muted">Select New Project</Label>
              <Select>
                <SelectTrigger className="bg-bg border-border-custom text-custom">
                  <SelectValue placeholder="Choose project" />
                </SelectTrigger>
                <SelectContent className="bg-bg-light border-border-custom">
                  <SelectItem value="project1">Santander House Waterproofing</SelectItem>
                  <SelectItem value="project2">85 Churchbalk Lane</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-text-muted">Movement Date</Label>
              <Input type="date" className="bg-bg border-border-custom text-custom" />
            </div>
            <div>
              <Label className="text-text-muted">Reason for Movement</Label>
              <Textarea 
                placeholder="Enter reason for moving this plant..."
                className="bg-bg border-border-custom text-custom"
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowMoveDialog(false)} className="border-border-custom text-custom hover:bg-bg">
                Cancel
              </Button>
              <Button className="bg-primary-custom hover:bg-primary-custom/90">
                Move Plant
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
