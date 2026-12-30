# Current temperature

Gives the current air temperature in degrees Celsius at a city, an airport or a pair of coordinates. For a city it leads with a model estimate for the city centre from MET Norway and names the nearest airport station's reading beside it. For an airport name or an airport code it gives that airport's own weather report (METAR).

`POST https://miners.gudman.xyz/temperature` | Miner [7687](https://devnode.telegraphprotocol.com/api/miners/7687) | Intent `WEATHER_CHECK_TEMPERATURE` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/temperature -H 'content-type: application/json' -d '{"location":"London"}'
```

Main fields of the reply, read on 30 December 2026. The figures move:

```json
{
  "status": "answered",
  "temperature_c": 8.6,
  "temperature_kind": "model_estimate",
  "place": "London, United Kingdom",
  "station": "EGLL",
  "station_name": "London Heathrow Airport",
  "station_temperature_c": 9,
  "station_distance_km": 23.5,
  "observed_at": "2026-12-30T11:20:00.000Z"
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/temperature -H 'content-type: application/json' -d '{"location":"Atlantis"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "No airport with a reporting METAR station was found for \"Atlantis\", so its temperature cannot be determined.",
  "temperature_c": null,
  "station": null,
  "missing": [
    "a place with a METAR station"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Telegraph's own validation | Approved, 1 of 1, on 29 December |
| Telegraph score, read on 30 December | 0.775 in epoch 310, rank 11. From 0.775 to 0.975 over 3 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime), since 30 December 2026 |

Our own blind tests, on a private test copy on our server, not at the public address, with ten or twelve new questions each, written before the service was asked. We wrote the questions and judged every reply against a public source fetched after the reply. These are first tries: the faults they found were fixed afterwards.

| Test | Right | What was wrong |
|---|---|---|
| 28 December, station reports only | 9 of 10 | "New York City" was not found |
| 29 December, after fixes | 10 of 10 | None; checked against an archive of airport reports that is independent of the service's source |

The questions, the replies and our findings are in [test-files/new-services](../../test-files/new-services/README.md).

### Known faults and what was not tested

- Since the second blind test the service leads with the MET Norway model for cities. That change has not been tested blind. On 29 December we compared it with the model of Open-Meteo, used only as a reference, for ten cities: the model was between 1.5 degrees below and 0.5 above the reference, except Reykjavik: -7.4 against -2.3, with an airport reading that was a day old (28 December, 11:00 UTC) and 3 degrees. The two sources disagreed there and we do not know which one was right.
- For Toronto, the airport source failed once during that check; the model figure was still given and the station fields were empty.
- A fix after that check makes the cached MET Norway forecast move on to the current hour. It has a unit test with a faked clock and no blind test.
- Telegraph asked one question and passed it.

## Limits

- A model estimate is not a thermometer reading. The answer says which one it gives, and `temperature_kind` says it too.
- About 5,000 city centres are built in; some 800 very small places have none and are answered from the nearest airport only.
- A name that fits several places gets the best-known one, and the answer names the others it could have been.
- A forecast of MET Norway is reused for up to three hours, as its terms ask.
- Only the temperature now. No forecast, no history, no humidity or wind.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code maps the place to coordinates and the nearest reporting airport, asks MET Norway for the model figure of the current hour, and reads the airport's latest METAR from the Aviation Weather Center. A claim ("is it below zero in Moscow?") is judged on the leading figure, and the answer says if the model and the station fall on different sides of it. No model is involved when `location` is sent.

- Source: [src/temperature.mjs](../../src/temperature.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `aa5b3e8f669308ccdbbab1e2e0896fbc6222f90a7b6dd4269b01866069b0118c`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs temperature`

## Data sources

- [MET Norway locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation). Model data from MET Norway, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The service sends a User-Agent that names it and this address, rounds coordinates to four decimals, and keeps replies for at least three hours, as the terms ask.
- [GeoNames cities500](https://www.geonames.org/). City-centre coordinates, CC BY 4.0, built into the source file.
- [NOAA/NWS Aviation Weather Center](https://aviationweather.gov/). Airport weather reports (METAR). A US government publication, public domain.
- [OurAirports](https://ourairports.com/data/). The airport list, public domain, built into the source file with the Aviation Weather Center station list.
