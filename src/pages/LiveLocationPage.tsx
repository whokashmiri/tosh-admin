import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import L from "leaflet";

import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";

import "leaflet/dist/leaflet.css";
import { DriverOrderHistory } from "../components/drivers/DriverOrderHistory";

import {
  // Bike,
  // Car,
  LocateFixed,
  MapPin,
  PersonStanding,
  RefreshCw,
  Search,
  Users,
  Phone,
  X,
} from "lucide-react";

import { useTranslation } from "react-i18next";
import { getMyDriversLocations } from "../api/locationApi";
import { getMyDrivers } from "../api/driverApi";

import {
  connectSocket,
  onDriverLocationUpdate,
  onDriverShiftUpdate,
  onSocketConnect,
  onSocketDisconnect,
  onSocketConnectError,
} from "../socket/socket";

import { DashboardHeader } from "../components/dashboard/DashboardHeader";
import { DashboardSidebar } from "../components/dashboard/DashboardSidebar";
import type { Driver } from "../types/driver";
import type {
  DriverLiveLocationUpdate,
  DriverLocation,
} from "../types/location";

const DEFAULT_CENTER = {
  longitude: 46.6753,
  latitude: 24.7136,
  zoom: 10,
};

function createDriverIcon(item: LocationWithDriver, selected: boolean) {
  const active = item.isWorking && item.fresh;
  const name = item.driver?.shortName || item.driver?.name || "Driver";
  const phone = item.driver?.phone || "-";
  const vehicle = item.driver?.vehicleType || "walking";
  const picture = item.driver?.profilePicture?.url;
  const safePicture = picture && /^https?:\/\//i.test(picture) ? picture : null;

  const avatar = safePicture
    ? `<img
         src="${escapeHtml(safePicture)}"
         alt="${escapeHtml(name)}"
         class="h-full w-full object-cover"
       />`
    : `<div class="flex h-full w-full items-center justify-center bg-[#07393C] text-white">
         👤
       </div>`;

  return L.divIcon({
    className: "border-0 bg-transparent",

    html: `
      <div class="flex w-45 flex-col items-center">

        <div class="
          box-border flex w-45 items-center gap-2.25
          rounded-xl border-2 bg-white p-2
          shadow-[0_4px_12px_rgba(0,0,0,0.18)]
          ${selected ? "border-[#07393C] shadow-[0_4px_16px_rgba(7,57,60,0.25)]" : "border-[#D6DEDE]"}
        ">

          <div class="
            h-9.5 w-9.5 shrink-0 overflow-hidden
            rounded-full border-2
            ${active ? "border-emerald-500" : "border-slate-400"}
          ">
            ${avatar}
          </div>

          <div class="min-w-0 flex-1">

            <div class="overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-black text-[#07393C]">
              ${escapeHtml(name)}
            </div>

            <div class="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] text-[#667577]">
              ${escapeHtml(phone)}
            </div>

            <div class="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] text-[#667577]">
              ${escapeHtml(vehicle)}
            </div>

          </div>
        </div>

        <div class="
          h-0 w-0
          border-x-[6px] border-x-transparent
          border-t-8 border-t-white
        "></div>

      </div>
    `,

    iconSize: [180, 76],
    iconAnchor: [90, 76],
  });
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char] ?? char,
  );
}

function MapInstance({
  mapRef,
  onReady,
}: {
  mapRef: React.MutableRefObject<L.Map | null>;
  onReady: () => void;
}) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;
    onReady();

    return () => {
      mapRef.current = null;
    };
  }, [map, mapRef, onReady]);

  return null;
}

const LOCATION_FRESH_MS = 2 * 60 * 1000;
const REST_REFRESH_MS = 30000;

type LocationWithDriver = {
  location: DriverLocation;
  driver: Driver | null;
  isWorking: boolean;
  fresh: boolean;
};

type SocketState = "connecting" | "connected" | "disconnected";

function getDriverId(location: DriverLocation): string | null {
  if (typeof location.driver === "string") {
    return location.driver;
  }
  return location.driver?._id ?? location.driver?.id ?? null;
}

function getLocationDriver(location: DriverLocation) {
  if (typeof location.driver === "string") return null;
  return location.driver;
}

function getTime(value?: string | null): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

function isFresh(value: string | null | undefined, now: number) {
  const time = getTime(value);
  return (
    time !== null && time <= now + 30000 && now - time <= LOCATION_FRESH_MS
  );
}

function validCoordinates(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function formatAge(value: string | null | undefined, now: number) {
  const time = getTime(value);

  if (time === null) return "Unknown";

  const seconds = Math.max(0, Math.floor((now - time) / 1000));

  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;

  return new Date(time).toLocaleString();
}

function mergeLocations(
  current: DriverLocation[],
  incoming: DriverLocation[],
): DriverLocation[] {
  const byDriver = new Map<string, DriverLocation>();

  for (const item of current) {
    const id = getDriverId(item);
    if (id) byDriver.set(id, item);
  }

  for (const item of incoming) {
    const id = getDriverId(item);
    if (!id) continue;

    const latitude = Number(item.latitude);
    const longitude = Number(item.longitude);

    if (!validCoordinates(latitude, longitude)) continue;

    const previous = byDriver.get(id);
    const incomingTime = getTime(item.recordedAt);
    const previousTime = getTime(previous?.recordedAt);

    if (
      previous &&
      (incomingTime === null ||
        (previousTime !== null && incomingTime <= previousTime))
    ) {
      continue;
    }

    byDriver.set(id, {
      ...previous,
      ...item,
      latitude,
      longitude,

      driver:
        typeof item.driver === "string" &&
        previous &&
        typeof previous.driver !== "string"
          ? previous.driver
          : item.driver,
    });
  }

  return [...byDriver.values()];
}

export default function LiveLocationPage() {
  const { t } = useTranslation();
  const handleMapReady = useCallback(() => {
    setMapReady(true);
  }, []);

  const mapRef = useRef<L.Map | null>(null);
  const historySectionRef = useRef<HTMLElement | null>(null);
  const initialFitDone = useRef(false);
  const loadRequestRef = useRef(0);
  const socketTimesRef = useRef<Record<string, number>>({});
  const refreshInFlightRef = useRef(false);
  const lastUnknownRefreshRef = useRef(0);
  const statusReceivedAtRef = useRef<Record<string, number>>({});
  const knownLocationIdsRef = useRef(new Set<string>());
  const [mapReady, setMapReady] = useState(false);
  const [locations, setLocations] = useState<DriverLocation[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [workingStatus, setWorkingStatus] = useState<Record<string, boolean>>(
    {},
  );
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [socketState, setSocketState] = useState<SocketState>("connecting");
  const [now, setNow] = useState(Date.now());
  // const [viewState, setViewState] = useState(DEFAULT_CENTER);

  const loadData = useCallback(async (background = false) => {
    if (background && refreshInFlightRef.current) return;
    if (background) refreshInFlightRef.current = true;
    const requestId = ++loadRequestRef.current;
    const requestStartedAt = Date.now();

    try {
      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const [locationResponse, driverResponse] = await Promise.all([
        getMyDriversLocations(),
        getMyDrivers(),
      ]);

      if (requestId !== loadRequestRef.current) return;

      const incomingLocations = locationResponse.locations ?? [];
      const incomingDrivers = driverResponse.drivers ?? [];

      setLocations((current) => mergeLocations(current, incomingLocations));
      for (const item of incomingLocations) {
        const id = getDriverId(item);
        if (id) knownLocationIdsRef.current.add(id);
      }

      setDrivers(incomingDrivers);

      const initialStatuses: Record<string, boolean> = {};

      for (const driver of incomingDrivers) {
        const id = driver._id ?? driver.id;

        if (id) {
          initialStatuses[id] =
            driver.workStatus === "working" ||
            driver.workStatus === "on_break";
        }
      }
      setWorkingStatus((current) => {
        const next = { ...initialStatuses };
        for (const [id, status] of Object.entries(current)) {
          if ((statusReceivedAtRef.current[id] ?? 0) > requestStartedAt) {
            next[id] = status;
          }
        }
        return next;
      });
    } catch (err) {
      if (requestId !== loadRequestRef.current) return;

      setError(
        err instanceof Error ? err.message : "Unable to load driver locations",
      );
    } finally {
      if (background) refreshInFlightRef.current = false;
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Initial REST load and periodic synchronization.
  useEffect(() => {
    void loadData();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadData(true);
      }
    }, REST_REFRESH_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadData(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      loadRequestRef.current++;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [loadData]);

  // Update freshness independently of location events.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 10000);

    return () => window.clearInterval(interval);
  }, []);

  // Connect to the authenticated supervisor socket.
  useEffect(() => {
    let active = true;

    const cleanupLocation = onDriverLocationUpdate(
      (update: DriverLiveLocationUpdate) => {
        if (!active || !update.driverId) return;

        const latitude = Number(update.latitude);
        const longitude = Number(update.longitude);
        const incomingTime = getTime(update.recordedAt);

        if (
          !validCoordinates(latitude, longitude) ||
          incomingTime === null ||
          !isFresh(update.recordedAt, Date.now())
        ) {
          return;
        }

        const previousSocketTime =
          socketTimesRef.current[update.driverId] ?? -Infinity;

        if (incomingTime <= previousSocketTime) return;

        socketTimesRef.current[update.driverId] = incomingTime;
        statusReceivedAtRef.current[update.driverId] = Date.now();

        setWorkingStatus((current) => ({
          ...current,
          [update.driverId]: update.isWorking,
        }));

        setNow(Date.now());
        if (!knownLocationIdsRef.current.has(update.driverId)) {
          if (Date.now() - lastUnknownRefreshRef.current > 5000) {
            lastUnknownRefreshRef.current = Date.now();
            void loadData(true);
          }
          return;
        }

        setLocations((current) => {
          const previous = current.find(
            (item) => getDriverId(item) === update.driverId,
          );

          if (!previous) {
            return current;
          }

          const previousTime = getTime(previous.recordedAt) ?? -Infinity;

          if (incomingTime <= previousTime) return current;

          const next: DriverLocation = {
            ...previous,
            latitude,
            longitude,
            accuracy: update.accuracy,
            speed: update.speed,
            heading: update.heading,
            recordedAt: update.recordedAt,
          };

          return current.map((item) =>
            getDriverId(item) === update.driverId ? next : item,
          );
        });
      },
    );

    // Shift start / end (incl. midnight auto-close) flips status instantly.
    const cleanupShift = onDriverShiftUpdate((update) => {
      if (!active || !update.driverId) return;

      statusReceivedAtRef.current[update.driverId] = Date.now();

      setWorkingStatus((current) => ({
        ...current,
        [update.driverId]: update.isWorking,
      }));
    });

    const cleanupConnect = onSocketConnect(() => {
      if (!active) return;

      setSocketState("connected");
      void loadData(true);
    });

    const cleanupDisconnect = onSocketDisconnect(() => {
      if (active) setSocketState("disconnected");
    });

    const cleanupError = onSocketConnectError((err) => {
      if (!active) return;

      setSocketState("disconnected");
      console.warn("[LiveMap] Socket error:", err.message);
    });

    setSocketState("connecting");

    void connectSocket()
      .then(() => {
        if (active) setSocketState("connected");
      })
      .catch((err) => {
        if (!active) return;
        setSocketState("disconnected");
        console.warn("[LiveMap] Connection failed:", err);
      });

    return () => {
      active = false;
      cleanupLocation();
      cleanupShift();
      cleanupConnect();
      cleanupDisconnect();
      cleanupError();
    };
  }, [loadData]);

  const driverMap = useMemo(() => {
    const map = new Map<string, Driver>();

    for (const driver of drivers) {
      const id = driver._id ?? driver.id;
      if (id) map.set(id, driver);
    }

    return map;
  }, [drivers]);

  const mappedLocations = useMemo<LocationWithDriver[]>(() => {
    return locations.flatMap((location) => {
      const id = getDriverId(location);
      if (!id) return [];

      const latitude = Number(location.latitude);
      const longitude = Number(location.longitude);

      if (!validCoordinates(latitude, longitude)) return [];

      const driver =
        driverMap.get(id) ?? (getLocationDriver(location) as Driver | null);

      return [
        {
          location: {
            ...location,
            latitude,
            longitude,
          },
          driver,
          isWorking:
            workingStatus[id] ??
            (driver?.workStatus === "working" ||
              driver?.workStatus === "on_break"),
          fresh: isFresh(location.recordedAt, now),
        },
      ];
    });
  }, [locations, driverMap, workingStatus, now]);

  const filteredLocations = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return mappedLocations;

    return mappedLocations.filter(({ driver }) =>
      [
        driver?.name,
        driver?.shortName,
        driver?.phone,
        driver?.iqamaId,
        driver?.vehicleType,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [mappedLocations, search]);

  const selected = useMemo(() => {
    return (
      mappedLocations.find(
        (item) => getDriverId(item.location) === selectedDriverId,
      ) ?? null
    );
  }, [mappedLocations, selectedDriverId]);

  const fitAllDrivers = useCallback(() => {
    const map = mapRef.current;

    if (!map || mappedLocations.length === 0) return;

    if (mappedLocations.length === 1) {
      const location = mappedLocations[0].location;

      map.flyTo([Number(location.latitude), Number(location.longitude)], 14, {
        duration: 0.6,
      });

      return;
    }

    const bounds = L.latLngBounds(
      mappedLocations.map((item) => [
        Number(item.location.latitude),
        Number(item.location.longitude),
      ]),
    );

    map.fitBounds(bounds, {
      paddingTopLeft: [90, 90],
      paddingBottomRight: [90, 110],
      maxZoom: 15,
      animate: true,
      duration: 0.7,
    });
  }, [mappedLocations]);

  const mapDriverIds = useMemo(
    () =>
      mappedLocations
        .map((item) => getDriverId(item.location))
        .sort()
        .join(","),
    [mappedLocations],
  );

  useEffect(() => {
    if (!mapReady || loading || mappedLocations.length === 0) return;
    const timer = window.setTimeout(
      () => {
        fitAllDrivers();
        initialFitDone.current = true;
      },
      initialFitDone.current ? 250 : 550,
    );

    return () => window.clearTimeout(timer);
  }, [mapReady, loading, mapDriverIds]);

  function selectDriver(item: LocationWithDriver) {
    const id = getDriverId(item.location);

    if (!id) return;

    setSelectedDriverId(id);

    mapRef.current?.flyTo(
      [Number(item.location.latitude), Number(item.location.longitude)],
      15,
      { duration: 0.6 },
    );
  }

  const workingCount = mappedLocations.filter((item) => item.isWorking).length;

  const freshCount = mappedLocations.filter((item) => item.fresh).length;

  return (
    <div className="min-h-screen bg-[#F4F6F6]">
      <DashboardSidebar />

      <div className="lg:pl-64">
        <DashboardHeader />

        <main className="mx-auto max-w-full p-2 lg:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-black text-[#07393C]">
                {t("supervisor.liveMap", "Live Map")}
              </h1>
              <p className="mt-1 text-sm text-[#667577]">
                {t("location.liveTracking", "Driver locations")}
              </p>
            </div>

            <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4 lg:max-w-3xl">
              <LocationStat
                title={t("locationPage.onMap", "On Map")}
                value={mappedLocations.length}
                icon={<MapPin size={16} />}
              />
              <LocationStat
                title={t("locationPage.working", "Working")}
                value={workingCount}
                icon={<LocateFixed size={16} />}
              />
              <LocationStat
                title={t("locationPage.freshGps", "Fresh GPS")}
                value={freshCount}
                icon={<RefreshCw size={16} />}
              />
              <LocationStat
                title={t("locationPage.drivers", "Drivers")}
                value={drivers.length}
                icon={<Users size={16} />}
              />
            </div>

            <div className="flex items-center gap-3">
              <span className="flex items-center gap-2 text-xs font-bold text-[#667577]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    socketState === "connected"
                      ? "bg-emerald-500"
                      : socketState === "connecting"
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                />
                {socketState === "connected"
                  ? "Connected"
                  : socketState === "connecting"
                    ? "Connecting"
                    : "Disconnected"}
              </span>

              <button
                type="button"
                disabled={refreshing}
                onClick={() => void loadData(true)}
                className="flex items-center gap-2 rounded-xl border border-[#D6DEDE] bg-white px-4 py-2.5 text-xs font-bold text-[#07393C] disabled:opacity-50"
              >
                <RefreshCw
                  size={15}
                  className={refreshing ? "animate-spin" : ""}
                />
                {t("common.refresh", "Refresh")}
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading && mappedLocations.length === 0 ? (
            <div className="flex h-120 items-center justify-center rounded-2xl bg-white text-sm text-[#667577]">
              Loading locations...
            </div>
          ) : (
            <section className="grid h-[75vh] min-h-125 overflow-hidden rounded-2xl border border-[#D6DEDE] bg-white shadow-sm xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="relative min-h-0">
                <MapContainer
                  center={[DEFAULT_CENTER.latitude, DEFAULT_CENTER.longitude]}
                  zoom={DEFAULT_CENTER.zoom}
                  scrollWheelZoom
                  zoomControl
                  style={{
                    width: "100%",
                    height: "100%",
                  }}
                >
                  <MapInstance mapRef={mapRef} onReady={handleMapReady} />

                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    maxZoom={19}
                  />

                  {filteredLocations.map((item) => {
                    const id = getDriverId(item.location);
                    if (!id) return null;
                    return (
                      <Marker
                        key={id}
                        position={[
                          Number(item.location.latitude),
                          Number(item.location.longitude),
                        ]}
                        icon={createDriverIcon(item, selectedDriverId === id)}
                        eventHandlers={{
                          click: () => selectDriver(item),
                        }}
                      ></Marker>
                    );
                  })}
                </MapContainer>

                <div className="absolute inset-e-3 top-3 z-1000">
                  <button
                    type="button"
                    onClick={fitAllDrivers}
                    disabled={mappedLocations.length === 0}
                    className="rounded-xl bg-[#07393C] px-4 py-2 text-xs font-bold text-white shadow-lg disabled:opacity-50"
                  >
                    {t("location.showAll", "Show All")}
                  </button>
                </div>

                {selected && (
                  <div className="absolute inset-x-3 bottom-4 z-1000 max-w-md rounded-2xl border border-[#D6DEDE] bg-white/95 p-4 shadow-xl backdrop-blur-sm">
                    <div className="flex items-start gap-3">
                      <DriverAvatar
                        driver={selected.driver}
                        active={selected.isWorking && selected.fresh}
                        size={44}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-black text-[#07393C]">
                          {selected.driver?.shortName ||
                            selected.driver?.name ||
                            "Driver"}
                        </h3>
                        {selected.driver?.shortName &&
                          selected.driver?.name && (
                            <p className="truncate text-[11px] text-[#667577]">
                              {selected.driver.name}
                            </p>
                          )}
                        <p className="mt-1 text-xs text-[#667577]">
                          {selected.driver?.phone || "-"}
                        </p>
                        <p className="mt-1 text-[10px] text-[#667577]">
                          {selected.isWorking ? "Working" : "Not Working"}
                          {" · "}
                          {selected.fresh ? "Fresh GPS" : "Stale GPS"}
                          {" · "}
                          {formatAge(selected.location.recordedAt, now)}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Close selected driver"
                        onClick={() => setSelectedDriverId(null)}
                        className="rounded-lg p-1.5 text-[#667577] hover:bg-[#F0EDEE]"
                      >
                        <X size={17} />
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <InfoBox
                        label="Latitude"
                        value={Number(selected.location.latitude).toFixed(5)}
                      />
                      <InfoBox
                        label="Longitude"
                        value={Number(selected.location.longitude).toFixed(5)}
                      />
                      <InfoBox
                        label="Speed"
                        value={
                          selected.location.speed != null
                            ? `${Math.max(0, Number(selected.location.speed) * 3.6).toFixed(0)} km/h`
                            : "-"
                        }
                      />
                      <InfoBox
                        label="Accuracy"
                        value={
                          selected.location.accuracy != null
                            ? `${Math.round(Number(selected.location.accuracy))} m`
                            : "-"
                        }
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        historySectionRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        })
                      }
                      className="mt-3 w-full rounded-lg bg-[#07393C] py-2.5 text-xs font-bold text-white hover:bg-[#2C666E]"
                    >
                      {t("orders.history", "View Order History")}
                    </button>
                  </div>
                )}
              </div>

              <aside className="flex min-h-0 flex-col border-t border-[#D6DEDE] xl:border-s xl:border-t-0">
                <div className="border-b border-[#EDF0F0] p-4">
                  <div className="relative mt-3">
                    <Search
                      size={15}
                      className="pointer-events-none absolute inset-s-3 top-3 text-[#667577]"
                    />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search drivers..."
                      className="h-10 w-full rounded-xl border border-[#D6DEDE] ps-9 pe-3 text-xs outline-none"
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {filteredLocations.map((item) => {
                    const id = getDriverId(item.location);
                    const active = item.isWorking && item.fresh;

                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => selectDriver(item)}
                        className={`flex w-full items-center gap-3 border-b border-[#EDF0F0] p-1 text-start hover:bg-[#F8FAFA] ${
                          selectedDriverId === id ? "bg-[#F0F7F7]" : ""
                        }`}
                      >
                        <DriverAvatar
                          driver={item.driver}
                          active={active}
                          size={42}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-black text-[#07393C]">
                            {item.driver?.shortName ||
                              item.driver?.name ||
                              "Driver"}
                          </div>
                          <div className="min-w-0 flex flex-row gap-3">
                            <div className="mt-1 flex items-center gap-1 text-[10px] text-[#667577]">
                              <Phone size={11} />
                              {item.driver?.phone || "-"}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            active ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                      </button>
                    );
                  })}

                  {filteredLocations.length === 0 && (
                    <p className="p-8 text-center text-xs text-[#667577]">
                      No driver locations found.
                    </p>
                  )}
                </div>
              </aside>
            </section>
          )}

          {/* Reusable order history for the selected map driver. */}
          {selected && selectedDriverId && (
            <section
              ref={historySectionRef}
              aria-label={t("orders.history", "Order History")}
              className="mt-6 scroll-mt-5 rounded-2xl border border-[#D6DEDE] bg-white p-4 shadow-sm sm:p-6"
            >
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F0] pb-4">
                <div className="flex min-w-0 items-center gap-3">
                  <DriverAvatar
                    driver={selected.driver}
                    active={selected.isWorking && selected.fresh}
                    size={44}
                  />
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-black text-[#07393C]">
                      {selected.driver?.shortName ||
                        selected.driver?.name ||
                        "Driver"}
                    </h2>
                    <p className="text-xs text-[#667577]">
                      {t("orders.history", "Order History")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDriverId(null)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D6DEDE] px-3 py-2 text-xs font-bold text-[#07393C] hover:bg-[#F0EDEE]"
                >
                  <X size={15} />
                  {t("common.close", "Close")}
                </button>
              </div>
              <DriverOrderHistory
                key={selectedDriverId}
                driverId={selectedDriverId}
                pageSize={10}
              />
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

function DriverAvatar({
  driver,
  active,
  size = 34,
}: {
  driver: Driver | null;
  active: boolean;
  size?: number;
}) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 overflow-hidden rounded-full border-2 ${
        active ? "border-emerald-500" : "border-slate-400"
      }`}
    >
      {driver?.profilePicture?.url ? (
        <img
          src={driver.profilePicture.url}
          alt={driver.name}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#07393C] text-white">
          <PersonStanding size={size * 0.48} />
        </div>
      )}
    </div>
  );
}

// function VehicleInfo({
//   vehicleType,
// }: {
//   vehicleType?: "car" | "bike" | null;
// }) {
//   const Icon =
//     vehicleType === "car"
//       ? Car
//       : vehicleType === "bike"
//         ? Bike
//         : PersonStanding;

//   return (
//     <div className="mt-1 flex items-center gap-1 text-[9px] text-[#667577]">
//       <Icon size={12} />
//       <span className="capitalize">{vehicleType || "walking"}</span>
//     </div>
//   );
// }

function LocationStat({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-[#D6DEDE] bg-white px-3 py-2 shadow-sm">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF4F4] text-[#07393C]">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-lg font-black leading-tight text-[#07393C]">
          {value}
        </div>
        <div className="truncate text-[11px] font-semibold text-[#667577]">
          {title}
        </div>
      </div>
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#F0EDEE] p-3">
      <div className="text-[10px] text-[#667577]">{label}</div>
      <div className="mt-1 text-xs font-black text-[#07393C]">{value}</div>
    </div>
  );
}
