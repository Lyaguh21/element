type IconName = 'analytics' | 'arrow-up-right' | 'book' | 'calendar' | 'checkbox'
  | 'chevron-down' | 'dashboard' | 'notifications' | 'search' | 'user' | 'users' | 'wallet';

export function AssetIcon({ name }: { name: IconName }) {
  return <img src={`/assets/${name}.svg`} alt="" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }} />;
}
