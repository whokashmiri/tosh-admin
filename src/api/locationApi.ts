import type {
  DriverLocationResponse,
  DriverShiftLocationHistoryResponse,
  DriversLocationsResponse,
} from "../types/location";

import { api } from "./client";

export async function getMyDriversLocations(signal?: AbortSignal) {
  const response = await api.get<DriversLocationsResponse>(
    "/locations/drivers",
    { signal },
  );
  return response.data;
}

export async function getDriverLocation(
  driverId: string,
  signal?: AbortSignal,
) {
  const response = await api.get<DriverLocationResponse>(
    `/locations/drivers/${encodeURIComponent(driverId)}`,
    { signal },
  );
  return response.data;
}

export async function getDriverShiftLocationHistory(
  driverId: string,
  shiftId: string,
  signal?: AbortSignal,
) {
  const response = await api.get<DriverShiftLocationHistoryResponse>(
    `/locations/drivers/${encodeURIComponent(driverId)}/shifts/${encodeURIComponent(shiftId)}/history`,
    { signal },
  );
  return response.data;
}
