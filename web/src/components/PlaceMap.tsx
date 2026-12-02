"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";

import { PLACE_CATEGORY_EMOJI } from "@/lib/place-category";
import { reviewLinks } from "@/lib/sources";
import type { Place } from "@/lib/types";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

export interface MapPlace extends Place {
  lat: number;
  lng: number;
  dayNumber: number | null;
}

export interface GhostPin {
  name: string;
  lat: number;
  lng: number;
  label: string;
}

interface Pin {
  marker: maplibregl.Marker;
  dot: HTMLElement;
  place: MapPlace;
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Dash patterns stepped through on a timer to make the day route "march".
const DASH_STEPS: [number, number, number?, number?][] = [
  [0, 4, 3],
  [0.5, 4, 2.5],
  [1, 4, 2],
  [1.5, 4, 1.5],
  [2, 4, 1],
  [2.5, 4, 0.5],
  [3, 4, 0],
  [0, 0.5, 3, 3.5],
  [0, 1, 3, 3],
  [0, 1.5, 3, 2.5],
  [0, 2, 3, 2],
  [0, 2.5, 3, 1.5],
  [0, 3, 3, 1],
  [0, 3.5, 3, 0.5],
];

/**
 * MapLibre map with animated pins. Per web/AGENTS.md: never transform a
 * marker's root (MapLibre positions it); animate the child `dot` instead.
 */
export function PlaceMap({
  places,
  ghosts,
  destination,
  activeDay,
  selected,
  hoverText,
  padding,
  spinning,
  onSelect,
}: {
  places: MapPlace[];
  ghosts: GhostPin[];
  destination: string;
  activeDay: number | null;
  selected: string | null;
  hoverText: string | null;
  padding: { top: number; right: number; bottom: number; left: number };
  spinning: boolean;
  onSelect: (name: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pins = useRef(new Map<string, Pin>());
  const ghostMarkers = useRef<maplibregl.Marker[]>([]);
  const popup = useRef<maplibregl.Popup | null>(null);
  const onSelectRef = useRef(onSelect);
  const loaded = useRef(false);
  const hasFlown = useRef(false);
  const userMoved = useRef(false);
  const ghostCount = useRef(0);
  const latest = useRef({ places, activeDay, padding });
  useEffect(() => {
    latest.current = { places, activeDay, padding };
  }, [places, activeDay, padding]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Init once: globe projection, gentle tilt.
  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: STYLE_URL,
      center: [12, 28],
      zoom: 1.6,
      attributionControl: { compact: true },
      fadeDuration: 150,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("click", () => onSelectRef.current(""));
    map.on("dragstart", () => (userMoved.current = true));
    map.on("style.load", () => {
      try {
        map.setProjection({ type: "globe" });
      } catch {
        /* older style/renderer: stay on mercator */
      }
    });
    map.on("load", () => {
      map.addSource("day-route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "day-route-glow",
        type: "line",
        source: "day-route",
        paint: { "line-color": "#c96442", "line-width": 9, "line-opacity": 0.12, "line-blur": 4 },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      map.addLayer({
        id: "day-route",
        type: "line",
        source: "day-route",
        paint: { "line-color": "#c96442", "line-width": 2.5, "line-opacity": 0.85, "line-dasharray": [0, 4, 3] },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      loaded.current = true;
    });
    popup.current = new maplibregl.Popup({ offset: 24, closeButton: false, className: "atlas-popup", maxWidth: "280px" });
    mapRef.current = map;

    // Marching-ants route.
    let step = 0;
    const march = reduceMotion()
      ? 0
      : window.setInterval(() => {
          if (!loaded.current || !map.getLayer("day-route")) return;
          step = (step + 1) % DASH_STEPS.length;
          map.setPaintProperty("day-route", "line-dasharray", DASH_STEPS[step]);
        }, 70);

    const current = pins.current;
    return () => {
      window.clearInterval(march);
      current.clear();
      map.remove();
      mapRef.current = null;
      loaded.current = false;
    };
  }, []);

  // Idle globe spin while researching (stops once the first place lands or the user grabs the map).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !spinning || reduceMotion()) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!userMoved.current && !hasFlown.current && !map.isMoving()) {
        const c = map.getCenter();
        map.setCenter([c.lng + dt * 0.006, c.lat]);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spinning]);

  // Add/remove pins as places stream in.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const keep = new Set(places.map((p) => p.name));
    for (const [name, pin] of pins.current) {
      if (!keep.has(name)) {
        pin.dot.classList.add("is-leaving");
        const m = pin.marker;
        window.setTimeout(() => m.remove(), 250);
        pins.current.delete(name);
      }
    }
    let fresh = 0;
    places.forEach((place) => {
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
      const ring = document.createElement("span");
      ring.className = "atlas-pin-ring";
      root.append(ring, dot);
      if (!reduceMotion()) {
        const delay = `${Math.min(fresh++, 6) * 70}ms`;
        dot.style.animationDelay = delay;
        ring.style.animationDelay = delay;
      }
      root.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectRef.current(place.name);
      });
      const marker = new maplibregl.Marker({ element: root, anchor: "bottom" }).setLngLat([place.lng, place.lat]).addTo(map);
      pins.current.set(place.name, { marker, dot, place });
    });
  }, [places]);

  // Ghost pins for alternatives being explored.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    ghostMarkers.current.forEach((m) => m.remove());
    ghostMarkers.current = ghosts.map((g, i) => {
      const root = document.createElement("div");
      root.className = "atlas-ghost";
      const dot = document.createElement("span");
      dot.className = "atlas-ghost-dot";
      dot.textContent = String(i + 1);
      dot.style.animationDelay = `${i * 90}ms`;
      const label = document.createElement("span");
      label.className = "atlas-ghost-label";
      label.textContent = g.label;
      root.append(dot, label);
      return new maplibregl.Marker({ element: root, anchor: "bottom" }).setLngLat([g.lng, g.lat]).addTo(map);
    });
    if (ghosts.length) {
      const b = new maplibregl.LngLatBounds();
      ghosts.forEach((g) => b.extend([g.lng, g.lat]));
      map.fitBounds(b, { padding, maxZoom: 15, duration: reduceMotion() ? 0 : 1100 });
    } else if (ghostCount.current > 0) {
      // Alternatives closed or swapped: fly back to the trip's own pins.
      const { places: ps, activeDay: day, padding: pad } = latest.current;
      const visible = day == null ? ps : ps.filter((p) => p.dayNumber === day);
      if (visible.length) {
        const b = new maplibregl.LngLatBounds();
        visible.forEach((p) => b.extend([p.lng, p.lat]));
        map.fitBounds(b, { padding: pad, maxZoom: 14.5, pitch: 30, duration: reduceMotion() ? 0 : 1100 });
      }
    }
    ghostCount.current = ghosts.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when ghosts change
  }, [ghosts]);

  // Styling for active day / selection / hover.
  useEffect(() => {
    const hover = hoverText?.toLowerCase() ?? "";
    for (const pin of pins.current.values()) {
      const inDay = activeDay == null || pin.place.dayNumber === activeDay;
      const short = pin.place.name.split(",")[0].toLowerCase();
      pin.dot.classList.toggle("is-dim", !inDay || ghosts.length > 0);
      pin.dot.classList.toggle("is-selected", pin.place.name === selected);
      pin.dot.classList.toggle("is-hover", !!hover && short.length > 2 && hover.includes(short));
      pin.marker.getElement().style.zIndex = pin.place.name === selected ? "3" : inDay ? "2" : "1";
    }
  }, [activeDay, selected, hoverText, places, ghosts.length]);

  // Popup for the selected place, with review links.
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
    const links = document.createElement("div");
    links.className = "atlas-popup-links";
    const urls = reviewLinks(pin.place.name, destination);
    for (const [label, href] of [
      ["Google reviews ↗", urls.google],
      ["Tripadvisor ↗", urls.tripadvisor],
    ] as const) {
      const a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = label;
      links.appendChild(a);
    }
    el.append(title, desc, links);
    p.setDOMContent(el).setLngLat([pin.place.lng, pin.place.lat]).addTo(map);
    map.easeTo({ center: [pin.place.lng, pin.place.lat], zoom: Math.max(map.getZoom(), 14.5), pitch: 30, padding, duration: reduceMotion() ? 0 : 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on selection change
  }, [selected]);

  // Route line + camera. First fit is a cinematic fly-in from the globe; later fits ease.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || ghosts.length) return;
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
      if (selected || !visible.length) return;
      const bounds = new maplibregl.LngLatBounds();
      visible.forEach((p) => bounds.extend([p.lng, p.lat]));
      if (!hasFlown.current) {
        hasFlown.current = true;
        const cam = map.cameraForBounds(bounds, { padding, maxZoom: 13 });
        if (cam?.center) {
          map.flyTo({ center: cam.center, zoom: cam.zoom ?? 12, pitch: 35, bearing: -12, duration: reduceMotion() ? 0 : 3200, curve: 1.6, essential: true });
          return;
        }
      }
      map.fitBounds(bounds, { padding, maxZoom: 14.5, pitch: activeDay != null ? 40 : 30, bearing: activeDay != null ? -8 : -12, duration: reduceMotion() ? 0 : 1100 });
    };
    let queued = false;
    const t = window.setTimeout(() => {
      if (loaded.current && map.getSource("day-route")) apply();
      else {
        queued = true;
        map.once("idle", apply);
      }
    }, hasFlown.current ? 350 : 600);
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
