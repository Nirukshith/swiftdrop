import { ParcelAddress } from '../tracking/tracking.model';

/**
 * Fallback center coordinates for the 25 Sri Lanka districts (ADR 002)
 * used on the Courier map when a parcel was created without pinned coordinates.
 */
const DISTRICT_CENTERS: Record<string, [number, number]> = {
  ampara: [7.2975, 81.6722],
  anuradhapura: [8.3114, 80.4037],
  badulla: [6.9934, 81.0550],
  batticaloa: [7.7170, 81.7010],
  colombo: [6.9271, 79.8612],
  galle: [6.0535, 80.2210],
  gampaha: [7.0873, 80.0144],
  hambantota: [6.1246, 81.1185],
  jaffna: [9.6615, 80.0255],
  kalutara: [6.5854, 79.9607],
  kandy: [7.2906, 80.6337],
  kegalle: [7.2513, 80.3464],
  kilinochchi: [9.3803, 80.3770],
  kurunegala: [7.4863, 80.3647],
  mannar: [8.9810, 79.9044],
  matale: [7.4675, 80.6234],
  matara: [5.9549, 80.5550],
  monaragala: [6.8728, 81.3507],
  mullaitivu: [9.2671, 80.8142],
  'nuwara eliya': [6.9497, 80.7891],
  polonnaruwa: [7.9403, 81.0188],
  puttalam: [8.0408, 79.8394],
  ratnapura: [6.7056, 80.3847],
  trincomalee: [8.5874, 81.2152],
  vavuniya: [8.7542, 80.4982],
};

export interface ResolvedCoordinates {
  coords: [number, number] | null;
  approximate: boolean;
}

export function resolveAddressCoordinates(address: ParcelAddress | null | undefined): ResolvedCoordinates {
  if (address && address.latitude != null && address.longitude != null
      && Number.isFinite(address.latitude) && Number.isFinite(address.longitude)) {
    return { coords: [address.latitude, address.longitude], approximate: false };
  }
  const district = address?.district?.trim().replace(/_/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  if (district && district in DISTRICT_CENTERS) {
    const [lat, lon] = DISTRICT_CENTERS[district];
    return { coords: [lat, lon], approximate: true };
  }
  return { coords: null, approximate: false };
}
