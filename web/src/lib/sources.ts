/** Outbound review/search links for a place. No API keys — plain search URLs. */
export function reviewLinks(name: string, destination: string): { google: string; tripadvisor: string } {
  const city = destination.split(",")[0].trim();
  const hasCity = name.includes(",");
  const googleQuery = hasCity ? name : `${name}, ${city}`;
  const short = name.split(",")[0].trim();
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(googleQuery)}`,
    tripadvisor: `https://www.tripadvisor.com/Search?q=${encodeURIComponent(`${short} ${city}`)}`,
  };
}
