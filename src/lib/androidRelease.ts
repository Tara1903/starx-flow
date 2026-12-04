// Populate this only after a signed release has been independently verified and hosted.
export interface AndroidRelease {
  url: `https://${string}`;
  version: string;
  released: string;
  size: string;
  sha256: string;
}
export function getAndroidRelease(): AndroidRelease | null {
  return null;
}
