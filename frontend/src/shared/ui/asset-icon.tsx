type IconName =
  | "analytics"
  | "arrow-up-right"
  | "book"
  | "calendar"
  | "checkbox"
  | "course-flask"
  | "course-dna"
  | "course-atom"
  | "course-plus"
  | "course-close"
  | "course-zip"
  | "course-upload"
  | "course-copy"
  | "course-folder"
  | "course-file"
  | "course-edit"
  | "course-ai"
  | "student-preview"
  | "student-clipboard"
  | "student-unpaid"
  | "chevron-left"
  | "chevron-right"
  | "lesson-paid"
  | "lesson-close"
  | "lesson-gift"
  | "lesson-cash"
  | "lesson-external"
  | "lesson-date"
  | "lesson-clock"
  | "lesson-hourglass"
  | "lesson-repeat"
  | "chevron-down"
  | "dashboard"
  | "message"
  | "notifications"
  | "notifications-unread"
  | "search"
  | "user"
  | "users"
  | "wallet";

export function AssetIcon({ name }: { name: IconName }) {
  return (
    <img
      src={`/assets/${name}.svg`}
      alt=""
      aria-hidden="true"
      style={{ display: "block", flexShrink: 0 }}
    />
  );
}
