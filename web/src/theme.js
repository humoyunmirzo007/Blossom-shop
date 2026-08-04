/* ════════════════════════════════════════════════════════════
   ДИЗАЙН-СИСТЕМА
   ════════════════════════════════════════════════════════════
   Здесь цвета, отступы, брейкпоинты и глобальный CSS.

   Почему не только инлайн-стили, как в старом сайте: инлайн-стиль
   не умеет медиа-запросы. Старый shop/ поэтому и был прибит к
   430px — иначе на десктопе он разъезжался. Раскладка теперь
   живёт в настоящих CSS-классах, а инлайн остаётся для мелочей.
   ════════════════════════════════════════════════════════════ */

import { useEffect, useState } from "react";

export const C = {
  rose: "#C4738A",
  roseDark: "#8B3F55",
  roseLight: "#F0C0CC",
  blush: "#FDEAF2",
  cream: "#FFF9F6",
  ivory: "#FDF6F1",
  sage: "#7A9E88",
  gold: "#B07848",
  text: "#220E16",
  muted: "#8A6473",
  light: "#B99AA5",
  line: "rgba(139,63,85,0.12)",
  white: "#fff",
  shadow: "rgba(139,63,85,0.10)",
};

export const BP = { sm: 640, md: 900, lg: 1200 };

/** Follows a media query and re-renders when it flips. */
export function useMedia(query) {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = (e) => setMatches(e.matches);
    mq.addEventListener("change", on);
    setMatches(mq.matches);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

export const useIsMobile = () => useMedia(`(max-width: ${BP.md - 1}px)`);

export const GLOBAL_CSS = `
  *,*::before,*::after{margin:0;padding:0;box-sizing:border-box;}
  :root{
    --rose:${C.rose};--rose-d:${C.roseDark};--rose-l:${C.roseLight};
    --blush:${C.blush};--cream:${C.cream};--ivory:${C.ivory};
    --sage:${C.sage};--gold:${C.gold};
    --tx:${C.text};--mu:${C.muted};--lt:${C.light};--line:${C.line};
    --shadow:${C.shadow};
    --gap:20px;
    --radius:16px;
  }
  html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;}
  body{
    font-family:'DM Sans',system-ui,-apple-system,sans-serif;
    background:var(--cream);color:var(--tx);
    line-height:1.55;
    -webkit-font-smoothing:antialiased;
    overflow-x:hidden;
  }
  img{max-width:100%;display:block;}
  button{cursor:pointer;border:none;background:none;font:inherit;color:inherit;}
  a{color:inherit;text-decoration:none;}
  input,textarea,select{font:inherit;color:inherit;}
  h1,h2,h3{font-family:'Cormorant Garamond',Georgia,serif;font-weight:500;line-height:1.12;}

  /* Focus ring — visible for keyboard users, invisible for mouse clicks. */
  :focus-visible{outline:2px solid var(--rose);outline-offset:2px;border-radius:4px;}

  /* ── Раскладка ── */
  .wrap{width:100%;max-width:1240px;margin:0 auto;padding:0 20px;}
  .grid{display:grid;gap:var(--gap);}
  .cards{grid-template-columns:repeat(2,1fr);}
  @media(min-width:${BP.sm}px){.cards{grid-template-columns:repeat(3,1fr);}}
  @media(min-width:${BP.md}px){.cards{grid-template-columns:repeat(4,1fr);}}
  @media(min-width:${BP.lg}px){.wrap{padding:0 32px;}}

  .row{display:flex;gap:12px;align-items:center;}
  .between{display:flex;gap:12px;align-items:center;justify-content:space-between;}

  /* Показ/скрытие по ширине делаем в JS через useIsMobile(), а не классами:
     класс .desktop-only проигрывал бы и инлайн-стилю, и более позднему
     .btn — элемент оставался бы виден там, где не должен. */

  /* ── Типографика, размер растёт вместе с экраном ── */
  .h1{font-size:clamp(2.1rem,5.5vw,4rem);}
  .h2{font-size:clamp(1.6rem,3.2vw,2.5rem);}
  .h3{font-size:clamp(1.15rem,2vw,1.5rem);}
  .lead{font-size:clamp(0.95rem,1.4vw,1.1rem);color:var(--mu);}
  .eyebrow{
    font-size:0.7rem;font-weight:700;letter-spacing:0.14em;
    text-transform:uppercase;color:var(--rose);
  }

  /* ── Анимации ── */
  @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
  @keyframes fadeIn{from{opacity:0}to{opacity:1}}
  @keyframes shimmer{from{background-position:200% 0}to{background-position:-200% 0}}
  .fade-up{animation:fadeUp .5s cubic-bezier(.22,.61,.36,1) both;}
  .fade-in{animation:fadeIn .35s ease both;}

  @media(prefers-reduced-motion:reduce){
    *,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important;}
    html{scroll-behavior:auto;}
  }

  /* ── Карточка товара ── */
  .card{
    background:${C.white};border-radius:var(--radius);overflow:hidden;
    box-shadow:0 2px 14px var(--shadow);
    transition:transform .25s ease,box-shadow .25s ease;
    display:flex;flex-direction:column;height:100%;
  }
  @media(hover:hover){
    .card:hover{transform:translateY(-4px);box-shadow:0 12px 32px rgba(139,63,85,0.16);}
    .card:hover .card-img{transform:scale(1.05);}
  }
  .card-media{position:relative;aspect-ratio:4/5;overflow:hidden;background:var(--blush);}
  .card-img{width:100%;height:100%;object-fit:cover;transition:transform .5s ease;}

  .skeleton{
    background:linear-gradient(90deg,#f2eaee 25%,#faf3f6 50%,#f2eaee 75%);
    background-size:200% 100%;animation:shimmer 1.4s linear infinite;
  }

  /* ── Кнопки ── */
  .btn{
    display:inline-flex;align-items:center;justify-content:center;gap:8px;
    padding:13px 26px;border-radius:100px;font-weight:600;font-size:0.92rem;
    transition:transform .15s ease,box-shadow .2s ease,background .2s ease;
    text-align:center;
  }
  .btn:active{transform:scale(.97);}
  .btn-primary{background:var(--rose-d);color:#fff;box-shadow:0 6px 18px rgba(139,63,85,.26);}
  @media(hover:hover){.btn-primary:hover{background:#753346;}}
  .btn-ghost{background:transparent;color:var(--rose-d);border:1.5px solid var(--rose-l);}
  @media(hover:hover){.btn-ghost:hover{background:var(--blush);}}
  .btn-block{width:100%;}
  .btn[disabled]{opacity:.55;cursor:not-allowed;transform:none;}

  /* ── Поля формы ── */
  .field{display:flex;flex-direction:column;gap:6px;}
  .label{font-size:0.72rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:var(--mu);}
  .input{
    width:100%;padding:12px 14px;border:1.5px solid var(--line);border-radius:10px;
    background:${C.white};font-size:0.95rem;transition:border-color .2s;
  }
  .input:focus{outline:none;border-color:var(--rose);}
  .input::placeholder{color:var(--lt);}
  textarea.input{min-height:90px;resize:vertical;}
`;
