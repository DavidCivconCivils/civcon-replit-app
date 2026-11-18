import { format, parseISO } from "date-fns";
import { X, Fuel, Gauge, Palette, Settings, CheckCircle2, XCircle, AlertCircle, Clock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { Vehicle } from "@shared/schema";
import type { VehicleMotData } from "./fleetTypes";
import { VehicleTrackingPanel } from "./VehicleTrackingPanel";

interface VehicleDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  motData: VehicleMotData | null;
  isLoading: boolean;
}

export function VehicleDetailDrawer({ isOpen, onClose, vehicle, motData, isLoading }: VehicleDetailDrawerProps) {
  if (!vehicle) return null;

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '-';
    try {
      // Handle both DD.MM.YYYY and YYYY-MM-DD formats
      if (dateStr.includes('.')) {
        const parts = dateStr.split('.');
        return `${parts[0]} ${getMonthName(parseInt(parts[1]))} ${parts[2]}`;
      }
      const date = parseISO(dateStr);
      return format(date, 'd MMM yyyy');
    } catch {
      return dateStr;
    }
  };

  const getMonthName = (month: number) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[month - 1] || '';
  };

  const formatMileage = (mileage: number | string | null | undefined) => {
    if (!mileage) return '-';
    const numMileage = typeof mileage === 'string' ? parseInt(mileage, 10) : mileage;
    if (isNaN(numMileage)) return '-';
    return numMileage.toLocaleString() + ' mi';
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
        data-testid="drawer-backdrop"
      />
      
      {/* Drawer Panel */}
      <div 
        className={`fixed right-0 top-0 h-screen w-full sm:w-[500px] bg-white dark:bg-muted shadow-xl z-50 transform transition-transform duration-300 ease-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
        data-testid="vehicle-detail-drawer"
      >
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-muted border-b px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Badge 
              className="font-mono text-lg bg-yellow-400 text-black px-4 py-2 tracking-wider"
              data-testid="drawer-registration-badge"
            >
              {vehicle.registration}
            </Badge>
            <div>
              <h2 className="font-semibold text-lg">{motData?.make || vehicle.make}</h2>
              <p className="text-muted-foreground text-sm">{motData?.model || vehicle.model}</p>
            </div>
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={onClose}
            data-testid="button-close-drawer"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto h-[calc(100vh-80px)] px-6 py-4">
          <>
            <VehicleTrackingPanel vehicle={vehicle} />
            {/* Key Stats Grid - Shows immediately with basic vehicle data */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                      <Gauge className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Current Mileage</p>
                      <p className="font-semibold text-lg" data-testid="text-mileage">
                        {formatMileage(motData?.latestMileage)}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                      <Fuel className="h-5 w-5 text-green-600 dark:text-green-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Fuel Type</p>
                      <p className="font-semibold text-lg capitalize" data-testid="text-fuel-type">
                        {motData?.fuelType || '-'}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
                      <Settings className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Engine Size</p>
                      <p className="font-semibold text-lg" data-testid="text-engine-size">
                        {motData?.engineSize ? `${motData.engineSize} cc` : '-'}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-pink-100 dark:bg-pink-900 rounded-lg">
                      <Palette className="h-5 w-5 text-pink-600 dark:text-pink-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Colour</p>
                      <p className="font-semibold text-lg capitalize" data-testid="text-colour">
                        {motData?.colour || '-'}
                      </p>
                    </div>
                  </div>
                </Card>
              </div>

              {/* MOT History Section */}
              <div className="mb-6">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <Clock className="h-5 w-5 text-muted-foreground" />
                  MOT History
                  {isLoading && (
                    <span className="text-xs font-normal text-muted-foreground ml-2">Loading...</span>
                  )}
                </h3>

                {isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-24 w-full" />
                    <Skeleton className="h-24 w-full" />
                  </div>
                ) : !motData?.motTests || motData.motTests.length === 0 ? (
                  <Card className="p-6 text-center">
                    <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-muted-foreground">No MOT history available</p>
                    <p className="text-sm text-muted-foreground mt-1">MOT data will appear after a successful lookup</p>
                  </Card>
                ) : (
                  <div className="relative">
                    {/* Timeline line */}
                    <div className="absolute left-[6px] top-4 bottom-4 w-0.5 bg-muted dark:bg-muted" />
                    
                    <div className="space-y-4">
                      {motData.motTests.map((test, index) => (
                        <div key={test.motTestNumber || index} className="relative pl-8" data-testid={`mot-test-${index}`}>
                          {/* Timeline dot */}
                          <div className={`absolute left-0 top-2 w-3 h-3 rounded-full border-2 border-white dark:border-border ${
                            test.testResult === 'PASSED' ? 'bg-green-500' : 'bg-red-500'
                          }`} />
                          
                          <Card className="p-4">
                            <div className="flex items-start justify-between mb-2">
                              <div>
                                <p className="font-medium text-sm text-muted-foreground">
                                  {formatDate(test.completedDate)}
                                </p>
                                {test.odometerValue && (
                                  <p className="text-xs text-muted-foreground">
                                    {formatMileage(test.odometerValue)}
                                  </p>
                                )}
                              </div>
                              <Badge 
                                className={`${
                                  test.testResult === 'PASSED' 
                                    ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' 
                                    : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
                                }`}
                                data-testid={`badge-result-${index}`}
                              >
                                {test.testResult === 'PASSED' ? (
                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                ) : (
                                  <XCircle className="h-3 w-3 mr-1" />
                                )}
                                {test.testResult}
                              </Badge>
                            </div>

                            {/* Advisories and Defects */}
                            {test.rfrAndComments && test.rfrAndComments.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-border dark:border-border">
                                <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
                                  {test.testResult === 'PASSED' ? 'Advisories' : 'Defects & Advisories'}
                                </p>
                                <ul className="space-y-1">
                                  {test.rfrAndComments.map((item, itemIndex) => (
                                    <li 
                                      key={itemIndex} 
                                      className={`text-xs italic ${
                                        item.dangerous 
                                          ? 'text-red-600 dark:text-red-400' 
                                          : item.type === 'FAIL' || item.type === 'MAJOR' || item.type === 'DANGEROUS'
                                            ? 'text-red-600 dark:text-red-400'
                                            : 'text-muted-foreground dark:text-muted-foreground'
                                      }`}
                                      data-testid={`advisory-${index}-${itemIndex}`}
                                    >
                                      {item.dangerous && <span className="font-semibold">[DANGEROUS] </span>}
                                      {item.type && item.type !== 'ADVISORY' && <span className="font-semibold">[{item.type}] </span>}
                                      {item.text}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </Card>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
        </div>
      </div>
    </>
  );
}
