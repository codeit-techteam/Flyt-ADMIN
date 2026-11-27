/** Browser Maps JavaScript API key — restrict by HTTP referrer in Google Cloud. */
export const adminMapsApiKey =
  (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? process.env.FLYT_ADMIN_MAPS_API_KEY ?? "").trim();

export const isAdminMapsConfigured = (): boolean => Boolean(adminMapsApiKey);

/** Default Hyderabad map center. */
export const HYDERABAD_MAP_CENTER = { lat: 17.385, lng: 78.4867 } as const;

export const KOLKATA_MAP_CENTER = { lat: 22.5726, lng: 88.3639 } as const;

/** Approximate zone centroids for demo / list-backed map pins. */
export const ZONE_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  "hitec-city": { lat: 17.4483, lng: 78.3915 },
  madhapur: { lat: 17.4486, lng: 78.3908 },
  gachibowli: { lat: 17.4401, lng: 78.3489 },
  "financial-district": { lat: 17.419, lng: 78.342 },
  kondapur: { lat: 17.4699, lng: 78.3662 },
  "jubilee-hills": { lat: 17.4239, lng: 78.4738 },
  "banjara-hills": { lat: 17.4156, lng: 78.4347 },
  ameerpet: { lat: 17.4375, lng: 78.4483 },
  begumpet: { lat: 17.4442, lng: 78.4648 },
  secunderabad: { lat: 17.4399, lng: 78.4983 },
  "necklace-road": { lat: 17.423, lng: 78.473 },
  kukatpally: { lat: 17.4948, lng: 78.3996 },
  charminar: { lat: 17.3616, lng: 78.4747 },
  mindspace: { lat: 17.4344, lng: 78.3865 },
  "inorbit-mall": { lat: 17.434, lng: 78.386 },
  "durgam-cheruvu": { lat: 17.43, lng: 78.38 },
  uppal: { lat: 17.3984, lng: 78.5583 },
  "lb-nagar": { lat: 17.3508, lng: 78.5522 },
  rgia: { lat: 17.2403, lng: 78.4294 },
};

export const HEATMAP_FILL: Record<string, string> = {
  GREY: "#94a3b833",
  GREEN: "#22c55e55",
  YELLOW: "#eab30855",
  ORANGE: "#f9731655",
  RED: "#ef444466",
};
