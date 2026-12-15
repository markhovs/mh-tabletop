/** Where the room server lives; each build sets it (see .env.development). */
export const ROOMS_URL: string = (() => {
  const url = import.meta.env.VITE_ROOMS_URL;
  if (typeof url !== 'string' || url === '') {
    throw new Error('VITE_ROOMS_URL is not set for this build.');
  }
  return url.replace(/\/+$/, '');
})();
