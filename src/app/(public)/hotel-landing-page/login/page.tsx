import { DM_Sans } from "next/font/google";
import { NavBar, Footer } from "../../../../modules/hotel-operating-system/hotel-landing-page";
import { GuestLoginView } from "@/modules/hotel-operating-system/hotel-landing-page/pages/auth/GuestLoginView";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata = {
  title: "Guest Sign In | Hotel & Resort",
  description: "Sign in to manage your upcoming reservations, stays, and seasonal offers.",
};

export default function GuestLoginPage() {
  return (
    <main className={`${dmSans.className} min-h-screen bg-white flex flex-col`}>
      <NavBar />
      <div className="pt-[60px] flex-grow">
        <GuestLoginView />
      </div>
      <Footer />
    </main>
  );
}
