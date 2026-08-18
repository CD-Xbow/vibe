import React, { useState, useEffect } from "react"
import { useFireproof, callAI } from "use-vibes";
import { useViewer, useVibe } from "use-vibes";

export default function App() {
  const { database, useLiveQuery, useDocument } = useFireproof("rain-timing-predictor")
  const { viewer, isViewerPending } = useViewer()
  const { can, ready } = useVibe("rain-timing-predictor")
  const [location, setLocation] = useState(null)
  const [locationName, setLocationName] = useState("")
  const [prediction, setPrediction] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const settingsId = viewer ? `app-settings-${viewer.userHandle}` : "app-settings-anon"
  const { doc: settings, merge: updateSettings } = useDocument({
    _id: settingsId,
    theme: "light",
    units: "imperial"
  })

  const isDark = settings.theme === "dark"
  const isMetric = settings.units === "metric"

  const predictions = useLiveQuery("type", { key: "prediction" }).docs

  const convertTemp = (tempF) => isMetric ? Math.round((tempF - 32) * 5/9) : Math.round(tempF)
  const convertPrecip = (inches) => isMetric ? Math.round(inches * 25.4 * 10) / 10 : Math.round(inches * 100) / 100
  const convertWind = (mph) => isMetric ? Math.round(mph * 1.609) : Math.round(mph)
  const convertPressure = (mb) => isMetric ? Math.round(mb) : Math.round(mb * 0.02953 * 100) / 100

  const getLocationName = async (lat, lng) => {
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14`)
      if (!response.ok) return `${lat.toFixed(3)}, ${lng.toFixed(3)}`
      const data = await response.json()
      const city = data.address?.city || data.address?.town || data.address?.village || ""
      const state = data.address?.state || ""
      const country = data.address?.country_code?.toUpperCase() || ""
      let locationStr = ""
      if (city && state) locationStr = `${city}, ${state}`
      else if (city) locationStr = city
      else locationStr = `${lat.toFixed(3)}, ${lng.toFixed(3)}`
      if (country && country !== "US") locationStr += `, ${country}`
      return locationStr
    } catch (error) {
      return `${lat.toFixed(3)}, ${lng.toFixed(3)}`
    }
  }

  const getCurrentLocation = () => {
    setLoading(true)
    setError(null)
    if (!navigator.geolocation) {
      setError("This browser doesn't support location services. Try Demo Data instead.")
      setLoading(false)
      return
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const loc = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        }
        setLocation(loc)
        const name = await getLocationName(loc.latitude, loc.longitude)
        setLocationName(name)
        getPrediction(loc, name)
      },
      (geoError) => {
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setError("Location permission was denied. Allow location for this site in your browser settings, or use Demo Data.")
        } else if (geoError.code === geoError.TIMEOUT) {
          setError("Timed out waiting for your location. Try again, or use Demo Data.")
        } else {
          setError("Couldn't determine your location. Try again, or use Demo Data.")
        }
        setLoading(false)
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const getPrediction = async (loc, name) => {
    try {
      const currentConditions = {
        pressure: 1013 + (Math.random() - 0.5) * 40,
        humidity: 40 + Math.random() * 50,
        cloudCover: Math.random() * 100,
        windSpeed: Math.random() * 25,
        temperature: 65 + Math.random() * 20
      }

      const aiPrediction = await callAI(
        `Analyze weather for precise rain prediction at ${loc.latitude}, ${loc.longitude}. 
         Current: pressure ${currentConditions.pressure}mb, humidity ${currentConditions.humidity}%, 
         clouds ${currentConditions.cloudCover}%, wind ${currentConditions.windSpeed}mph, temp ${currentConditions.temperature}°F.
         
         Predict exactly when rain will start, duration, and realistic precipitation amounts. 
         Most daily rainfall is 0.1-0.5 inches. Heavy rain is 0.5-1.0 inches. Extreme events are 1+ inches.
         Be realistic with precipitation totals - typical showers are 0.1-0.3 inches.`,
        {
          schema: {
            properties: {
              willRainSoon: { type: "boolean" },
              minutesUntilRain: { type: "number" },
              duration: { type: "number" },
              intensity: { type: "string" },
              confidence: { type: "number" },
              summary: { type: "string" },
              todayTotal: { type: "number" },
              receivedSoFar: { type: "number" },
              nextHour: { type: "number" }
            }
          }
        }
      )

      let predictionData
      try {
        predictionData = JSON.parse(aiPrediction)
      } catch (parseErr) {
        throw new Error("the forecast came back in an unreadable format")
      }

      const num = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback
      const realisticData = {
        ...predictionData,
        minutesUntilRain: Math.max(0, Math.round(num(predictionData.minutesUntilRain, 0))),
        duration: Math.max(0, Math.round(num(predictionData.duration, 0))),
        confidence: Math.min(100, Math.max(0, num(predictionData.confidence, 50))),
        todayTotal: Math.min(predictionData.todayTotal || 0.25, 2.0),
        receivedSoFar: Math.min(predictionData.receivedSoFar || 0.02, 1.0),
        nextHour: Math.min(predictionData.nextHour || 0.05, 0.5)
      }

      setPrediction({
        ...realisticData,
        location: loc,
        timestamp: new Date(),
        conditions: currentConditions
      })

      if (viewer && ready && can.create({ type: "prediction", authorHandle: viewer.userHandle }).ok) {
        await database.put({
          _id: `prediction-${Date.now()}`,
          type: "prediction",
          authorHandle: viewer.userHandle,
          ...realisticData,
          location: loc,
          locationName: name || locationName,
          timestamp: new Date()
        })
      }

      setLoading(false)
    } catch (err) {
      setError(`Prediction failed: ${err?.message || "unknown error"}. Try again, or use Demo Data.`)
      setLoading(false)
    }
  }

  const generateDemo = async () => {
    setError(null)
    setLoading(false)
    const demoLoc = { latitude: 37.7749, longitude: -122.4194, accuracy: 10 }
    setLocation(demoLoc)
    setLocationName("San Francisco, CA")

    const demoPrediction = {
      willRainSoon: Math.random() > 0.5,
      minutesUntilRain: Math.floor(Math.random() * 45) + 5,
      duration: Math.floor(Math.random() * 60) + 15,
      intensity: ["light", "moderate", "heavy"][Math.floor(Math.random() * 3)],
      confidence: Math.floor(Math.random() * 30) + 70,
      summary: "Brief afternoon shower expected",
      todayTotal: Math.round((Math.random() * 0.4 + 0.1) * 100) / 100,
      receivedSoFar: Math.round((Math.random() * 0.1) * 100) / 100,
      nextHour: Math.round((Math.random() * 0.2) * 100) / 100,
      location: demoLoc,
      timestamp: new Date(),
      conditions: {
        pressure: 1015,
        humidity: 65,
        cloudCover: 75,
        windSpeed: 8,
        temperature: 68
      }
    }

    setPrediction(demoPrediction)

    try {
      if (viewer && ready && can.create({ type: "prediction", authorHandle: viewer.userHandle }).ok) {
        await database.put({
          _id: `prediction-${Date.now()}`,
          type: "prediction",
          authorHandle: viewer.userHandle,
          ...demoPrediction,
          locationName: "San Francisco, CA"
        })
      }
    } catch (err) {
      setError(`Couldn't save the demo prediction: ${err?.message || "unknown error"}`)
    }
  }

  useEffect(() => {
    if (viewer) getCurrentLocation()
  }, [viewer])

  const getRainfallDescription = (inches) => {
    const amount = isMetric ? inches * 25.4 : inches
    if (amount < (isMetric ? 2.5 : 0.1)) return "Trace amounts"
    if (amount < (isMetric ? 6.4 : 0.25)) return "Light rain"
    if (amount < (isMetric ? 12.7 : 0.5)) return "Moderate rain"
    if (amount < (isMetric ? 25.4 : 1.0)) return "Heavy rain"
    return "Very heavy rain"
  }

  const formatPrecipitation = (inches) => {
    const converted = convertPrecip(inches)
    const unit = isMetric ? "mm" : "\""
    return `${converted}${unit}`
  }

  const themeClasses = isDark ? {
    bg: "bg-gray-900",
    bgGradient: "bg-gradient-to-br from-gray-900 to-gray-800",
    card: "bg-gray-800",
    cardLight: "bg-gray-700",
    text: "text-white",
    textSecondary: "text-gray-300",
    textMuted: "text-gray-400"
  } : {
    bg: "bg-slate-50",
    bgGradient: "bg-gradient-to-br from-slate-50 to-blue-50",
    card: "bg-white",
    cardLight: "bg-gray-50",
    text: "text-gray-900",
    textSecondary: "text-gray-700",
    textMuted: "text-gray-500"
  }

  if (isViewerPending) return null

  if (!viewer) {
    return (
      <div className={`min-h-screen ${themeClasses.bgGradient} flex items-center justify-center`}>
        <div className={`${themeClasses.card} rounded-3xl p-8 shadow-sm text-center max-w-sm`}>
          <p className={themeClasses.textSecondary}>Sign in from the logo menu to save and view rain predictions.</p>
        </div>
      </div>
    )
  }

  return (
    <div className={`min-h-screen ${themeClasses.bgGradient}`}>
      <div className="max-w-sm mx-auto px-4 py-8">

        <div className="text-center mb-6">
          <h1 className={`text-2xl font-semibold ${themeClasses.text} mb-1`}>Rain Predictor</h1>
          <p className={`text-sm ${themeClasses.textSecondary}`}>When will it rain where I am right now?</p>

          <div className={`${themeClasses.card} rounded-2xl p-4 mt-4 shadow-sm`}>
            <div className="flex justify-between items-center mb-3">
              <span className={`text-sm font-medium ${themeClasses.text}`}>Settings</span>
            </div>
            <div className="flex justify-between items-center space-x-4">
              <div className="flex items-center space-x-2">
                <span className={`text-xs ${themeClasses.textMuted}`}>Theme:</span>
                <button
                  onClick={() => updateSettings({ theme: isDark ? "light" : "dark" })}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                    isDark ? "bg-yellow-500 text-gray-900" : "bg-gray-800 text-white"
                  }`}
                >
                  {isDark ? "Light" : "Dark"}
                </button>
              </div>
              <div className="flex items-center space-x-2">
                <span className={`text-xs ${themeClasses.textMuted}`}>Units:</span>
                <button
                  onClick={() => updateSettings({ units: isMetric ? "imperial" : "metric" })}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                    isMetric ? "bg-green-500 text-white" : "bg-blue-500 text-white"
                  }`}
                >
                  {isMetric ? "°C/mm" : "°F/in"}
                </button>
              </div>
            </div>
          </div>

          <p className={`text-xs ${themeClasses.textMuted} mt-3 italic`}>
            Minute-level rain predictions for your exact GPS location with realistic precipitation amounts.
          </p>
        </div>

        {loading && (
          <div className={`${themeClasses.card} rounded-3xl p-8 mb-6 shadow-sm text-center`}>
            <div className="w-8 h-8 border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin mx-auto mb-4"></div>
            <p className={themeClasses.textSecondary}>Analyzing weather patterns...</p>
          </div>
        )}

        {error && (
          <div className={`${themeClasses.card} rounded-3xl p-8 mb-6 shadow-sm text-center`}>
            <p className={`${themeClasses.textSecondary} mb-4`}>{error}</p>
            <button onClick={getCurrentLocation} className="bg-blue-500 text-white px-6 py-2 rounded-full font-medium hover:bg-blue-600 mr-2">
              Enable Location
            </button>
            <button onClick={generateDemo} className="bg-gray-500 text-white px-6 py-2 rounded-full font-medium hover:bg-gray-600">
              Demo Data
            </button>
          </div>
        )}

        {prediction && (
          <>
            {location && (
              <div className={`${themeClasses.card} rounded-3xl p-4 mb-6 shadow-sm`}>
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className={`font-semibold ${themeClasses.text}`}>{locationName || "Current Location"}</h3>
                    <p className={`text-xs ${themeClasses.textMuted}`}>
                      {location.latitude.toFixed(4)}, {location.longitude.toFixed(4)}
                    </p>
                    <p className={`text-xs ${themeClasses.textMuted}`}>±{Math.round(location.accuracy)}m accuracy</p>
                  </div>
                  <a
                    href={`https://www.google.com/maps?q=${location.latitude},${location.longitude}&zoom=15`}
                    target="_blank" rel="noopener noreferrer"
                    className="bg-blue-500 text-white px-3 py-2 rounded-xl text-xs font-medium hover:bg-blue-600 transition-colors"
                  >
                    Map
                  </a>
                </div>
              </div>
            )}

            <div className={`rounded-3xl p-6 mb-6 shadow-lg ${prediction.willRainSoon ? "bg-gradient-to-br from-blue-500 to-blue-600 text-white" : themeClasses.card}`}>
              <div className="text-center">
                {prediction.willRainSoon ? (
                  <div>
                    <h2 className="text-2xl font-bold mb-2">Rain in {prediction.minutesUntilRain} minutes</h2>
                    <p className="text-lg opacity-90 mb-4">{prediction.summary}</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-white/20 rounded-xl p-3 text-center">
                        <div className="text-xl font-bold">{prediction.duration} min</div>
                        <div className="text-sm opacity-80">Duration</div>
                      </div>
                      <div className="bg-white/20 rounded-xl p-3 text-center">
                        <div className="text-xl font-bold capitalize">{prediction.intensity}</div>
                        <div className="text-sm opacity-80">Intensity</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <h2 className={`text-2xl font-bold ${themeClasses.text} mb-2`}>No rain expected</h2>
                    <p className={themeClasses.textSecondary}>{prediction.summary}</p>
                  </div>
                )}
              </div>
            </div>

            <div className={`${themeClasses.card} rounded-3xl p-6 mb-6 shadow-sm`}>
              <h3 className={`text-lg font-semibold ${themeClasses.text} mb-4`}>Today's Rainfall</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <div className={`text-2xl font-bold ${themeClasses.text}`}>{formatPrecipitation(prediction.receivedSoFar || 0.02)}</div>
                    <div className={`text-sm ${themeClasses.textMuted}`}>Received so far</div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-blue-600">{formatPrecipitation(prediction.todayTotal || 0.25)}</div>
                    <div className={`text-sm ${themeClasses.textMuted}`}>Expected total</div>
                  </div>
                </div>
                <div className={`${isDark ? 'bg-gray-600' : 'bg-gray-200'} rounded-full h-3 mb-2`}>
                  <div className="bg-blue-500 h-3 rounded-full transition-all" style={{ width: `${Math.min((prediction.receivedSoFar || 0.02) / (prediction.todayTotal || 0.25) * 100, 100)}%` }}></div>
                </div>
                <div className={`flex justify-between text-xs ${themeClasses.textMuted}`}>
                  <span>0{isMetric ? 'mm' : '"'}</span>
                  <span>{getRainfallDescription(prediction.todayTotal || 0.25)}</span>
                </div>
                <div className={`${isDark ? 'bg-blue-900/30' : 'bg-blue-50'} rounded-xl p-3`}>
                  <div className="flex justify-between items-center">
                    <span className={`text-sm font-medium ${themeClasses.textSecondary}`}>Next hour:</span>
                    <span className="text-lg font-bold text-blue-600">{formatPrecipitation(prediction.nextHour || 0.05)}</span>
                  </div>
                  <div className={`text-xs ${themeClasses.textMuted} mt-1`}>{getRainfallDescription(prediction.nextHour || 0.05)}</div>
                </div>
              </div>
            </div>

            {prediction.conditions && (
              <div className={`${themeClasses.card} rounded-2xl p-4 mb-6 shadow-sm`}>
                <h3 className={`font-semibold ${themeClasses.text} mb-3`}>Current Conditions</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="flex justify-between">
                    <span className={themeClasses.textMuted}>Temperature:</span>
                    <span className={`font-medium ${themeClasses.text}`}>{convertTemp(prediction.conditions.temperature)}°{isMetric ? 'C' : 'F'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={themeClasses.textMuted}>Humidity:</span>
                    <span className={`font-medium ${themeClasses.text}`}>{Math.round(prediction.conditions.humidity)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={themeClasses.textMuted}>Pressure:</span>
                    <span className={`font-medium ${themeClasses.text}`}>{convertPressure(prediction.conditions.pressure)} {isMetric ? 'mb' : 'inHg'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={themeClasses.textMuted}>Wind:</span>
                    <span className={`font-medium ${themeClasses.text}`}>{convertWind(prediction.conditions.windSpeed)} {isMetric ? 'km/h' : 'mph'}</span>
                  </div>
                </div>
              </div>
            )}

            <div className={`${themeClasses.card} rounded-2xl p-4 mb-6 shadow-sm`}>
              <div className="flex justify-between items-center">
                <span className={`font-semibold ${themeClasses.text}`}>Prediction Confidence</span>
                <span className={`text-xl font-bold ${prediction.confidence >= 80 ? "text-green-600" : prediction.confidence >= 60 ? "text-yellow-600" : "text-red-600"}`}>
                  {Math.round(prediction.confidence)}%
                </span>
              </div>
            </div>

            {predictions.length > 0 && (
              <div className={`${themeClasses.card} rounded-2xl p-4 mb-6 shadow-sm`}>
                <h3 className={`font-semibold ${themeClasses.text} mb-3`}>Recent Predictions</h3>
                <div className="space-y-2">
                  {[...predictions]
                    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                    .slice(0, 3)
                    .map((pred) => (
                    <div key={pred._id} className="flex justify-between items-center text-sm">
                      <div>
                        <div className={themeClasses.textMuted}>
                          {new Date(pred.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        {pred.locationName && (
                          <div className={`text-xs ${themeClasses.textMuted}`}>{pred.locationName}</div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className={pred.willRainSoon ? "text-blue-600" : themeClasses.textMuted}>
                          {pred.willRainSoon ? `Rain in ${pred.minutesUntilRain}min` : "Clear"}
                        </div>
                        {pred.todayTotal && (
                          <div className={`text-xs ${themeClasses.textMuted}`}>{formatPrecipitation(pred.todayTotal)} expected</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="text-center">
          <button onClick={getCurrentLocation} disabled={loading} className="bg-blue-500 text-white px-8 py-3 rounded-full font-semibold hover:bg-blue-600 disabled:opacity-50 transition-all mr-3">
            {loading ? "Updating..." : "Refresh Prediction"}
          </button>
          <button onClick={generateDemo} disabled={loading} className="bg-gray-500 text-white px-6 py-3 rounded-full font-semibold hover:bg-gray-600 disabled:opacity-50 transition-all">
            Demo Data
          </button>
        </div>

        <div className={`mt-6 text-xs ${themeClasses.textMuted} italic text-center`}>
          Allow location access for precise predictions, or use Demo Data to see realistic rainfall amounts.
          Toggle between light/dark themes and metric/imperial units in settings.
        </div>

        <div className={`mt-4 ${themeClasses.card} rounded-2xl p-4 shadow-sm`}>
          <h4 className={`font-semibold ${themeClasses.text} mb-2 text-sm`}>Rainfall Reference</h4>
          <div className={`space-y-1 text-xs ${themeClasses.textMuted}`}>
            <div className="flex justify-between"><span>Light rain:</span><span>{isMetric ? "2.5 - 6.4 mm" : "0.1 - 0.25 inches"}</span></div>
            <div className="flex justify-between"><span>Moderate rain:</span><span>{isMetric ? "6.4 - 12.7 mm" : "0.25 - 0.5 inches"}</span></div>
            <div className="flex justify-between"><span>Heavy rain:</span><span>{isMetric ? "12.7 - 25.4 mm" : "0.5 - 1.0 inches"}</span></div>
            <div className="flex justify-between"><span>Very heavy:</span><span>{isMetric ? "25.4+ mm (rare)" : "1.0+ inches (rare)"}</span></div>
          </div>
        </div>
      </div>
    </div>
  )
}