import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

const token = import.meta.env.VITE_MAPBOX_TOKEN;
const fallbackCentre = [120.9842, 14.5995];

export default function VenuePicker({ value, centre, onChange }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const changeRef = useRef(onChange);
  const [ready, setReady] = useState(false);
  changeRef.current = onChange;

  useEffect(() => {
    if (!token || !containerRef.current) return undefined;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: centre ?? fallbackCentre,
      zoom: centre ? 11 : 7,
    });
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.on("click", (event) => changeRef.current({ lat: event.lngLat.lat, lng: event.lngLat.lng }));
    map.on("load", () => setReady(true));
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!ready || !mapRef.current || value) return;
    if (centre) mapRef.current.easeTo({ center: centre, zoom: 11, duration: 600 });
  }, [centre, ready, value]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const position = [value.lng, value.lat];
    if (!markerRef.current) {
      const element = document.createElement("button");
      element.className = "map-marker selected";
      element.setAttribute("aria-label", "Event venue — drag to adjust");
      const marker = new mapboxgl.Marker({ element, draggable: true, anchor: "bottom" }).setLngLat(position).addTo(map);
      marker.on("dragend", () => {
        const point = marker.getLngLat();
        changeRef.current({ lat: point.lat, lng: point.lng });
      });
      markerRef.current = marker;
    } else markerRef.current.setLngLat(position);
  }, [ready, value]);

  if (!token) {
    return <p className="venue-pin-status"><MapPin size={14} /> Add VITE_MAPBOX_TOKEN to the frontend environment file to pin the venue on a map.</p>;
  }

  return (
    <div className="map-container venue-picker">
      <div ref={containerRef} className="mapbox-map" />
      {!value && <span className="venue-picker-hint"><MapPin size={14} /> Tap the map to place your venue pin</span>}
    </div>
  );
}
