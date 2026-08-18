import React, { useState, useEffect, useRef } from "react";
import { useFireproof } from "use-vibes";


export default function App() {
  const { useDocument, useLiveQuery, database } = useFireproof(
    "starship-relativity-db"
  );
  const { doc, merge } = useDocument({
    type: "input",
    accValue: 1,
    accUnit: "g",
    distValue: 1,
    distUnit: "ly",
    massKg: "",
  });
  const { docs: tripsRaw } =
    useLiveQuery("type", { key: "trip", descending: true }) || { docs: [] };
  // Every trip doc shares the same index key ("trip"), so `descending` does not
  // order them by time — sort explicitly so "latest" really is the newest.
  const trips = (tripsRaw || [])
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const [error, setError] = useState("");
  const [isCalculating, setIsCalculating] = useState(false);
  const [filter, setFilter] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);

  // One shared toast timer, cleared on unmount so it can't fire on a dead component.
  function showToast(msg, ms = 2500) {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), ms);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const link = document.createElement("link");
    link.href =
      "https://fonts.googleapis.com/css2?family=Teko:wght@300;400;500;700&display=swap";
    link.rel = "stylesheet";
    document.head.appendChild(link);
    return () => {
      document.head.removeChild(link);
    };
  }, []);

  const C = 299792458; // m/s
  const G = 9.80665; // m/s^2
  const AU = 1.495978707e11; // m
  const LY = 9.4607304725808e15; // m
  const SEC_PER_YEAR = 31557600; // 365.25 days

  function toAccMS2(value, unit) {
    const v = parseFloat(value);
    if (!isFinite(v)) return NaN;
    if (unit === "g") return v * G;
    return v; // m/s^2
  }

  function toMeters(value, unit) {
    const v = parseFloat(value);
    if (!isFinite(v)) return NaN;
    if (unit === "km") return v * 1e3;
    if (unit === "au") return v * AU;
    return v * LY; // ly
  }

  function formatSeconds(totalSeconds) {
    if (!isFinite(totalSeconds)) return "-";
    const sign = totalSeconds < 0 ? "-" : "";
    let s = Math.abs(totalSeconds);
    const years = Math.floor(s / SEC_PER_YEAR);
    s -= years * SEC_PER_YEAR;
    const days = Math.floor(s / 86400);
    s -= days * 86400;
    const hours = Math.floor(s / 3600);
    s -= hours * 3600;
    const minutes = Math.floor(s / 60);
    s -= minutes * 60;
    const seconds = Math.floor(s);
    const parts = [];
    if (years) parts.push(`${years}y`);
    if (days) parts.push(`${days}d`);
    parts.push(`${hours}h`, `${minutes}m`, `${seconds}s`);
    return sign + parts.join(" ");
  }

  function formatNum(n, digits = 3) {
    if (!isFinite(n)) return "-";
    if (Math.abs(n) >= 1e6 || Math.abs(n) < 1e-2) {
      return n.toExponential(digits);
    }
    return n.toLocaleString(undefined, { maximumFractionDigits: digits });
  }

  function formatEnergyJoules(J) {
    if (!isFinite(J)) return "-";
    const units = [
      { u: "J", v: 1 },
      { u: "kJ", v: 1e3 },
      { u: "MJ", v: 1e6 },
      { u: "GJ", v: 1e9 },
      { u: "TJ", v: 1e12 },
      { u: "PJ", v: 1e15 },
      { u: "EJ", v: 1e18 },
    ];
    let chosen = units[0];
    for (let i = units.length - 1; i >= 0; i--) {
      if (J >= units[i].v) {
        chosen = units[i];
        break;
      }
    }
    return `${formatNum(J / chosen.v, 3)} ${chosen.u}`;
  }

  function computeTrip(accMS2, distanceM, massKg) {
    const alpha = accMS2;
    const D = distanceM;
    if (!(alpha > 0) || !(D > 0))
      return { error: "Invalid parameters for relativistic solution." };
    // Half the trip is spent accelerating, half decelerating.
    // Solve d = (c^2/alpha)(sqrt(1 + (alpha t / c)^2) - 1) for t directly:
    //   t_half = sqrt((d/c)^2 + 2d/alpha)
    // This form stays accurate for small distances, where the older
    // acosh(1 + alpha*d/c^2) route loses all precision (1 + tiny === 1).
    const d = D / 2;
    const t_half = Math.sqrt((d / C) * (d / C) + (2 * d) / alpha); // coordinate time half
    const u = (alpha * t_half) / C; // sinh(rapidity)
    const theta = Math.asinh(u);
    const tau_half = (C / alpha) * theta; // proper time half
    const tau_total = 2 * tau_half;
    const t_total = 2 * t_half;
    const gamma = Math.sqrt(1 + u * u);
    const beta = u / gamma;
    const vmax = C * beta;
    let KE = null;
    if (massKg && isFinite(parseFloat(massKg)) && parseFloat(massKg) > 0) {
      KE = (gamma - 1) * parseFloat(massKg) * C * C;
    }
    return {
      tau_seconds: tau_total,
      t_seconds: t_total,
      vmax,
      beta,
      gamma,
      KE,
      theta,
      error: null,
    };
  }

  async function handleCalculate(e) {
    e && e.preventDefault();
    setError("");
    setIsCalculating(true);
    try {
      const accMS2 = toAccMS2(doc.accValue, doc.accUnit);
      const distanceM = toMeters(doc.distValue, doc.distUnit.toLowerCase());
      const mass = doc.massKg ? parseFloat(doc.massKg) : null;

      if (!isFinite(accMS2) || accMS2 <= 0) {
        setError("Acceleration must be a positive number.");
        setIsCalculating(false);
        return;
      }
      if (!isFinite(distanceM) || distanceM <= 0) {
        setError("Distance must be a positive number.");
        setIsCalculating(false);
        return;
      }
      const out = computeTrip(accMS2, distanceM, mass);
      if (out.error) {
        setError(out.error);
        setIsCalculating(false);
        return;
      }

      const resultDoc = {
        type: "trip",
        createdAt: Date.now(),
        input: {
          accValue: parseFloat(doc.accValue),
          accUnit: doc.accUnit,
          distValue: parseFloat(doc.distValue),
          distUnit: doc.distUnit,
          massKg: mass || "",
        },
        computed: {
          tau_seconds: out.tau_seconds,
          t_seconds: out.t_seconds,
          vmax: out.vmax,
          beta: out.beta,
          gamma: out.gamma,
          KE: out.KE,
        },
      };
      await database.put(resultDoc);
      showToast("Calculation saved to history", 2500);
    } catch (err) {
      console.error("Calculation error:", err);
      setError(
        err && err.message
          ? `Could not save the calculation: ${err.message}`
          : "An unexpected error occurred."
      );
    } finally {
      setIsCalculating(false);
    }
  }

  function autofillExample() {
    merge({
      accValue: 1,
      accUnit: "g",
      distValue: 4.37,
      distUnit: "ly",
      massKg: 1e6,
    });
    setError("");
  }

  async function clearHistory() {
    if (!trips || trips.length === 0) {
      showToast("History already empty", 2000);
      return;
    }
    const ok = window.confirm(
      `Delete ${trips.length} record(s) from history? This cannot be undone.`
    );
    if (!ok) return;
    try {
      for (const t of trips) {
        if (t && t._id) {
          // eslint-disable-next-line no-await-in-loop
          await database.del(t._id);
        }
      }
      showToast("History cleared", 2000);
    } catch (err) {
      setError("Failed to clear history.");
    }
  }

  function exportDataAsText() {
    try {
      const dataToExport = (trips || []).map((t) => {
        return {
          id: t._id,
          createdAt: new Date(t.createdAt).toISOString(),
          input: t.input,
          computed: t.computed,
        };
      });
      const text = JSON.stringify(dataToExport, null, 2);
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `starship_trips_${Date.now()}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Export started", 2000);
    } catch (err) {
      setError("Failed to export data.");
    }
  }

  const latest = trips && trips.length > 0 ? trips[0] : null;
  const filteredTrips = (trips || []).filter((t) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    const s = JSON.stringify(t).toLowerCase();
    return s.includes(q);
  });

  return (
    <div
      className="min-h-screen bg-black p-6 sm:p-8"
      style={{ fontFamily: "'Teko', ui-sans-serif, system-ui" }}
    >
      <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8">
        {/* SIMPLE HEADER (not floating) */}
        <div className="w-full">
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-4xl sm:text-5xl font-light tracking-wide text-orange-400">
                STARSHIP RELATIVITY CALCULATOR
              </h1>
              <p className="italic text-[#fafafa]/80 text-lg sm:text-xl mt-1">
                Enter acceleration and distance; compute ship time, Earth time,
                maximum velocity, and optional kinetic energy (midpoint
                flip-and-burn).
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowHelp(true)}
                className="px-6 py-3 rounded-full bg-[#cfe8ff] text-[#212121] border-2 border-[#212121] shadow-xl hover:scale-105 hover:shadow-2xl transition-all duration-300"
              >
                Help
              </button>
              <button
                onClick={exportDataAsText}
                className="px-6 py-3 rounded-full bg-[#fff3bf] text-[#212121] border-2 border-[#212121] shadow-xl hover:scale-105 hover:shadow-2xl transition-all duration-300"
              >
                Export
              </button>
              <button
                onClick={clearHistory}
                className="px-6 py-3 rounded-full bg-[#ffd6d6] text-[#212121] border-2 border-[#212121] shadow-xl hover:scale-105 hover:shadow-2xl transition-all duration-300"
              >
                Clear History
              </button>
            </div>
          </div>
        </div>

        {/* Main panel */}
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Input Card */}
          <div className="lg:col-span-5">
            <div
              className="rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-300 border-4 border-[#212121] bg-[#fafafa] p-6 sm:p-8"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-3xl font-light text-[#212121]">Input</h2>
                <div className="flex gap-2">
                  <button
                    onClick={autofillExample}
                    className="px-5 py-2 rounded-full bg-[#cfe8ff] text-[#212121] border-2 border-[#212121] hover:scale-105 transition-all duration-300"
                  >
                    Quick Fill
                  </button>
                  <button
                    onClick={() => {
                      merge({ accValue: "", distValue: "", massKg: "" });
                      setError("");
                    }}
                    className="px-5 py-2 rounded-full bg-[#ffd6d6] text-[#212121] border-2 border-[#212121] hover:scale-105 transition-all duration-300"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <form onSubmit={handleCalculate} className="space-y-4">
                {/* Acceleration */}
                <div>
                  <label className="block text-xl text-[#212121] mb-2">
                    Acceleration
                  </label>
                  <div className="grid grid-cols-12 gap-3">
                    <input
                      aria-label="Acceleration value"
                      inputMode="decimal"
                      className="col-span-7 sm:col-span-8 px-4 py-3 rounded-xl border-2 border-[#212121] focus:outline-none focus:ring-4 focus:ring-[#1976d2]/30"
                      placeholder="e.g. 1"
                      value={doc.accValue}
                      onChange={(e) => merge({ accValue: e.target.value })}
                    />
                    <div className="col-span-5 sm:col-span-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => merge({ accUnit: "g" })}
                        className={`flex-1 px-4 py-3 rounded-full border-2 border-[#212121] ${
                          doc.accUnit === "g" ? "bg-[#cfe8ff]" : "bg-white"
                        } text-[#212121] hover:scale-105 transition-all duration-300`}
                      >
                        g
                      </button>
                      <button
                        type="button"
                        onClick={() => merge({ accUnit: "m/s^2" })}
                        className={`flex-1 px-4 py-3 rounded-full border-2 border-[#212121] ${
                          doc.accUnit === "m/s^2" ? "bg-[#cfe8ff]" : "bg-white"
                        } text-[#212121] hover:scale-105 transition-all duration-300`}
                      >
                        m/s²
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-[#212121]/70 mt-1">
                    1 g = 9.80665 m/s²
                  </p>
                </div>

                {/* Distance */}
                <div>
                  <label className="block text-xl text-[#212121] mb-2">
                    Distance
                  </label>
                  <div className="grid grid-cols-12 gap-3">
                    <input
                      aria-label="Distance value"
                      inputMode="decimal"
                      className="col-span-7 sm:col-span-8 px-4 py-3 rounded-xl border-2 border-[#212121] focus:outline-none focus:ring-4 focus:ring-[#1976d2]/30"
                      placeholder="e.g. 4.37"
                      value={doc.distValue}
                      onChange={(e) => merge({ distValue: e.target.value })}
                    />
                    <div className="col-span-5 sm:col-span-4 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => merge({ distUnit: "km" })}
                        className={`px-3 py-3 rounded-full border-2 border-[#212121] ${
                          doc.distUnit.toLowerCase() === "km"
                            ? "bg-[#fff3bf]"
                            : "bg-white"
                        } text-[#212121] hover:scale-105 transition-all duration-300`}
                      >
                        km
                      </button>
                      <button
                        type="button"
                        onClick={() => merge({ distUnit: "au" })}
                        className={`px-3 py-3 rounded-full border-2 border-[#212121] ${
                          doc.distUnit.toLowerCase() === "au"
                            ? "bg-[#fff3bf]"
                            : "bg-white"
                        } text-[#212121] hover:scale-105 transition-all duration-300`}
                      >
                        AU
                      </button>
                      <button
                        type="button"
                        onClick={() => merge({ distUnit: "ly" })}
                        className={`px-3 py-3 rounded-full border-2 border-[#212121] ${
                          doc.distUnit.toLowerCase() === "ly"
                            ? "bg-[#fff3bf]"
                            : "bg-white"
                        } text-[#212121] hover:scale-105 transition-all duration-300`}
                      >
                        ly
                      </button>
                    </div>
                  </div>
                </div>

                {/* Optional mass */}
                <div>
                  <label className="block text-xl text-[#212121] mb-2">
                    Mass (optional, kg)
                  </label>
                  <input
                    aria-label="Mass in kilograms (optional)"
                    inputMode="decimal"
                    className="w-full px-4 py-3 rounded-xl border-2 border-[#212121] focus:outline-none focus:ring-4 focus:ring-[#d32f2f]/20"
                    placeholder="e.g. 1000000"
                    value={doc.massKg}
                    onChange={(e) => merge({ massKg: e.target.value })}
                  />
                  <p className="text-sm text-[#212121]/70 mt-1">
                    If provided, maximum kinetic energy at midpoint will be
                    computed.
                  </p>
                </div>

                {error && (
                  <div className="rounded-xl border-2 border-[#212121] bg-[#ffd6d6] text-[#212121] px-4 py-3">
                    {error}
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    onClick={handleCalculate}
                    disabled={isCalculating}
                    className="px-8 py-3 rounded-full bg-[#e3ffe3] text-[#212121] border-2 border-[#212121] shadow-xl hover:scale-105 hover:shadow-2xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isCalculating ? "Calculating..." : "Calculate"}
                  </button>
                </div>

                <div className="mt-4 text-sm text-[#212121]/70">
                  <em>
                    Profile: constant proper acceleration to midpoint,
                    instantaneous flip, constant proper deceleration to rest at
                    destination.
                  </em>
                </div>
              </form>
            </div>
          </div>

          {/* Results Card */}
          <div className="lg:col-span-7">
            <div
              className="rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-300 border-4 border-[#212121] bg-[#fafafa] p-6 sm:p-8"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-3xl font-light text-[#212121]">Result</h2>
              </div>

              {latest ? (
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="rounded-xl border-2 border-[#212121] bg-white p-4">
                      <div className="text-xl text-[#212121]/80">Ship Time</div>
                      <div className="text-3xl text-[#212121]">
                        {formatSeconds(latest.computed.tau_seconds)}
                      </div>
                      <div className="text-base text-[#212121]/60">
                        {formatNum(latest.computed.tau_seconds / SEC_PER_YEAR, 6)}{" "}
                        years
                      </div>
                    </div>
                    <div className="rounded-xl border-2 border-[#212121] bg-white p-4">
                      <div className="text-xl text-[#212121]/80">Earth Time</div>
                      <div className="text-3xl text-[#212121]">
                        {formatSeconds(latest.computed.t_seconds)}
                      </div>
                      <div className="text-base text-[#212121]/60">
                        {formatNum(latest.computed.t_seconds / SEC_PER_YEAR, 6)}{" "}
                        years
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl border-2 border-[#212121] bg-white p-4">
                      <div className="text-xl text-[#212121]/80">Max Velocity</div>
                      <div className="text-3xl text-[#212121]">
                        {formatNum(latest.computed.vmax / 1000, 3)} km/s
                      </div>
                      <div className="text-base text-[#212121]/60">
                        {formatNum(latest.computed.beta * 100, 6)}% of c • γ ={" "}
                        {formatNum(latest.computed.gamma, 6)}
                      </div>
                    </div>

                    <div className="rounded-xl border-2 border-[#212121] bg-white p-4">
                      <div className="text-xl text-[#212121]/80">
                        Max Kinetic Energy
                      </div>
                      <div className="text-3xl text-[#212121]">
                        {latest.computed.KE ? formatEnergyJoules(latest.computed.KE) : "–"}
                      </div>
                      <div className="text-base text-[#212121]/60">
                        {latest.input.massKg
                          ? `${formatNum(latest.input.massKg)} kg mass`
                          : "Provide mass to compute"}
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2 rounded-xl border-2 border-[#212121] bg-white p-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <div className="text-sm text-[#212121]/70">Acceleration</div>
                        <div className="text-xl text-[#212121]">
                          {formatNum(latest.input.accValue)} {latest.input.accUnit}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-[#212121]/70">Distance</div>
                        <div className="text-xl text-[#212121]">
                          {formatNum(latest.input.distValue)} {latest.input.distUnit}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-[#212121]/70">Mass</div>
                        <div className="text-xl text-[#212121]">
                          {latest.input.massKg ? `${formatNum(latest.input.massKg)} kg` : "–"}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-[#212121]/70">Profile</div>
                        <div className="text-xl text-[#212121]">
                          Half accelerate • Flip • Half decelerate
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-[#212121] bg-white p-6 text-[#212121]">
                  No calculations yet. Enter values and press Calculate.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* History */}
        <div
          className="rounded-2xl shadow-xl hover:shadow-2xl transition-all duration-300 border-4 border-[#212121] bg-[#fafafa] p-6 sm:p-8"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-3xl font-light text-[#212121]">History</h3>
            <div className="flex gap-3">
              <input
                aria-label="Search history"
                className="px-4 py-2 rounded-full border-2 border-[#212121] bg-white text-[#212121] focus:outline-none focus:ring-4 focus:ring-[#1976d2]/30"
                placeholder="Filter history..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <button
                onClick={exportDataAsText}
                className="px-4 py-2 rounded-full bg-[#fff3bf] text-[#212121] border-2 border-[#212121] hover:scale-105 transition-all duration-300"
              >
                Export
              </button>
              <button
                onClick={clearHistory}
                className="px-4 py-2 rounded-full bg-[#ffd6d6] text-[#212121] border-2 border-[#212121] hover:scale-105 transition-all duration-300"
              >
                Clear
              </button>
            </div>
          </div>

          {(filteredTrips || []).length === 0 ? (
            <div className="rounded-xl border-2 border-[#212121] bg-white p-6 text-[#212121]">
              History is empty.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left border-4 border-[#212121] rounded-xl overflow-hidden">
                <thead className="bg-[#212121] text-[#fafafa] text-xl">
                  <tr>
                    <th className="px-4 py-3 border-r-4 border-[#212121]">Date</th>
                    <th className="px-4 py-3 border-r-4 border-[#212121]">Accel</th>
                    <th className="px-4 py-3 border-r-4 border-[#212121]">Distance</th>
                    <th className="px-4 py-3 border-r-4 border-[#212121]">Ship Time</th>
                    <th className="px-4 py-3 border-r-4 border-[#212121]">Earth Time</th>
                    <th className="px-4 py-3">vmax</th>
                  </tr>
                </thead>
                <tbody className="text-[#212121] text-xl">
                  {filteredTrips.map((t, i) => (
                    <tr
                      key={t._id}
                      className={i % 2 === 0 ? "bg-white" : "bg-[#f3f3f3]"}
                    >
                      <td className="px-4 py-3 border-r-4 border-[#212121] whitespace-nowrap">
                        {new Date(t.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 border-r-4 border-[#212121]">
                        {formatNum(t.input.accValue)} {t.input.accUnit}
                      </td>
                      <td className="px-4 py-3 border-r-4 border-[#212121]">
                        {formatNum(t.input.distValue)} {t.input.distUnit}
                      </td>
                      <td className="px-4 py-3 border-r-4 border-[#212121]">
                        {formatNum(t.computed.tau_seconds / SEC_PER_YEAR, 6)} y
                      </td>
                      <td className="px-4 py-3 border-r-4 border-[#212121]">
                        {formatNum(t.computed.t_seconds / SEC_PER_YEAR, 6)} y
                      </td>
                      <td className="px-4 py-3">
                        {formatNum(t.computed.beta * 100, 6)}% c
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-sm text-[#fafafa]/70 mt-2">
                Tip: Click Calculate again with the same inputs to record a new
                entry.
              </div>
            </div>
          )}
        </div>

        {/* Decorative LCARS-like bands */}
        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-6 h-4 rounded-full bg-[#cfe8ff] shadow-xl"></div>
          <div className="col-span-3 h-4 rounded-full bg-[#fff3bf] shadow-xl"></div>
          <div className="col-span-3 h-4 rounded-full bg-[#ffd6d6] shadow-xl"></div>
        </div>
      </div>

      {/* Footer message */}
      <footer className="mt-8 max-w-6xl mx-auto text-center">
        <div
          className="inline-block rounded-xl px-6 py-3 bg-[#111111] text-[#fafafa] border-2 border-[#212121] shadow-xl"
        >
          Made with Vibes despite great aggravation by CD Xbow
        </div>
      </footer>

      {/* TOAST */}
      {toast && (
        <div className="fixed right-6 bottom-6 z-50">
          <div className="rounded-xl bg-[#222222] text-[#fafafa] px-4 py-2 shadow-2xl">
            {toast}
          </div>
        </div>
      )}

      {/* HELP MODAL */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowHelp(false)}
          aria-modal="true"
          role="dialog"
          aria-labelledby="help-title"
        >
          <div
            className="relative w-full max-w-4xl h-[80vh] bg-[#fafafa] border-4 border-[#212121] rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2 border-b-4 border-[#212121] bg-[#fff3bf]">
              <h4 id="help-title" className="text-2xl font-light text-[#212121]">
                Help
              </h4>
              <button
                onClick={() => setShowHelp(false)}
                className="px-4 py-2 rounded-full bg-[#ffd6d6] text-[#212121] border-2 border-[#212121] hover:scale-105 transition-all duration-300"
              >
                Close
              </button>
            </div>
            <div className="w-full h-[calc(100%-3.5rem)] overflow-y-auto px-6 py-4 text-[#212121] space-y-4">
              <section>
                <h5 className="text-xl font-semibold">1. Introduction</h5>
                <p>
                  The Relativity Calculator simulates an interstellar voyage under
                  constant acceleration: the ship accelerates for the first half of
                  the trip, turns over at the midpoint, and decelerates to a full stop
                  at the destination. It uses relativistic physics to show how much
                  time passes aboard the ship versus on Earth.
                </p>
              </section>
              <section>
                <h5 className="text-xl font-semibold">2. Using the calculator</h5>
                <ul className="list-disc pl-6 space-y-1">
                  <li><strong>Acceleration</strong> — in m/s² or in G (1 G ≈ 9.80665 m/s²).</li>
                  <li><strong>Distance</strong> — one-way, in km, AU or light-years.</li>
                  <li><strong>Mass (optional)</strong> — ship mass in kg, for maximum kinetic energy.</li>
                </ul>
                <p className="mt-2">
                  Outputs: ship time, Earth time, maximum velocity, and (with a mass)
                  maximum relativistic kinetic energy. Quick Fill loads a demo voyage,
                  Calculate runs the simulation, Clear History drops saved voyages, and
                  Export Data saves the voyage history.
                </p>
              </section>
              <section>
                <h5 className="text-xl font-semibold">3. Distances in space</h5>
                <ul className="list-disc pl-6 space-y-1">
                  <li>Earth–Moon: 384,400 km (0.00257 AU) — 1.28 light-seconds</li>
                  <li>Earth–Sun: 149,597,870 km (1.00 AU) — 8.3 light-minutes</li>
                  <li>Mars (avg): 225 million km (1.51 AU) — 12.5 light-minutes</li>
                  <li>Jupiter (avg): 778 million km (5.20 AU) — 43.2 light-minutes</li>
                  <li>Saturn (avg): 1.429 billion km (9.54 AU) — 1.3 light-hours</li>
                  <li>Neptune (avg): 4.498 billion km (30.1 AU) — 4.2 light-hours</li>
                  <li>Pluto (avg): 5.906 billion km (39.5 AU) — 5.5 light-hours</li>
                  <li>Proxima Centauri: 268,770 AU — 4.24 light-years</li>
                  <li>Barnard&rsquo;s Star: 393,000 AU — 5.96 light-years</li>
                  <li>Wolf 359: 508,000 AU — 7.78 light-years</li>
                </ul>
              </section>
              <section>
                <h5 className="text-xl font-semibold">4. Relativity explained</h5>
                <p>
                  As the ship approaches relativistic speeds, time aboard runs slow
                  relative to Earth, so the crew ages less than everyone back home.
                  The midpoint turnaround is treated as instantaneous here for clarity.
                  The ship never reaches light speed — it only approaches it
                  asymptotically — and velocity and energy both use the relativistic
                  equations.
                </p>
              </section>
              <section>
                <h5 className="text-xl font-semibold">5. Enjoy</h5>
                <p>
                  Modelled on Stephen Schmitt&rsquo;s relativistic star ship
                  calculator. Built by CD Xbow.
                </p>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
