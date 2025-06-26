
import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import { LatLngExpression, LatLng, Icon } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from './button';
import { Input } from './input';
import { Card, CardContent, CardHeader, CardTitle } from './card';

// Fix for default markers in React Leaflet
const defaultIcon = new Icon({
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

interface MapComponentProps {
  onLocationSelect?: (location: { lat: number; lng: number; address?: string; what3words?: string }) => void;
  initialLocation?: { lat: number; lng: number };
  height?: string;
  className?: string;
}

interface DraggableMarkerProps {
  position: LatLngExpression;
  onLocationChange: (lat: number, lng: number) => void;
}

function DraggableMarker({ position, onLocationChange }: DraggableMarkerProps) {
  const [draggable, setDraggable] = useState(true);
  const markerRef = useRef<any>(null);

  const eventHandlers = {
    dragend() {
      const marker = markerRef.current;
      if (marker != null) {
        const newPosition = marker.getLatLng();
        onLocationChange(newPosition.lat, newPosition.lng);
      }
    },
  };

  return (
    <Marker
      draggable={draggable}
      eventHandlers={eventHandlers}
      position={position}
      ref={markerRef}
      icon={defaultIcon}
    />
  );
}

function MapClickHandler({ onLocationChange }: { onLocationChange: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onLocationChange(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export function MapComponent({ onLocationSelect, initialLocation, height = "400px", className }: MapComponentProps) {
  const [position, setPosition] = useState<LatLngExpression>(
    initialLocation ? [initialLocation.lat, initialLocation.lng] : [53.8008, -1.5491] // Default to Leeds, UK
  );
  const [what3words, setWhat3words] = useState('');
  const [address, setAddress] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const handleLocationChange = async (lat: number, lng: number) => {
    setPosition([lat, lng]);
    
    // Reverse geocoding to get address
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`
      );
      const data = await response.json();
      const newAddress = data.display_name || '';
      setAddress(newAddress);
      
      // Try to get What3Words (free tier has limitations)
      try {
        const w3wResponse = await fetch(
          `https://api.what3words.com/v3/convert-to-3wa?coordinates=${lat},${lng}&key=YOUR_API_KEY&format=json`
        );
        if (w3wResponse.ok) {
          const w3wData = await w3wResponse.json();
          setWhat3words(w3wData.words || '');
        }
      } catch (error) {
        // What3Words API key not configured or limit reached
        setWhat3words('');
      }
      
      if (onLocationSelect) {
        onLocationSelect({
          lat,
          lng,
          address: newAddress,
          what3words: what3words
        });
      }
    } catch (error) {
      console.error('Error getting address:', error);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    try {
      // Check if it's a What3Words address (three words separated by dots)
      const what3wordsPattern = /^\/\/\/[a-zA-Z]+\.[a-zA-Z]+\.[a-zA-Z]+$|^[a-zA-Z]+\.[a-zA-Z]+\.[a-zA-Z]+$/;
      
      if (what3wordsPattern.test(searchQuery)) {
        // Handle What3Words search (requires API key)
        try {
          const cleanQuery = searchQuery.replace(/^\/\/\//, '');
          const response = await fetch(
            `https://api.what3words.com/v3/convert-to-coordinates?words=${cleanQuery}&key=YOUR_API_KEY&format=json`
          );
          if (response.ok) {
            const data = await response.json();
            handleLocationChange(data.coordinates.lat, data.coordinates.lng);
            return;
          }
        } catch (error) {
          console.error('What3Words API error:', error);
        }
      }
      
      // Regular address search using Nominatim (free)
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`
      );
      const data = await response.json();
      
      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        handleLocationChange(lat, lng);
      }
    } catch (error) {
      console.error('Search error:', error);
    }
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Location Selector</CardTitle>
        <div className="flex gap-2">
          <Input
            placeholder="Enter address or what3words (e.g., index.home.raft)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
          />
          <Button onClick={handleSearch}>Search</Button>
        </div>
      </CardHeader>
      <CardContent>
        <div style={{ height }} className="w-full border rounded-lg overflow-hidden mb-4">
          <MapContainer
            center={position}
            zoom={13}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <DraggableMarker
              position={position}
              onLocationChange={handleLocationChange}
            />
            <MapClickHandler onLocationChange={handleLocationChange} />
          </MapContainer>
        </div>
        
        {address && (
          <div className="space-y-2 text-sm">
            <div>
              <strong>Address:</strong> {address}
            </div>
            {what3words && (
              <div>
                <strong>What3Words:</strong> ///{what3words}
              </div>
            )}
            <div className="text-gray-500">
              Click on the map or drag the marker to select a location
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
