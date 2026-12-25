import * as Location from 'expo-location';

export class LocationPermissionError extends Error {
  constructor() {
    super('Yakındaki fiyatlar için konum izni gerekli');
  }
}

export type PriceLocation = { latitude: number; longitude: number };

export async function currentPriceLocation(): Promise<PriceLocation> {
  if (!await Location.hasServicesEnabledAsync()) {
    throw new Error('Yakındaki marketler için telefonun konum hizmetlerini açıp tekrar dene.');
  }
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new LocationPermissionError();
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { coords } = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 15000);
      }),
    ]);
    return {
      latitude: Number(coords.latitude.toFixed(3)),
      longitude: Number(coords.longitude.toFixed(3)),
    };
  } catch {
    throw new Error('Konum alınamadı. Konum sinyalini kontrol edip tekrar dene.');
  } finally {
    clearTimeout(timer);
  }
}
