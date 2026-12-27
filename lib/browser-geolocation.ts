export type BrowserLocation = {
  latitude: number;
  longitude: number;
};

export function getBrowserLocation(): Promise<BrowserLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Location is not supported on this device.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error) => {
        const messages: Record<number, string> = {
          1: 'Location permission denied. Enable GPS to check in from office.',
          2: 'Unable to detect your location. Please try again.',
          3: 'Location request timed out. Please try again.',
        };
        reject(new Error(messages[error.code] || 'Failed to get your location.'));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}
