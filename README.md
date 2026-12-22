# There and Back

A web app for a Bluetooth stationary bike. It shows time, miles and watts while you ride, and
moves you along as many routes as you like: the Shire to Mordor, the Pacific Crest Trail, Kanto,
or your own. It works with bikes that use the standard FTMS or CSC Bluetooth services.

> **This app is vibe coded.** Claude wrote the code; a human came up with it, steered it and rode it
> on a real bike. It has automated tests, but treat it as a hobby project, and save a backup of your
> rides now and then.

## Use it

Open **<https://blogum.github.io/there-and-back/>** on the device you ride with:

- **Android:** use Chrome, then menu > Add to Home screen. It works offline after that.
- **Computer:** use Chrome or Edge. Brave needs `brave://flags/#brave-web-bluetooth-api` enabled.
- **iPhone and iPad:** Safari and Chrome cannot use Bluetooth there. Install the free
  [Bluefy](https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055) browser and open the
  address in it. Not tested yet.

Pedal a few turns to wake the bike, then tap **Connect bike and ride**.

## Host your own

It is a folder of static files with no server. Browsers only allow Bluetooth on HTTPS pages. Fork this
repository, choose **Settings > Pages > Source: GitHub Actions**, and every push to `main` publishes
it. Or run `npm install` and `npm run build`, and upload `dist` to any static host.

To try changes on a phone first, run `npm run phone` and open the `https://192.168…` address it prints
on a device on the same Wi-Fi. Accept the certificate warning. Rides belong to the address they were
recorded at, so save a backup before you move to another one.

## Tested bikes

| Bike | Result |
| --- | --- |
| Joroto X2 Pro | Works |

Any bike that speaks one of these should work too. If yours does, add it to the list.

| Bluetooth service | Time and distance | Power |
| --- | --- | --- |
| FTMS (fitness machine) | Yes | Reported by the bike |
| CSC (speed and cadence sensor) | Yes | Not sent, so the app estimates it |

The same model can ship with either one. **Your bike** in the app shows which yours speaks. For CSC,
set **Resistance** on the ride screen to match your knob. The estimate is watts = k × rpm², with k
rising with resistance, fitted from bikes that do report power. The numbers behind this are in
`src/ble/model.ts`, along with the distance per pedal turn, which other bikes may need to adjust.

Treat watts from either kind as consistent, not accurate. Most bikes at
this price have no real power meter. **Settings > Match your bike** scales power and distance.

If something looks off, **Your bike > Show raw data** has the packets, with a copy button.

## Where the data lives

Everything is stored in the browser on that one device. There are no accounts or tracking, and
nothing is sent anywhere. Use **Settings > Save backup** now and
then. Importing a backup on another device merges the two: riders match by name, and nothing is
removed or counted twice.

Route progress is added up from the saved rides every time, never stored. Deleting a ride moves
the routes back.

## Development

| Command | |
| --- | --- |
| `npm run dev` | Development server. Bluetooth works on `localhost` in Chrome and Edge. |
| `npm test` | Unit tests, including packets captured from real bikes |
| `npm run build && npm run e2e` | Drives the built app in Edge with a fake bike that replays those packets |

Add `?demo` to the address for a **Demo** button in Settings: a pretend bike that covers ground 60
times faster and saves nothing.

- `src/ble`: Bluetooth connection, packet decoders, power estimate
- `src/ride/engine.ts`: turns packets into ride totals; automatic pause and dropouts
- `src/routes/catalog.ts`: the built-in routes. Add one by copying an entry.
- `src/app.ts`: app state and every action
- `src/ui/scenes.ts`: the scenery and card colours for each route; add an entry there when you add a route
- `src/ui/reorder.ts`: drag to reorder
- `src/ui`: screens

The captured packets come from debug logs attached to
[qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift) issues #3411 and #4405.

## Credits

Each route's page in the app says
where its distance comes from. This is an unofficial fan project, not connected to or endorsed by the
owners of the books, games and shows its routes come from.

The code is under the [MIT license](LICENSE).
