import { useState, useEffect, useRef } from "react";

const API_KEY = "96ad03ef9a657693ca11d325513925cc";

// ─── helpers ─────────────────────────────────────────────────────────────────

// 1. PM2.5 to US EPA AQI (0-500 Scale) Calculator
function pm25ToAQI(pm25) {
  if (pm25 < 0) return 0;
  if (pm25 <= 12.0) return Math.round(((50 - 0) / (12.0 - 0)) * (pm25 - 0) + 0);
  if (pm25 <= 35.4)
    return Math.round(((100 - 51) / (35.4 - 12.1)) * (pm25 - 12.1) + 51);
  if (pm25 <= 55.4)
    return Math.round(((150 - 101) / (55.4 - 35.5)) * (pm25 - 35.5) + 101);
  if (pm25 <= 150.4)
    return Math.round(((200 - 151) / (150.4 - 55.5)) * (pm25 - 55.5) + 151);
  if (pm25 <= 250.4)
    return Math.round(((300 - 201) / (250.4 - 150.5)) * (pm25 - 150.5) + 201);
  if (pm25 <= 350.4)
    return Math.round(((400 - 301) / (350.4 - 250.5)) * (pm25 - 250.5) + 301);
  if (pm25 <= 500.4)
    return Math.round(((500 - 401) / (500.4 - 350.5)) * (pm25 - 350.5) + 401);
  return 500; // Hazardous
}

// 2. Map calculated US AQI to labels and colors
function getAqiData(aqi) {
  if (aqi === null) return { label: "--", colors: ["#9ca3af", "#e5e7eb"] };
  if (aqi <= 50) return { label: "Good", colors: ["#10b981", "#6ee7b7"] };
  if (aqi <= 100) return { label: "Moderate", colors: ["#f59e0b", "#fde68a"] };
  if (aqi <= 150)
    return { label: "Unhealthy SG", colors: ["#f97316", "#fdba74"] };
  if (aqi <= 200) return { label: "Unhealthy", colors: ["#ef4444", "#fca5a5"] };
  if (aqi <= 300)
    return { label: "Very Unhealthy", colors: ["#991b1b", "#f87171"] };
  return { label: "Hazardous", colors: ["#7f1d1d", "#dc2626"] };
}

// 3. Dynamic Background with "Vincent Theme" for Dark Mode
function getDynamicBackground(weather, hour, isDark) {
  if (!weather) {
    return isDark
      ? "linear-gradient(145deg, #091221 0%, #102e54 40%, #1e5a8f 75%, #d4a32a 100%)" // Vincent Starry Night fallback
      : "linear-gradient(180deg,#4a90d9 0%,#c8e0ff 100%)";
  }

  const tempF = weather.main.temp;
  const cond = weather.weather[0].main;

  if (isDark) {
    // "Vincent Theme" - Deep midnight blues, swirling cobalts, glowing golden yellow edges
    return "linear-gradient(145deg, #050b14 0%, #0d274a 35%, #184b7a 70%, #d4a32a 100%)";
  }

  // Light mode dynamic backgrounds
  if (cond === "Rain" || cond === "Drizzle" || cond === "Thunderstorm")
    return "linear-gradient(180deg,#64748b 0%,#94a3b8 100%)";
  if (tempF < 50 || cond === "Snow")
    return "linear-gradient(180deg,#a5b4fc 0%,#e0e7ff 100%)";
  if (tempF > 80) return "linear-gradient(180deg,#fdba74 0%,#fef08a 100%)";
  if (hour >= 5 && hour < 8)
    return "linear-gradient(180deg,#ff9a5c 0%,#ffcf7b 45%,#ffe4a0 100%)";
  if (hour >= 8 && hour < 16)
    return "linear-gradient(180deg,#4a90d9 0%,#74b3f5 50%,#c8e0ff 100%)";
  if (hour >= 16 && hour < 19)
    return "linear-gradient(180deg,#6e8ab5 0%,#b09fcc 35%,#f0b87a 65%,#f88050 100%)";
  if (hour >= 19 && hour < 20)
    return "linear-gradient(180deg,#b0c4de 0%,#c8a8d8 30%,#f5a96b 60%,#f87848 100%)";

  return "linear-gradient(180deg,#0a0f2e 0%,#1a1040 55%,#2a1828 100%)";
}

function condLabel(main) {
  return (
    {
      Clear: "Vivid",
      Clouds: "Subdued",
      Rain: "Rainy",
      Drizzle: "Misty",
      Thunderstorm: "Dramatic",
      Snow: "Frosty",
      Mist: "Hazy",
      Fog: "Hazy",
      Haze: "Hazy",
      Smoke: "Smoky",
      Dust: "Dusty",
    }[main] || main
  );
}

function cloudLabel(pct) {
  if (pct < 15) return "None";
  if (pct < 40) return "Low";
  if (pct < 70) return "Mid";
  return "High";
}

function fToC(f) {
  return Math.round(((f - 32) * 5) / 9);
}

function formatSunset(unix, offsetSec) {
  const d = new Date((unix + offsetSec) * 1000);
  const h = d.getUTCHours(),
    m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h >= 12 ? "pm" : "am"}`;
}

function timeToSunset(unix, offsetSec) {
  const diff = Math.round(
    (unix + offsetSec - (Date.now() / 1000 + offsetSec)) / 60,
  );
  if (diff <= 0) return "Passed";
  if (diff < 60) return `${diff} min`;
  return `${Math.floor(diff / 60)}h ${diff % 60}m`;
}

// ─── sub-components ──────────────────────────────────────────────────────────

function Dot({ color }) {
  return (
    <span
      style={{
        width: 8,
        height: 8,
        borderRadius: "50%",
        background: color,
        display: "inline-block",
        marginLeft: 4,
      }}
    />
  );
}

function MiniBar({
  value,
  max = 100,
  colors = ["#f87040", "#f0b870"],
  darkMode,
}) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div
      style={{
        width: 6,
        height: 36,
        borderRadius: 4,
        background: darkMode ? "#333" : "#e0dbd5",
        overflow: "hidden",
        position: "relative",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: "absolute",
          bottom: 0,
          width: "100%",
          height: `${pct}%`,
          borderRadius: 4,
          background: `linear-gradient(to top,${colors[0]},${colors[1]})`,
          transition: "height 0.8s ease",
        }}
      />
    </div>
  );
}

function HorizontalBar({
  value,
  max = 300,
  colors = ["#10b981", "#f59e0b"],
  darkMode,
}) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div
      style={{
        width: "100%",
        height: 8,
        borderRadius: 6,
        background: darkMode ? "#333" : "#e0dbd5",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          height: "100%",
          width: `${pct}%`,
          borderRadius: 6,
          background: `linear-gradient(to right,${colors[0]},${colors[1]})`,
          transition: "width 1.2s ease-out",
        }}
      />
    </div>
  );
}

function SunIcon({ darkMode, size = 46 }) {
  const color = darkMode ? "#eab308" : "#c87040";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <line
          key={deg}
          x1="26"
          y1="6"
          x2="26"
          y2="13"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          transform={`rotate(${deg} 26 26)`}
        />
      ))}
      <path
        d="M10 33 Q26 11 42 33"
        stroke={color}
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <line
        x1="6"
        y1="34"
        x2="46"
        y2="34"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon({ darkMode, size = 46 }) {
  const color = darkMode ? "#fef08a" : "#4a6fa5";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      <path d="M28 8 A 18 18 0 1 0 46 28 A 14 14 0 1 1 28 8 Z" fill={color} />
    </svg>
  );
}

function CloudIcon({ size = 46 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M14 36 A10 10 0 0 1 14 16 A14 14 0 0 1 38 18 A10 10 0 0 1 38 36 Z"
        stroke="#9ca3af"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RainIcon({ size = 46 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M14 32 A10 10 0 0 1 14 12 A14 14 0 0 1 38 14 A10 10 0 0 1 38 32 Z"
        stroke="#64748b"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="18"
        y1="38"
        x2="16"
        y2="44"
        stroke="#3b82f6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="26"
        y1="38"
        x2="24"
        y2="46"
        stroke="#3b82f6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="34"
        y1="38"
        x2="32"
        y2="44"
        stroke="#3b82f6"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SmallWeatherIcon({ condition, darkMode }) {
  if (
    condition === "Rain" ||
    condition === "Drizzle" ||
    condition === "Thunderstorm"
  )
    return <RainIcon size={28} />;
  if (condition === "Clouds") return <CloudIcon size={28} />;
  return <SunIcon darkMode={darkMode} size={28} />;
}

function Spinner({ darkMode }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        gap: 12,
        minHeight: "300px",
      }}
    >
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          border: `2.5px solid ${darkMode ? "#333" : "#e8e2dc"}`,
          borderTop: "2.5px solid #d4a32a",
          animation: "spin 0.8s linear infinite",
        }}
      />
      <span
        style={{
          fontSize: 10,
          color: darkMode ? "#888" : "#bbb",
          fontFamily: "'Courier New',monospace",
          letterSpacing: "0.14em",
        }}
      >
        FETCHING SKY DATA
      </span>
    </div>
  );
}

// ─── main component ──────────────────────────────────────────────────────────

export default function SunsetWeatherApp() {
  const [query, setQuery] = useState("");
  const [weather, setWeather] = useState(null);
  const [forecast, setForecast] = useState([]);
  const [airQuality, setAirQuality] = useState(null); // Stores US AQI (0-500)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [nowMillis, setNowMillis] = useState(Date.now());
  const [unit, setUnit] = useState("C");
  const [darkMode, setDarkMode] = useState(true); // Dark Mode Default (Vincent Theme)
  const inputRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setNowMillis(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetchWeather("New Delhi");
  }, []);

  async function fetchWeather(city) {
    if (!city.trim()) return;
    setLoading(true);
    setError("");
    try {
      // 1. Current Weather
      const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=imperial`;
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          res.status === 404
            ? "City not found"
            : body.message || `Error ${res.status}`,
        );
      }
      const weatherData = await res.json();
      setWeather(weatherData);

      const { lat, lon } = weatherData.coord;

      // 2. Air Pollution (Convert PM2.5 to US AQI)
      const aqiUrl = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`;
      const aqiRes = await fetch(aqiUrl);
      if (aqiRes.ok) {
        const aqiData = await aqiRes.json();
        const pm25 = aqiData.list[0].components.pm2_5;
        const usAqi = pm25ToAQI(pm25);
        setAirQuality(usAqi);
      } else {
        setAirQuality(null);
      }

      // 3. 5-Day Forecast
      const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=imperial`;
      const forecastRes = await fetch(forecastUrl);
      if (forecastRes.ok) {
        const fData = await forecastRes.json();
        const daily = [];
        const seenDates = new Set();
        fData.list.forEach((item) => {
          const itemDate = new Date((item.dt + weatherData.timezone) * 1000);
          const dateStr = itemDate.getUTCDate();
          if (!seenDates.has(dateStr) && daily.length < 5) {
            seenDates.add(dateStr);
            daily.push(item);
          }
        });
        setForecast(daily.slice(1, 6));
      } else {
        setForecast([]);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) fetchWeather(query.trim());
  };

  const w = weather;
  const localOffsetSec = new Date().getTimezoneOffset() * 60;
  const cityOffsetSec = w ? w.timezone : 0;
  const targetEpochMs =
    nowMillis + localOffsetSec * 1000 + cityOffsetSec * 1000;
  const cityDate = new Date(targetEpochMs);

  const hour = cityDate.getHours();
  const timeStr = cityDate.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const [timePart, ampm] = timeStr.split(" ");
  const dateStr = `${cityDate.getMonth() + 1}/${cityDate.getDate()}/${cityDate.getFullYear()}`;

  const currentUnixSec = Math.floor(nowMillis / 1000);
  const isDay = w
    ? currentUnixSec >= w.sys.sunrise && currentUnixSec <= w.sys.sunset
    : true;

  const gradient = getDynamicBackground(weather, hour, darkMode);
  const tempF = w ? Math.round(w.main.temp) : null;
  const tempDisp = w
    ? unit === "F"
      ? `${tempF}°F`
      : `${fToC(tempF)}°C`
    : "--";
  const feelsDisp = w
    ? unit === "F"
      ? `${Math.round(w.main.feels_like)}°`
      : `${fToC(Math.round(w.main.feels_like))}°`
    : "--";
  const humidity = w ? w.main.humidity : 0;
  const clouds = w ? w.clouds.all : 0;
  const windSpd = w ? `${Math.round(w.wind.speed)} mph` : "--";
  const sunsetStr = w ? formatSunset(w.sys.sunset, w.timezone) : "--";
  const ttd = w ? timeToSunset(w.sys.sunset, w.timezone) : "--";
  const cLabel = w ? condLabel(w.weather[0].main) : "--";
  const clLabel = w ? cloudLabel(clouds) : "--";
  const visibility = w ? Math.max(10, 100 - clouds) : 0;

  const aqiInfo = getAqiData(airQuality);

  const bgCard = darkMode ? "#111827" : "#f5f1ee";
  const textMain = darkMode ? "#ffffff" : "#1a1a1a";
  const textSub = darkMode ? "#9ca3af" : "#bbb";
  const divider = darkMode ? "#1f2937" : "#eae4de";

  return (
    <div className="app-container">
      <style>{`
        * { box-sizing: border-box; }
        html, body { margin: 0 !important; padding: 0 !important; width: 100%; height: 100%; background: ${bgCard}; }
        
        .app-container {
          min-height: 100vh;
          font-family: 'Georgia', serif;
          display: flex;
          flex-direction: column;
        }

        .weather-card {
          display: flex;
          flex-direction: column;
          flex: 1;
        }

        .sky-panel {
          padding: 24px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: relative;
          min-height: 50vh;
          transition: background 1.5s ease;
        }

        .data-panel {
          padding: 30px 24px;
          display: flex;
          flex-direction: column;
          gap: 20px;
          transition: background 0.3s ease;
          background: ${bgCard};
        }

        @media (min-width: 768px) {
          .app-container { height: 100vh; overflow: hidden; }
          .weather-card { flex-direction: row; height: 100vh; }
          .sky-panel { flex: 0.45; min-height: 100vh; padding: 40px; }
          .data-panel { 
            flex: 0.55; 
            padding: 40px 80px; 
            overflow-y: auto; 
            height: 100vh;
          }
          
          .data-panel::-webkit-scrollbar { display: none; }
          .data-panel { -ms-overflow-style: none; scrollbar-width: none; }
        }

        @keyframes spin   { to { transform:rotate(360deg); } }
        input:focus { outline:none; }
        input::placeholder { color: rgba(255,255,255,0.6); }
      `}</style>

      <div className="weather-card">
        {/* ── SKY & SEARCH PANEL ── */}
        <div className="sky-panel" style={{ background: gradient }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {/* Unified Search Bar */}
            <form
              onSubmit={handleSearch}
              style={{ display: "flex", position: "relative", zIndex: 10 }}
            >
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  background: "rgba(0, 0, 0, 0.25)",
                  backdropFilter: "blur(12px)",
                  borderRadius: 20,
                  padding: "12px 18px",
                  border: "1px solid rgba(255,255,255,0.15)",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.2)",
                }}
              >
                {/* Search Icon acting as the prompt */}
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  style={{ marginRight: 12, flexShrink: 0 }}
                >
                  <circle
                    cx="11"
                    cy="11"
                    r="7"
                    stroke="#fff"
                    strokeWidth="2.5"
                  />
                  <line
                    x1="16.5"
                    y1="16.5"
                    x2="22"
                    y2="22"
                    stroke="#fff"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>

                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search any city..."
                  style={{
                    border: "none",
                    background: "transparent",
                    flex: 1,
                    fontSize: 14,
                    color: "#fff",
                    fontFamily: "'Courier New',monospace",
                    letterSpacing: "0.05em",
                    fontWeight: "bold",
                    outline: "none",
                  }}
                />

                {query && (
                  <span
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                    style={{
                      cursor: "pointer",
                      color: "rgba(255,255,255,0.7)",
                      fontSize: 22,
                      lineHeight: 1,
                      userSelect: "none",
                    }}
                  >
                    ×
                  </span>
                )}
              </div>
            </form>

            {error && (
              <div
                style={{
                  background: "#fff2ee",
                  border: "1px solid #f8bfb0",
                  borderRadius: 12,
                  padding: "9px 15px",
                  fontSize: 11,
                  color: "#b83010",
                  fontWeight: "bold",
                  fontFamily: "'Courier New',monospace",
                  letterSpacing: "0.1em",
                }}
              >
                ⚠ &nbsp;{error.toUpperCase()}
              </div>
            )}
          </div>

          {w && !loading && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: "clamp(36px, 6vw, 64px)",
                    color: "rgba(255,255,255,1)",
                    fontWeight: "700",
                    letterSpacing: "-0.5px",
                    textShadow: "0 2px 14px rgba(0,0,0,0.4)",
                  }}
                >
                  {w.name}
                </div>
                <div
                  style={{
                    fontSize: 10,
                    color: "rgba(255,255,255,0.9)",
                    fontWeight: "bold",
                    fontFamily: "'Courier New',monospace",
                    letterSpacing: "0.16em",
                    marginTop: 2,
                  }}
                >
                  {w.sys.country} · {w.weather[0].description.toUpperCase()}
                </div>
              </div>

              <div style={{ display: "flex", gap: "8px" }}>
                <div
                  onClick={() => setDarkMode(!darkMode)}
                  style={{
                    background: "rgba(0,0,0,0.3)",
                    backdropFilter: "blur(8px)",
                    border: "1px solid rgba(255,255,255,0.2)",
                    borderRadius: 20,
                    padding: "6px 12px",
                    fontSize: 14,
                    color: "#fff",
                    cursor: "pointer",
                    userSelect: "none",
                    display: "flex",
                    alignItems: "center",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
                  }}
                >
                  {darkMode ? "☼" : "☾"}
                </div>
                <div
                  onClick={() => setUnit((u) => (u === "F" ? "C" : "F"))}
                  style={{
                    background: "rgba(0,0,0,0.3)",
                    backdropFilter: "blur(8px)",
                    border: "1px solid rgba(255,255,255,0.2)",
                    borderRadius: 20,
                    padding: "6px 14px",
                    fontSize: 12,
                    fontWeight: "bold",
                    color: "#fff",
                    fontFamily: "'Courier New',monospace",
                    cursor: "pointer",
                    letterSpacing: "0.1em",
                    userSelect: "none",
                    display: "flex",
                    alignItems: "center",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
                  }}
                >
                  °{unit === "F" ? "F→C" : "C→F"}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── DATA PANEL ── */}
        <div className="data-panel">
          {loading ? (
            <Spinner darkMode={darkMode} />
          ) : !w ? (
            <div
              style={{
                textAlign: "center",
                color: textSub,
                fontSize: 12,
                fontWeight: "bold",
                fontFamily: "'Courier New',monospace",
                letterSpacing: "0.16em",
                marginTop: "20vh",
              }}
            >
              SEARCH A CITY TO BEGIN
            </div>
          ) : (
            <>
              {/* Header */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      letterSpacing: "0.17em",
                      color: textSub,
                      fontWeight: "bold",
                      fontFamily: "'Courier New',monospace",
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    LOCAL FORECAST
                    <Dot color="#f87040" />
                    <Dot color="#3b82f6" />
                    <Dot color="#d4a32a" />
                  </div>
                  <div
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.12em",
                      color: darkMode ? "#6b7280" : "#bbb",
                      fontFamily: "'Courier New',monospace",
                      marginTop: 2,
                    }}
                  >
                    VINCENT THEME APPLIED
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: textSub,
                    fontWeight: "bold",
                    fontFamily: "'Courier New',monospace",
                  }}
                >
                  {dateStr}
                </div>
              </div>

              {/* Accurate Clock + Sun/Moon icon */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "baseline", gap: 5 }}
                >
                  <span
                    style={{
                      fontSize: "clamp(56px, 8vw, 84px)",
                      fontWeight: "700",
                      color: textMain,
                      letterSpacing: "-2px",
                      lineHeight: 1,
                    }}
                  >
                    {timePart}
                  </span>
                  <span
                    style={{
                      fontSize: 18,
                      fontWeight: "bold",
                      color: textSub,
                      fontFamily: "'Courier New',monospace",
                    }}
                  >
                    {ampm?.toLowerCase()}
                  </span>
                </div>
                {isDay ? (
                  <SunIcon darkMode={darkMode} />
                ) : (
                  <MoonIcon darkMode={darkMode} />
                )}
              </div>

              <div style={{ height: 1, background: divider, width: "100%" }} />

              {/* Row 1 — Conditions + Temp */}
              <div style={{ display: "flex", gap: 16 }}>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.14em",
                      color: textSub,
                      fontWeight: "bold",
                      fontFamily: "'Courier New',monospace",
                      marginBottom: 5,
                    }}
                  >
                    CONDITIONS
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "clamp(18px, 3vw, 24px)",
                        color: textMain,
                        fontWeight: "700",
                      }}
                    >
                      {cLabel}
                    </span>
                    <MiniBar
                      value={100 - clouds}
                      colors={["#f87040", "#f0b870"]}
                      darkMode={darkMode}
                    />
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.14em",
                      color: textSub,
                      fontWeight: "bold",
                      fontFamily: "'Courier New',monospace",
                      marginBottom: 5,
                    }}
                  >
                    TEMPERATURE
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "clamp(18px, 3vw, 24px)",
                        color: textMain,
                        fontWeight: "700",
                      }}
                    >
                      {tempDisp}
                    </span>
                    <MiniBar
                      value={Math.max(0, tempF - 20)}
                      max={90}
                      colors={
                        tempF < 50
                          ? ["#3b82f6", "#93c5fd"]
                          : ["#e04020", "#f09060"]
                      }
                      darkMode={darkMode}
                    />
                  </div>
                </div>
              </div>

              {/* Row 2 — Cloud height + Humidity */}
              <div style={{ display: "flex", gap: 16 }}>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.14em",
                      color: textSub,
                      fontWeight: "bold",
                      fontFamily: "'Courier New',monospace",
                      marginBottom: 5,
                    }}
                  >
                    CLOUD COVER
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "clamp(18px, 3vw, 24px)",
                        color: textMain,
                        fontWeight: "700",
                      }}
                    >
                      {clLabel}
                    </span>
                    <MiniBar
                      value={clouds}
                      colors={["#f87040", "#c8a0d0"]}
                      darkMode={darkMode}
                    />
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.14em",
                      color: textSub,
                      fontWeight: "bold",
                      fontFamily: "'Courier New',monospace",
                      marginBottom: 5,
                    }}
                  >
                    HUMIDITY
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "clamp(18px, 3vw, 24px)",
                        color: textMain,
                        fontWeight: "700",
                      }}
                    >
                      {humidity}%
                    </span>
                    <MiniBar
                      value={humidity}
                      colors={["#8090c8", "#b0c8e8"]}
                      darkMode={darkMode}
                    />
                  </div>
                </div>
              </div>

              <div style={{ height: 1, background: divider, width: "100%" }} />

              {/* Row 3 — Horizontal Bars (AQI & Visibility) */}
              <div
                style={{ display: "flex", flexDirection: "column", gap: 20 }}
              >
                {/* Horizontal AQI */}
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      marginBottom: 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 9,
                        letterSpacing: "0.14em",
                        color: textSub,
                        fontWeight: "bold",
                        fontFamily: "'Courier New',monospace",
                      }}
                    >
                      AIR QUALITY (US EPA)
                    </span>
                    <span
                      style={{
                        fontSize: "clamp(16px, 2.5vw, 22px)",
                        color: textMain,
                        fontWeight: "700",
                      }}
                    >
                      {airQuality !== null
                        ? `${airQuality} AQI · ${aqiInfo.label}`
                        : "--"}
                    </span>
                  </div>
                  <HorizontalBar
                    value={airQuality || 0}
                    max={300}
                    colors={aqiInfo.colors}
                    darkMode={darkMode}
                  />
                </div>

                {/* Horizontal Visibility */}
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      marginBottom: 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 9,
                        letterSpacing: "0.14em",
                        color: textSub,
                        fontWeight: "bold",
                        fontFamily: "'Courier New',monospace",
                      }}
                    >
                      FULL VISIBILITY
                    </span>
                    <span
                      style={{
                        fontSize: "clamp(16px, 2.5vw, 22px)",
                        color: textMain,
                        fontWeight: "700",
                      }}
                    >
                      {visibility}%
                    </span>
                  </div>
                  <HorizontalBar
                    value={visibility}
                    max={100}
                    colors={["#f8e8a0", "#d0c8e8"]}
                    darkMode={darkMode}
                  />
                </div>
              </div>

              {/* Footer row (Current) */}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div
                  style={{
                    fontSize: 9,
                    fontWeight: "bold",
                    color: textSub,
                    fontFamily: "'Courier New',monospace",
                    letterSpacing: "0.12em",
                  }}
                >
                  WIND · {windSpd}
                </div>
                <div
                  style={{
                    fontSize: 9,
                    fontWeight: "bold",
                    color: textSub,
                    fontFamily: "'Courier New',monospace",
                    letterSpacing: "0.12em",
                  }}
                >
                  FEELS LIKE · {feelsDisp}
                </div>
              </div>

              <div
                style={{
                  height: 1,
                  background: divider,
                  width: "100%",
                  margin: "10px 0",
                }}
              />

              {/* Upcoming Forecast Row */}
              <div>
                <div
                  style={{
                    fontSize: 10,
                    letterSpacing: "0.17em",
                    color: textSub,
                    fontWeight: "bold",
                    fontFamily: "'Courier New',monospace",
                    marginBottom: 16,
                  }}
                >
                  UPCOMING FORECAST
                </div>

                <div
                  style={{ display: "flex", flexDirection: "column", gap: 12 }}
                >
                  {forecast.length > 0 ? (
                    forecast.map((day, i) => {
                      const d = new Date((day.dt + w.timezone) * 1000);
                      const dayName = d.toLocaleDateString("en-US", {
                        weekday: "short",
                        timeZone: "UTC",
                      });
                      const minF = Math.round(day.main.temp_min);
                      const maxF = Math.round(day.main.temp_max);
                      const minD = unit === "F" ? `${minF}°` : `${fToC(minF)}°`;
                      const maxD = unit === "F" ? `${maxF}°` : `${fToC(maxF)}°`;
                      const cond = day.weather[0].main;

                      return (
                        <div
                          key={i}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                          }}
                        >
                          <span
                            style={{
                              fontSize: 16,
                              color: textMain,
                              fontWeight: "700",
                              width: 45,
                            }}
                          >
                            {dayName}
                          </span>
                          <div
                            style={{
                              flex: 1,
                              display: "flex",
                              justifyContent: "center",
                            }}
                          >
                            <SmallWeatherIcon
                              condition={cond}
                              darkMode={darkMode}
                            />
                          </div>
                          <div
                            style={{
                              display: "flex",
                              gap: 12,
                              width: 80,
                              justifyContent: "flex-end",
                              fontFamily: "'Courier New',monospace",
                            }}
                          >
                            <span
                              style={{ color: textSub, fontWeight: "bold" }}
                            >
                              {minD}
                            </span>
                            <span
                              style={{ color: textMain, fontWeight: "bold" }}
                            >
                              {maxD}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div
                      style={{
                        fontSize: 12,
                        color: textSub,
                        fontFamily: "'Courier New',monospace",
                      }}
                    >
                      Loading forecast...
                    </div>
                  )}
                </div>
              </div>

              {/* Credits */}
              <div
                style={{
                  textAlign: "center",
                  fontSize: 10,
                  fontWeight: "bold",
                  color: darkMode ? "#6b7280" : "#c0b8b0",
                  fontFamily: "'Courier New',monospace",
                  letterSpacing: "0.1em",
                  marginTop: "2vh",
                  lineHeight: 1.6,
                }}
              >
                <div>POWERED BY OPENWEATHERMAP</div>
                <div>
                  CREATED BY{" "}
                  <a
                    href="https://github.com/sohail700"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: "inherit",
                      textDecoration: "underline",
                      textUnderlineOffset: "2px",
                    }}
                  >
                    SOHAIL
                  </a>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
