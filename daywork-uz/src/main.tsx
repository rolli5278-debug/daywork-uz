import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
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
import Maxfiylik from "@/pages/maxfiylik";
import Chats from "@/pages/chats";
import Chat from "@/pages/chat";
import Bildirishnomalar from "@/pages/bildirishnomalar";
import { NotifyProvider } from "@/lib/notify";
import { ensureSeedAdmins } from "@/lib/auth";
import { flushKyc } from "@/lib/kyc";
import { FaceGateHost } from "@/components/mardikor/FaceGate";
import { initUiMode, isMobileUI } from "@/mobile/env";
import { setupSystemBars } from "@/mobile/native";
import MobileShell from "@/mobile/MobileShell";
import MobileHome from "@/mobile/MobileHome";
import MobileFeed from "@/mobile/MobileFeed";

initUiMode();
const MOBILE = isMobileUI();
if (MOBILE) setupSystemBars();

const shared = [
  <Route key="kirish" path="/kirish" element={<Kirish />} />,
  <Route key="rol" path="/rol" element={<Rol />} />,
  <Route key="new" path="/zayavka-yangi" element={<NewJob />} />,
  <Route key="mine" path="/mening" element={<Mine />} />,
  <Route key="bal" path="/balans" element={<Balance />} />,
  <Route key="prof" path="/profil" element={<Profil />} />,
  <Route key="admin" path="/admin" element={<Admin />} />,
  <Route key="rate" path="/reyting" element={<Reyting />} />,
  <Route key="u" path="/u/:id" element={<PublicProfile />} />,
  <Route key="help" path="/yordam" element={<Yordam />} />,
  <Route key="help2" path="/yordam/:id" element={<Murojaat />} />,
  <Route key="priv" path="/maxfiylik" element={<Maxfiylik />} />,
  <Route key="chats" path="/chat" element={<Chats />} />,
  <Route key="chat" path="/chat/:id" element={<Chat />} />,
  <Route key="notif" path="/bildirishnomalar" element={<Bildirishnomalar />} />,
];

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">The page you're looking for doesn't exist or has been moved.</p>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Go home</Link>
        </div>
      </div>
    </div>
  );
}

// The old prototype kept a password-less profile; accounts now live in mk_users.
try { localStorage.removeItem("mk_profile"); } catch { /* storage unavailable */ }

ensureSeedAdmins().catch(console.error).finally(() => createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <NotifyProvider>
      <FaceGateHost />
      {MOBILE ? (
        <Routes>
          <Route element={<MobileShell />}>
            <Route path="/" element={<MobileHome />} />
            <Route path="/zayavkalar" element={<MobileFeed />} />
            {shared}
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      ) : (
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/zayavkalar" element={<Feed />} />
          {shared}
          <Route path="*" element={<NotFound />} />
        </Routes>
      )}
      <Toaster />
      </NotifyProvider>
    </BrowserRouter>
  </StrictMode>,
));

// Ro'yxatdan o'tishda yuborilmay qolgan oferta/yuz tekshiruvi ma'lumotini qayta yuborish.
const retryKyc = () => { flushKyc().catch(() => undefined); };
setTimeout(retryKyc, 4000);
setInterval(retryKyc, 120_000);
window.addEventListener("online", retryKyc);
