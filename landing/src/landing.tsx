import { MotionConfig } from 'motion/react';
import { useRef, useState } from 'react';
import { NoticeDialog } from './components/notice-dialog';
import { Ai } from './sections/ai';
import { Comparison } from './sections/comparison';
import { Demo } from './sections/demo';
import { Features } from './sections/features';
import { Footer } from './sections/footer';
import { Header } from './sections/header';
import { Hero } from './sections/hero';
import { Pricing } from './sections/pricing';

export function Landing() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState({ title: '', text: '' });

  function showNotice(title: string, text = 'Документ появится после запуска сервиса.') {
    setNotice({ title, text });
    dialog.current?.showModal();
  }

  return (
    <MotionConfig reducedMotion="user">
      <Header onLogin={() => showNotice('Войти', 'Вход станет доступен после подключения авторизации.')} />
      <main>
        <Hero onJoin={() => showNotice('Присоединиться', 'Регистрация станет доступна после подключения авторизации.')} />
        <Features />
        <Comparison />
        <Ai />
        <Demo />
        <Pricing onSelect={(plan) => showNotice(`Тариф ${plan}`, 'Оформление подписки станет доступно после подключения оплаты.')} />
      </main>
      <Footer onInfo={showNotice} />
      <NoticeDialog dialogRef={dialog} {...notice} onClose={() => dialog.current?.close()} />
    </MotionConfig>
  );
}
