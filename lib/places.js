/**
 * Real-world place lookup & geocoding helper for TravelMind AI.
 * Uses Google Places API (New) when GOOGLE_PLACES_API_KEY is available,
 * with OpenStreetMap Nominatim as a free fallback.
 */

const GOOGLE_PLACES_TEXT_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';

async function lookupWithGooglePlaces(textQuery, locationBias) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return null;

  const body = {
    textQuery,
    maxResultCount: 1
  };

  if (locationBias?.lat && locationBias?.lng) {
    body.locationBias = {
      circle: {
        center: {
          latitude: locationBias.lat,
          longitude: locationBias.lng
        },
        radius: 50000.0
      }
    };
  }

  const res = await fetch(GOOGLE_PLACES_TEXT_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const place = data?.places?.[0];
  if (!place?.location) return null;

  return {
    lat: place.location.latitude,
    lng: place.location.longitude,
    address: place.formattedAddress || '',
    source: 'google-places'
  };
}

async function lookupWithNominatim(textQuery) {
  const params = new URLSearchParams({
    q: textQuery,
    format: 'json',
    limit: '1'
  });

  const res = await fetch(`${NOMINATIM_SEARCH_URL}?${params.toString()}`, {
    headers: {
      'User-Agent': 'TravelMindAI/1.0 (https://github.com/travelmind-ai)'
    }
  });

  if (!res.ok) return null;
  const results = await res.json().catch(() => null);
  const first = Array.isArray(results) ? results[0] : null;
  if (!first?.lat || !first?.lon) return null;

  return {
    lat: Number(first.lat),
    lng: Number(first.lon),
    address: first.display_name || '',
    source: 'nominatim'
  };
}

export async function geocodePlace(name, destination, locationBias = null) {
  const query = `${name}, ${destination}`.trim();
  if (!name) return null;

  try {
    const googleResult = await lookupWithGooglePlaces(query, locationBias);
    if (googleResult) return googleResult;

    const nominatimResult = await lookupWithNominatim(query);
    if (nominatimResult) return nominatimResult;

    return null;
  } catch (err) {
    console.warn(`[lib/places] Failed to geocode "${query}":`, err.message);
    return null;
  }
}

export async function enrichPlacesWithCoordinates(items, destination, locationBias = null) {
  if (!Array.isArray(items) || items.length === 0) return [];

  return Promise.all(
    items.map(async (item) => {
      if (!item || !item.name) return item;
      const geo = await geocodePlace(item.name, destination, locationBias);
      if (!geo) return item;
      return {
        ...item,
        lat: geo.lat,
        lng: geo.lng,
        address: item.address || geo.address,
        coordSource: geo.source
      };
    })
  );
}

export async function fetchRestaurants(destination, preferences = '', locationBias = null) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return {
      restaurants: [],
      meta: {
        available: false,
        source: 'google-places',
        message: 'Restaurant search requires GOOGLE_PLACES_API_KEY.'
      }
    };
  }

  const wantsVeg = /veg|vegetarian|vegan/i.test(preferences || '');
  const textQuery = wantsVeg
    ? `top vegetarian restaurants in ${destination}`
    : `top local restaurants in ${destination}`;

  const body = {
    textQuery,
    maxResultCount: 6
  };

  if (locationBias?.latitude && locationBias?.longitude) {
    body.locationBias = {
      circle: {
        center: {
          latitude: locationBias.latitude,
          longitude: locationBias.longitude
        },
        radius: 50000.0
      }
    };
  }

  try {
    const res = await fetch(GOOGLE_PLACES_TEXT_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.location,places.priceLevel,places.servesVegetarianFood'
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      throw new Error(`Google Places returned ${res.status}`);
    }

    const data = await res.json().catch(() => null);
    const places = Array.isArray(data?.places) ? data.places : [];

    const restaurants = places.map((p) => ({
      name: p.displayName?.text || 'Restaurant',
      address: p.formattedAddress || '',
      rating: typeof p.rating === 'number' ? p.rating.toFixed(1) : '',
      reviews: typeof p.userRatingCount === 'number' ? String(p.userRatingCount) : '',
      lat: p.location?.latitude ?? null,
      lng: p.location?.longitude ?? null,
      vegetarianFriendly: Boolean(p.servesVegetarianFood),
      source: 'google-places'
    }));

    return {
      restaurants,
      meta: {
        available: restaurants.length > 0,
        source: 'google-places'
      }
    };
  } catch (err) {
    console.warn('[lib/places] Restaurant search failed:', err.message);
    return {
      restaurants: [],
      meta: {
        available: false,
        source: 'google-places',
        message: 'Live restaurant recommendations are temporarily unavailable.'
      }
    };
  }
}

export async function enrichHotelsWithGooglePlaces(hotels, destination, locationBias = null) {
  if (!Array.isArray(hotels) || hotels.length === 0) return [];
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;

  return Promise.all(
    hotels.map(async (hotel) => {
      if (!hotel || !hotel.name) return hotel;
      const query = `${hotel.name}, ${destination}`.trim();

      try {
        if (apiKey) {
          const body = { textQuery: query, maxResultCount: 1 };
          if (locationBias?.lat && locationBias?.lng) {
            body.locationBias = {
              circle: {
                center: { latitude: locationBias.lat, longitude: locationBias.lng },
                radius: 50000.0
              }
            };
          }

          const res = await fetch(GOOGLE_PLACES_TEXT_SEARCH_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.googleMapsUri'
            },
            body: JSON.stringify(body)
          });

          if (res.ok) {
            const data = await res.json().catch(() => null);
            const place = data?.places?.[0];
            if (place?.location) {
              return {
                ...hotel,
                name: place.displayName?.text || hotel.name,
                address: place.formattedAddress || hotel.address || '',
                lat: place.location.latitude,
                lng: place.location.longitude,
                rating: typeof place.rating === 'number' ? place.rating.toFixed(1) : hotel.rating,
                reviews: typeof place.userRatingCount === 'number' ? String(place.userRatingCount) : hotel.reviews,
                googleMapsUri: place.googleMapsUri || '',
                verifiedPlace: true,
                priceType: 'estimated',
                coordSource: 'google-places'
              };
            }
          }
        }

        const nominatim = await lookupWithNominatim(query);
        return {
          ...hotel,
          ...(nominatim ? { lat: nominatim.lat, lng: nominatim.lng, address: hotel.address || nominatim.address, coordSource: 'nominatim' } : {}),
          verifiedPlace: false,
          priceType: 'estimated'
        };
      } catch (err) {
        console.warn(`[lib/places] Hotel enrichment failed for "${query}":`, err.message);
        return {
          ...hotel,
          verifiedPlace: false,
          priceType: 'estimated'
        };
      }
    })
  );
}
