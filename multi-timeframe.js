
/* DELTA AI IQ - Multi Timeframe Confirmation */
(function () {
  "use strict";

  const API = "https://api.india.delta.exchange/v2";

  function ema(values, period) {
    if (values.length < period) return null;
    let e = values.slice(0, period).reduce((a,b)=>a+b,0) / period;
    const k = 2 / (period + 1);
    for (let i = period; i < values.length; i++) {
      e = values[i] * k + e * (1-k);
    }
    return e;
  }

  function rsi(values, period = 14) {
    if (values.length <= period) return null;
    let gain = 0, loss = 0;
    for (let i = values.length-period; i < values.length; i++) {
      const d = values[i] - values[i-1];
      if (d > 0) gain += d;
      else loss -= d;
    }
    if (loss === 0) return 100;
    return 100 - 100 / (1 + gain/loss);
  }

  async function getTrend(symbol, resolution, seconds) {
    const end = Math.floor(Date.now()/1000);
    const start = end - seconds * 130;
    const url = new URL(API + "/history/candles");
    url.searchParams.set("resolution", resolution);
    url.searchParams.set("symbol", symbol);
    url.searchParams.set("start", String(start));
    url.searchParams.set("end", String(end));

    const response = await fetch(url);
    if (!response.ok) throw Error("Candle API " + resolution);
    const json = await response.json();
    if (!json.success || !Array.isArray(json.result)) {
      throw Error("Invalid " + resolution + " candles");
    }

    const cutoff = Math.floor(end/seconds)*seconds;
    const candles = json.result
      .map(c => ({time:Number(c.time), close:Number(c.close)}))
      .filter(c => Number.isFinite(c.time) &&
        Number.isFinite(c.close) && c.close > 0 &&
        c.time + seconds <= cutoff)
      .sort((a,b)=>a.time-b.time);

    if (candles.length < 55) throw Error("Insufficient " + resolution + " data");

    const closes = candles.map(c=>c.close);
    const last = closes[closes.length-1];
    const e20 = ema(closes,20);
    const e50 = ema(closes,50);
    const rv = rsi(closes);

    let trend = "NEUTRAL";
    if (last > e20 && e20 > e50 && rv > 50) trend = "BULLISH";
    if (last < e20 && e20 < e50 && rv < 50) trend = "BEARISH";

    return {trend, rsi:rv, close:last};
  }

  async function analyze(symbol) {
    const [oneHour, fourHour] = await Promise.all([
      getTrend(symbol,"1h",3600),
      getTrend(symbol,"4h",14400)
    ]);
    return {oneHour, fourHour};
  }

  window.DeltaMultiTimeframe = {analyze};
})();
