"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";

import { PLACE_CATEGORY_EMOJI } from "@/lib/place-category";
import type { Place } from "@/lib/types";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

export interface MapPlace extends Place {
  lat: number;
  lng: number;
  dayNumber: number | null;
}

interface Pin {
  marker: maplibregl.Marker;
  dot: HTMLElement;
  place: MapPlace;
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * MapLibre map with animated pins. Per web/AGENTS.md: never transform a
 * marker's root (MapLibre positions it); animate the child `dot` instead.
 */
export function PlaceMap({
  places,
  activeDay,
  selected,
  hoverText,
  padding,
  onSelect,
}: {
  places: MapPlace[];
  activeDay: number | null;
  selected: string | null;
  hoverText: string | null;
  padding: { top: number; right: number; bottom: number; left: number };
  onSelect: (name: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pins = useRef(new Map<string, Pin>());
  const popup = useRef<maplibregl.Popup | null>(null);
  const onSelectRef = useRef(onSelect);
  const loaded = useRef(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Init once.
  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: STYLE_URL,
      center: [10, 30],
      zoom: 1.4,
      attributionControl: { compact: true },
      fadeDuration: 150,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("click", () => onSelectRef.current("")); // map clicks (not drags) clear the selection
    map.on("load", () => {
      map.addSource("day-route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "day-route",
        type: "line",
        source: "day-route",
        paint: { "line-color": "#c96442", "line-width": 2.5, "line-opacity": 0.75, "line-dasharray": [1.5, 1.5] },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      loaded.current = true;
    });
    popup.current = new maplibregl.Popup({ offset: 20, closeButton: false, className: "atlas-popup", maxWidth: "260px" });
    mapRef.current = map;
    const current = pins.current;
    return () => {
      current.clear();
      map.remove();
      mapRef.current = null;
      loaded.current = false;
    };
  }, []);

  // Add/remove pins as places stream in.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const keep = new Set(places.map((p) => p.name));
    for (const [name, pin] of pins.current) {
      if (!keep.has(name)) {
        pin.marker.remove();
        pins.current.delete(name);
      }
    }
    places.forEach((place, i) => {
      const existing = pins.current.get(place.name);
      if (existing) {
        existing.place = place;
        existing.marker.setLngLat([place.lng, place.lat]);
        return;
      }
      const root = document.createElement("button");
      root.type = "button";
      root.className = "atlas-pin";
      root.setAttribute("aria-label", place.name.split(",")[0]);
      const dot = document.createElement("span");
      dot.className = `atlas-pin-dot atlas-pin-${place.category}`;
      const glyph = document.createElement("span");
      glyph.textContent = PLACE_CATEGORY_EMOJI[place.category];
      dot.appendChild(glyph);
      if (!reduceMotion()) dot.style.animationDelay = `${Math.min(i, 6) * 40}ms`;
      root.appendChild(dot);
      root.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectRef.current(place.name);
      });
      const marker = new maplibregl.Marker({ element: root, anchor: "bottom" }).setLngLat([place.lng, place.lat]).addTo(map);
      pins.current.set(place.name, { marker, dot, place });
    });
  }, [places]);

  // Styling for active day / selection / hover.
  useEffect(() => {
    const hover = hoverText?.toLowerCase() ?? "";
    for (const pin of pins.current.values()) {
      const inDay = activeDay == null || pin.place.dayNumber === activeDay;
      const short = pin.place.name.split(",")[0].toLowerCase();
      pin.dot.classList.toggle("is-dim", !inDay);
      pin.dot.classList.toggle("is-selected", pin.place.name === selected);
      pin.dot.classList.toggle("is-hover", !!hover && short.length > 2 && hover.includes(short));
      pin.marker.getElement().style.zIndex = pin.place.name === selected ? "3" : inDay ? "2" : "1";
    }
  }, [activeDay, selected, hoverText, places]);

  // Popup for the selected place.
  useEffect(() => {
    const map = mapRef.current;
    const p = popup.current;
    if (!map || !p) return;
    const pin = selected ? pins.current.get(selected) : null;
    if (!pin) {
      p.remove();
      return;
    }
    const el = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = pin.place.name.split(",")[0];
    const desc = document.createElement("p");
    desc.textContent = pin.place.description;
    el.append(title, desc);
    p.setDOMContent(el).setLngLat([pin.place.lng, pin.place.lat]).addTo(map);
    map.easeTo({ center: [pin.place.lng, pin.place.lat], zoom: Math.max(map.getZoom(), 14), padding, duration: reduceMotion() ? 0 : 700 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- padding changes shouldn't re-open the popup
  }, [selected, places]);

  // Route line + camera fit, debounced so streaming pins don't jitter the camera.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const visible = activeDay == null ? places : places.filter((p) => p.dayNumber === activeDay);
    const apply = () => {
      const src = map.getSource("day-route") as maplibregl.GeoJSONSource | undefined;
      src?.setData({
        type: "FeatureCollection",
        features:
          activeDay != null && visible.length > 1
            ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: visible.map((p) => [p.lng, p.lat]) } }]
            : [],
      });
      if (selected) return;
      if (!visible.length) return;
      const bounds = new maplibregl.LngLatBounds();
      visible.forEach((p) => bounds.extend([p.lng, p.lat]));
      map.fitBounds(bounds, { padding, maxZoom: 14.5, duration: reduceMotion() ? 0 : 900 });
    };
    // isStyleLoaded() is false whenever tiles are loading, so gate on the source
    // existing instead, and fall back to the next idle (per web/AGENTS.md).
    let queued = false;
    const t = window.setTimeout(() => {
      if (loaded.current && map.getSource("day-route")) apply();
      else {
        queued = true;
        map.once("idle", apply);
      }
    }, 350);
    return () => {
      window.clearTimeout(t);
      if (queued) map.off("idle", apply);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selected handled by its own effect
  }, [places, activeDay, padding.bottom, padding.left]);

  // MapLibre's CSS forces .maplibregl-map to position:relative, so the map
  // element itself must be sized by a positioned wrapper, not by inset-0.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  );
}
