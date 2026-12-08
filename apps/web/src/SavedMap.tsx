import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type Point = {dog_id: string; name: string; latitude: number; longitude: number};
export function SavedMap({points, selected, onSelect, compact = false}: {points: Point[]; selected?: string; onSelect?: (id: string) => void; compact?: boolean}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  useEffect(() => {
    if (!element.current || !points.length) return;
    const instance = L.map(element.current);
    map.current = instance;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19}).addTo(instance);
    instance.setView([points[0].latitude, points[0].longitude], 16);
    for (const point of points) {
      const peers = points.filter(p => p.latitude === point.latitude && p.longitude === point.longitude);
      const angle = peers.indexOf(point) / peers.length * Math.PI * 2 - Math.PI / 2;
      const dx = peers.length > 1 ? Math.cos(angle) * 25 : 0;
      const dy = peers.length > 1 ? Math.sin(angle) * 25 : 0;
      const button = document.createElement("button");
      button.className = `map-marker${point.dog_id === selected ? " selected" : ""}`;
      button.style.transform = `translate(${dx}px, ${dy}px)`;
      button.setAttribute("aria-label", point.name + " konumunu seç");
      const paw = document.createElement("i"); paw.className = "symbol paw";
      const label = document.createElement("span"); label.textContent = point.name;
      button.append(paw, label);
      button.addEventListener("click", () => select.current?.(point.dog_id));
      L.marker([point.latitude, point.longitude], {icon: L.divIcon({className: "paw-marker", html: button, iconSize: [60, 48], iconAnchor: [30, 48]})}).addTo(instance);
    }
    return () => { instance.remove(); map.current = null; };
  }, [points, selected]);
  useEffect(() => {
    const point = points.find(p => p.dog_id === selected);
    if (point) map.current?.setView([point.latitude, point.longitude], 16);
  }, [points, selected]);
  return <div ref={element} className={compact ? "saved-map compact" : "saved-map"} aria-label="Son kaydedilen köpek konumları" />;
}
