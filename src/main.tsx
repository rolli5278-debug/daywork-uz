import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes, useNavigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import "./styles.css";
import Index from "@/pages/index";
import Kirish from "@/pages/kirish";
import Rol from "@/pages/rol";
import Feed from "@/pages/zayavkalar";
import NewJob from "@/pages/zayavka-yangi";
import Mine from "@/pages/mening";
import Balance from "@/pages/balans";
import Profil from "@/pages/profil";
import Admin from "@/pages/admin";
import Reyting from "@/pages/reyting";
import PublicProfile from "@/pages/foydalanuvchi";
import Yordam from "@/pages/yordam";
import Murojaat from "@/pages/murojaat";
import Chats from "@/pages/chats";
import Chat from "@/pages/chat";
import { SessionProvider } from "@/lib/session";
import { registerServiceWorker } from "@/lib/push";
import { initNative } from "@/lib/native";
import { useEffect } from "react";
import Maxfiylik from "@/pages/maxfiylik";
import { initUiMode, isMobileUI } from "@/mobile/env";
import { setupSystemBars } from "@/mobile/native";
import MobileShell from "@/mobile/MobileShell";
import MobileHome from "@/mobile/MobileHome";
import MobileFeed from "@/mobile/MobileFeed";

initUiMode();
const MOBILE = isMobileUI();
if (MOBILE) setupSystemBars();

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Sahifa topilmadi</h2>
        <p className="mt-2 text-sm text-muted-foreground">Bunday sahifa yo‘q yoki boshqa joyga ko‘chirilgan.</p>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Bosh sahifa</Link>
        </div>
      </div>
    </div>
  );
}

// Old prototype data (everything now lives on the server).
try { for (const k of Object.keys(localStorage)) if (k.startsWith("mk_")) localStorage.removeItem(k); } catch { /* storage unavailable */ }
registerServiceWorker();

function App() {
  const nav = useNavigate();
  useEffect(() => initNative(nav, MOBILE), [nav]);
  return (
    <SessionProvider onNavigate={nav}>
      {MOBILE ? (
        <Routes>
          <Route element={<MobileShell />}>
            <Route path="/" element={<MobileHome />} />
            <Route path="/zayavkalar" element={<MobileFeed />} />
            <Route path="/kirish" element={<Kirish />} />
          <Route path="/rol" element={<Rol />} />
          <Route path="/zayavka-yangi" element={<NewJob />} />
          <Route path="/mening" element={<Mine />} />
          <Route path="/chat" element={<Chats />} />
          <Route path="/chat/:id" element={<Chat />} />
          <Route path="/balans" element={<Balance />} />
          <Route path="/profil" element={<Profil />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/reyting" element={<Reyting />} />
          <Route path="/u/:id" element={<PublicProfile />} />
          <Route path="/yordam" element={<Yordam />} />
          <Route path="/yordam/:id" element={<Murojaat />} />
          <Route path="/maxfiylik" element={<Maxfiylik />} />
          <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      ) : (
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/zayavkalar" element={<Feed />} />
          <Route path="/kirish" element={<Kirish />} />
          <Route path="/rol" element={<Rol />} />
          <Route path="/zayavka-yangi" element={<NewJob />} />
          <Route path="/mening" element={<Mine />} />
          <Route path="/chat" element={<Chats />} />
          <Route path="/chat/:id" element={<Chat />} />
          <Route path="/balans" element={<Balance />} />
          <Route path="/profil" element={<Profil />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/reyting" element={<Reyting />} />
          <Route path="/u/:id" element={<PublicProfile />} />
          <Route path="/yordam" element={<Yordam />} />
          <Route path="/yordam/:id" element={<Murojaat />} />
          <Route path="/maxfiylik" element={<Maxfiylik />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      )}
      <Toaster />
    </SessionProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
