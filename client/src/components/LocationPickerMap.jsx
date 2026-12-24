import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, ExternalLink, MapPin } from 'lucide-react';

const markerIcon = L.divIcon({
  className: 'custom-bakery-pin',
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#3B2318;border:3px solid #C89B3C;transform:rotate(-45deg);box-shadow:0 4px 10px rgba(0,0,0,0.35);"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28]
});

export default function LocationPickerMap({
  latitude,
  longitude,
  defaultCenter = [12.9716, 77.5946],
  onChange
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  const initialLat = latitude ?? defaultCenter[0];
  const initialLng = longitude ?? defaultCenter[1];

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([initialLat, initialLng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const marker = L.marker([initialLat, initialLng], {
      draggable: true,
      icon: markerIcon
    }).addTo(map);

    const emitCoords = (lat, lng) => {
      const rLat = Number(lat.toFixed(6));
      const rLng = Number(lng.toFixed(6));
      onChange?.({
        latitude: rLat,
        longitude: rLng,
        googleMapsLink: `https://www.google.com/maps/search/?api=1&query=${rLat},${rLng}`
      });
    };

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      emitCoords(pos.lat, pos.lng);
    });

    map.on('click', (e) => {
      marker.setLatLng(e.latlng);
      emitCoords(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current && markerRef.current && latitude !== null && longitude !== null) {
      const cur = markerRef.current.getLatLng();
      if (Math.abs(cur.lat - latitude) > 0.0001 || Math.abs(cur.lng - longitude) > 0.0001) {
        markerRef.current.setLatLng([latitude, longitude]);
        mapRef.current.setView([latitude, longitude], 15);
      }
    }
  }, [latitude, longitude]);

  const handleUseMyLocation = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const rLat = Number(pos.coords.latitude.toFixed(6));
        const rLng = Number(pos.coords.longitude.toFixed(6));
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([rLat, rLng]);
          mapRef.current.setView([rLat, rLng], 16);
        }
        onChange?.({
          latitude: rLat,
          longitude: rLng,
          googleMapsLink: `https://www.google.com/maps/search/?api=1&query=${rLat},${rLng}`
        });
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === 1
            ? 'Location permission denied. You can click or drag the pin on the map instead.'
            : 'Unable to fetch your current location. Please drop a pin manually on the map.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 10 }}>
        <button
          type="button"
          className="btn btn-blush btn-sm"
          onClick={handleUseMyLocation}
          disabled={locating}
        >
          <Crosshair size={15} />
          {locating ? 'Locating…' : 'Use My Current Location'}
        </button>

        {latitude !== null && longitude !== null && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`}
            target="_blank"
            rel="noreferrer"
            className="badge badge-gold"
            style={{ padding: '6px 12px' }}
          >
            <MapPin size={12} />
            {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)}
            <ExternalLink size={11} />
          </a>
        )}
      </div>

      {geoError && (
        <div className="alert alert-warning" style={{ marginBottom: 10, padding: '9px 12px', fontSize: 12.5 }}>
          {geoError}
        </div>
      )}

      <div ref={containerRef} className="map-container" />
      <p className="input-hint" style={{ marginTop: 6 }}>
        Click anywhere on the map or drag the pin to mark your exact location. This helps our team coordinate smooth December 31st pickup or delivery.
      </p>
    </div>
  );
}
