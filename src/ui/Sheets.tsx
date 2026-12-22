import { useApp } from '../app';
import { AddRideSheet, RideSheet, SummarySheet } from './RideSheets';
import { RiderSheet, RidersSheet } from './Riders';
import { RouteEditor, RouteSheet, RouteStartSheet } from './RouteSheets';
import { BikeSheet, SettingsSheet } from './SettingsSheets';

export function Sheets() {
  const sheets = useApp((s) => s.sheets);
  return sheets.map((s, i) => {
    const key = `${i}-${s.kind}`;
    switch (s.kind) {
      case 'riders':
        return <RidersSheet key={key} />;
      case 'rider':
        return <RiderSheet key={key} id={s.id} />;
      case 'settings':
        return <SettingsSheet key={key} />;
      case 'bike':
        return <BikeSheet key={key} />;
      case 'route':
        return <RouteSheet key={key} id={s.id} />;
      case 'route-edit':
        return <RouteEditor key={key} id={s.id} />;
      case 'route-start':
        return <RouteStartSheet key={key} id={s.id} />;
      case 'ride':
        return <RideSheet key={key} id={s.id} />;
      case 'summary':
        return <SummarySheet key={key} {...s} />;
      case 'add-ride':
        return <AddRideSheet key={key} />;
    }
  });
}
