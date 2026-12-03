/**
 * Real-time weather integration using Open-Meteo Geocoding and Forecast APIs.
 */

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

function mapWmoWeatherCode(code) {
  if (code === 0) return { condition: 'Clear Sky', icon: 'sun' };
  if (code === 1) return { condition: 'Mainly Clear', icon: 'sun' };
  if (code === 2) return { condition: 'Partly Cloudy', icon: 'cloud-sun' };
  if (code === 3) return { condition: 'Overcast', icon: 'cloud' };
  if (code === 45 || code === 48) return { condition: 'Foggy', icon: 'cloud-fog' };
  if ([51, 53, 55, 56, 57].includes(code)) return { condition: 'Drizzle', icon: 'cloud-rain' };
  if ([61, 63, 65, 66, 67].includes(code)) return { condition: 'Rain', icon: 'cloud-rain' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { condition: 'Snow', icon: 'snowflake' };
  if ([80, 81, 82].includes(code)) return { condition: 'Rain Showers', icon: 'cloud-rain' };
  if ([95, 96, 99].includes(code)) return { condition: 'Thunderstorm', icon: 'cloud-lightning' };
  return { condition: 'Cloudy', icon: 'cloud-sun' };
}

async function geocodeDestination(destination) {
  const candidates = [destination.trim()];
  if (destination.includes(',')) {
    const cityOnly = destination.split(',')[0].trim();
    if (cityOnly && !candidates.includes(cityOnly)) {
      candidates.push(cityOnly);
    }
  }

  for (const query of candidates) {
    const url = `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = await res.json().catch(() => null);
    if (Array.isArray(data?.results) && data.results.length > 0) {
      const place = data.results[0];
      return {
        latitude: place.latitude,
        longitude: place.longitude,
        name: place.name,
        country: place.country || '',
        timezone: place.timezone || 'auto'
      };
    }
  }

  return null;
}

function buildTripDateList(startDate, days) {
  const dates = [];
  const start = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return dates;

  const count = Math.min(Math.max(Number(days) || 1, 1), 14);
  for (let i = 0; i < count; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    dates.push(d.toISOString().split('T')[0]);
  }
  return dates;
}

function formatShortDate(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  });
}

export async function fetchDestinationWeather(destination, startDate, days) {
  try {
    const location = await geocodeDestination(destination);
    if (!location) {
      return {
        location: null,
        weather: [],
        weatherMeta: {
          available: false,
          source: 'open-meteo',
          message: `Could not locate "${destination}" for live weather forecast.`
        }
      };
    }

    const forecastUrl = `${FORECAST_URL}?latitude=${location.latitude}&longitude=${location.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`;
    const res = await fetch(forecastUrl);
    if (!res.ok) {
      throw new Error(`Open-Meteo forecast returned ${res.status}`);
    }

    const forecast = await res.json();
    const daily = forecast?.daily;
    if (!daily || !Array.isArray(daily.time)) {
      throw new Error('Invalid Open-Meteo daily forecast payload.');
    }

    const dailyIndexByDate = new Map();
    daily.time.forEach((dateStr, idx) => {
      dailyIndexByDate.set(dateStr, idx);
    });

    const tripDates = buildTripDateList(startDate, days);
    const weather = [];

    tripDates.forEach((dateStr, tripIdx) => {
      const idx = dailyIndexByDate.get(dateStr);
      if (idx === undefined) return;

      const maxTemp = daily.temperature_2m_max?.[idx];
      const minTemp = daily.temperature_2m_min?.[idx];
      const code = daily.weather_code?.[idx];
      const precip = daily.precipitation_probability_max?.[idx];
      const { condition, icon } = mapWmoWeatherCode(code);

      const tempText =
        typeof maxTemp === 'number' && typeof minTemp === 'number'
          ? `${Math.round(minTemp)}°–${Math.round(maxTemp)}°C`
          : typeof maxTemp === 'number'
            ? `${Math.round(maxTemp)}°C`
            : 'N/A';

      const condText =
        typeof precip === 'number' && precip >= 30
          ? `${condition} (${precip}% rain)`
          : condition;

      weather.push({
        day: `Day ${tripIdx + 1} (${formatShortDate(dateStr)})`,
        date: dateStr,
        temp: tempText,
        condition: condText,
        icon
      });
    });

    const locationLabel = location.country
      ? `${location.name}, ${location.country}`
      : location.name;

    if (weather.length === 0) {
      return {
        location,
        weather: [],
        weatherMeta: {
          available: false,
          source: 'open-meteo',
          location: locationLabel,
          message: `Live forecast for ${locationLabel} is only available within 16 days of today. Your selected dates (${startDate}) are outside the real-time forecast window.`
        }
      };
    }

    const isPartial = weather.length < tripDates.length;
    return {
      location,
      weather,
      weatherMeta: {
        available: true,
        partial: isPartial,
        source: 'open-meteo',
        location: locationLabel,
        message: isPartial
          ? `Showing live forecast for ${weather.length} of ${tripDates.length} trip days in ${locationLabel} (remaining dates exceed the 16-day forecast window).`
          : `Live Open-Meteo forecast for ${locationLabel}.`
      }
    };
  } catch (err) {
    console.error('[lib/weather] Failed to fetch Open-Meteo weather:', err.message);
    return {
      location: null,
      weather: [],
      weatherMeta: {
        available: false,
        source: 'open-meteo',
        message: 'Real-time weather forecast is temporarily unavailable.'
      }
    };
  }
}
