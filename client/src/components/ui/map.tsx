import { useState, useEffect, useRef } from 'react';
import { MapPin, Navigation, Loader2 } from 'lucide-react';
import { Button } from './button';

interface MapComponentProps {
  onLocationSelect?: (location: { lat: number; lng: number; address?: string }) => void;
  initialLocation?: { lat: number; lng: number };
  height?: string;
  className?: string;
}

export function MapComponent({ 
  onLocationSelect, 
  initialLocation, 
  height = "400px",
  className = ""
}: MapComponentProps) {
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | null>(
    initialLocation || null
  );
  const [isLoading, setIsLoading] = useState(false);
  const mapRef = useRef<HTMLDivElement>(null);

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by this browser.");
      return;
    }

    setIsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        setSelectedLocation(location);

        // Reverse geocode to get address
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${location.lat}&lon=${location.lng}`)
          .then(response => response.json())
          .then(data => {
            onLocationSelect?.({
              ...location,
              address: data.display_name
            });
          })
          .catch(() => {
            onLocationSelect?.(location);
          })
          .finally(() => {
            setIsLoading(false);
          });
      },
      (error) => {
        console.error("Error getting location:", error);
        setIsLoading(false);
        alert("Error getting your location. Please try again.");
      }
    );
  };

  const handleMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    // In a real implementation, this would convert click coordinates to lat/lng
    // For now, we'll simulate selecting Leeds coordinates
    const location = { lat: 53.8008, lng: -1.5491 };
    setSelectedLocation(location);

    // Simulate reverse geocoding
    setTimeout(() => {
      onLocationSelect?.({
        ...location,
        address: "Leeds, West Yorkshire, England, UK"
      });
    }, 500);
  };

  return (
    <div className={`relative ${className}`}>
      <div className="flex gap-2 mb-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={getCurrentLocation}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Navigation className="h-4 w-4 mr-2" />
          )}
          Current Location
        </Button>
      </div>

      <div
        ref={mapRef}
        className="w-full bg-gradient-to-br from-blue-50 to-green-50 rounded-lg border-2 border-dashed border-gray-300 cursor-pointer hover:border-gray-400 transition-colors"
        style={{ height }}
        onClick={handleMapClick}
      >
        <div className="flex items-center justify-center h-full text-center p-8">
          <div>
            <MapPin className="h-16 w-16 mx-auto mb-4 text-blue-500" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              Interactive Map
            </h3>
            <p className="text-gray-600 mb-4">
              Click anywhere to select a location
            </p>
            {selectedLocation && (
              <div className="bg-white rounded-lg p-3 shadow-sm border">
                <p className="text-sm font-medium text-gray-900">Selected Location:</p>
                <p className="text-xs text-gray-600">
                  Lat: {selectedLocation.lat.toFixed(6)}, Lng: {selectedLocation.lng.toFixed(6)}
                </p>
              </div>
            )}
            <p className="text-xs text-gray-400 mt-4">
              For full functionality, integrate with OpenStreetMap or Google Maps
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// Hook for address geocoding
export function useGeocoding() {
  const [isLoading, setIsLoading] = useState(false);

  const geocodeAddress = async (address: string): Promise<{ lat: number; lng: number } | null> => {
    if (!address.trim()) return null;

    setIsLoading(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`
      );
      const data = await response.json();

      if (data && data.length > 0) {
        return {
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon)
        };
      }
      return null;
    } catch (error) {
      console.error('Geocoding error:', error);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const reverseGeocode = async (lat: number, lng: number): Promise<string | null> => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
      );
      const data = await response.json();
      return data.display_name || null;
    } catch (error) {
      console.error('Reverse geocoding error:', error);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  return {
    geocodeAddress,
    reverseGeocode,
    isLoading
  };
}