import type { Ref } from "react";
import { loginUrl } from "../content";
import { PrimaryButton, SecondaryButton } from "./button";

export function NoticeDialog({
  dialogRef,
  title,
  text,
  onClose,
}: {
  dialogRef: Ref<HTMLDialogElement>;
  title: string;
  text: string;
  onClose: () => void;
}) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="notice-title"
      aria-describedby="notice-description"
      className="notice"
    >
      <h2 id="notice-title" className="text-2xl font-semibold">
        {title}
      </h2>
      <p id="notice-description" className="mt-3 text-muted">
        {text}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryButton href={loginUrl}>Войти в кабинет</PrimaryButton>
        <SecondaryButton onClick={onClose}>Закрыть</SecondaryButton>
      </div>
    </dialog>
  );
}
