type IconName = 'analytics' | 'arrow-up-right' | 'book' | 'calendar' | 'checkbox'
  | 'student-preview' | 'student-clipboard' | 'student-unpaid'
  | 'chevron-left' | 'chevron-right' | 'lesson-paid' | 'lesson-close'
  | 'lesson-date' | 'lesson-clock' | 'lesson-hourglass' | 'lesson-repeat'
  | 'chevron-down' | 'dashboard' | 'notifications' | 'search' | 'user' | 'users' | 'wallet';

export function AssetIcon({ name }: { name: IconName }) {
  return <img src={`/assets/${name}.svg`} alt="" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }} />;
}
