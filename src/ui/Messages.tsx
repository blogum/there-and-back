import { useApp } from '../app';
import { Icon, Shield } from './icons';

/**
 * Route banners and notices. An open sheet covers everything outside it, so the top sheet
 * renders its own copy (`inSheet`) and the page's copy stays quiet.
 */
export function Messages({ inSheet = false }: { inSheet?: boolean }) {
  const banner = useApp((s) => s.banner);
  const notice = useApp((s) => s.notice);
  const covered = useApp((s) => s.sheets.length > 0) && !inSheet;
  return (
    <>
      <div role="status">
        {banner && !covered && (
          <div className={`banner banner-${banner.kind}`} key={`${banner.routeId}${banner.name}${banner.laps}`}>
            {banner.kind === 'finish' ? <Shield count={banner.laps} size={64} /> : <Icon name="flag" size={28} />}
            <div>
              <strong>{banner.kind === 'finish' ? `${banner.name}. You made it!` : banner.name}</strong>
              <span>
                {banner.kind === 'finish'
                  ? `${banner.routeName} is complete. It starts over from here.`
                  : `Reached on ${banner.routeName}`}
              </span>
            </div>
          </div>
        )}
      </div>
      <div role="alert" className="notice-slot">
        {notice && !covered && <div className="notice">{notice}</div>}
      </div>
    </>
  );
}
